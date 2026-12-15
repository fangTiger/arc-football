import { bus } from '../bus.js';
import { lang, t } from '../world/i18n-city.js';
import { latestCityQueryState } from '../city/query-state.js';
import { pickNet } from '../config.js';
import { cinemaEnabled } from '../cinema/media-config.js';
import { resetCameraFollow } from './camera-follow.js';
import { resetHudCollapse } from './hud/collapse.js';
import { createPeriod } from './period.js';
import { runRules } from './rules.js';
import { createAmbientCues } from './hud/ambient-cues.js';
import { elapsedMinutes, quietLine, venueIdle } from './hud/quiet.js';
import { createVenueHud } from './hud/index.js';
import { feedActionKey } from './hud/feed-list.js';
import { blockRangeTimes, getVenueSession } from './session.js';
import { loadFixedFacilities } from './fixed-facilities.js';
import { createFacilityHits, createPicker } from './interact.js';
import './venue.css';

const backfillRetryDelays = [5, 15, 30];
const PREVIOUS_FEED_LIMIT = 30;
// 默认单页 36 KB，按每条 USDC 日志 634 B、每块约 2 条估算，保留余量。
const RECENT_GAP_BLOCKS = 24;
const eventTime = event => event.at ?? event.blockTime ?? event.seenAt ?? event.event?.at;

// 工厂在路由请求时才加载室内。宿主可同步挂载已准备好的场景。
export function defineVenue({ id, load, rules, period, backfill: defaultBackfill, history, hud, sign,
  liveQuery, mapSample, snapshot, desktopSnapshot, snapshotGap, seasonDressing }) {
  return async function createVenue() {
    const [{ createInterior }, facilities] = await Promise.all([load(), loadFixedFacilities(id)]);
    const replaySnapshot = snapshot ?? desktopSnapshot;
    // 移动端也可消费预取快照，原本只在桌面单独请求的场所仍走既有移动回填。
    const allowSingleSnapshot = !!snapshot || !globalThis.matchMedia?.('(pointer: coarse), (max-width: 650px)').matches;
    const backfill = defaultBackfill ?? (replaySnapshot && snapshotGap);
    const live = liveQuery && await import('./live-query.js');
    let engine, interior, panel, overlay, handlers, display, closeReport, cues, picker, picked, facilityHits;
    let facilityNote, facilityInfo;
    let lookup, releaseLookupRender;
    let query, signLanguage, net, session, retainedCycle, retained, backfillController, backfillRetryTimer;
    let previousPeriods = new Map();
    const reportCoverage = new Map();
    let activity, quietPeriod, quietOverride, refreshQuietAt = -Infinity;
    let state = rules?.initialState;
    const cycle = period && createPeriod({
      ...period,
      snapshot: bounds => period.snapshot ? period.snapshot(bounds, state) : interior?.snapshot?.(bounds, state),
    });
    let actions = [], subscription, pendingBackfill, ruleEpoch, pendingPeriod, replayed = 0;
    let pendingBus;
    let backfillStatus = { status: backfill || liveQuery?.filters.length ? 'idle' : 'disabled' };

    async function openLookup(addr, ctx) {
      const visit = handlers;
      const opener = document.activeElement;
      const href = opener?.getAttribute('href');
      try {
        const { getSharedLookup } = await import('../ui/lookup.js');
        if (!visit || visit.signal.aborted || document.body.classList.contains('tv')) return;
        lookup ??= getSharedLookup(net ?? pickNet(location.search), {
          context: 'venue',
          goToPlace: focus => ctx.go('map', { focus }),
          onOpenStadium: address => ctx.go('stadium', { addr: address }),
          onOpen() {
            for (const child of overlay.children) {
              if (child.tagName !== 'BUTTON') child.inert = true;
            }
            releaseLookupRender = ctx.place.pauseRendering();
          },
          onClose() {
            for (const child of overlay.children) child.inert = false;
            releaseLookupRender?.();
            releaseLookupRender = undefined;
            lookup = undefined;
            if (handlers && href && !opener.isConnected) {
              [...overlay.querySelectorAll('.venue-detail a[href]')]
                .find(link => link.getAttribute('href') === href)?.focus({ preventScroll: true });
            }
          },
        });
        await lookup.open(addr);
      } catch (error) {
        if (handlers === visit) lookup?.close();
        console.warn('查地址面板打开失败：', error);
      }
    }

    function reduce(events, now, animate) {
      const result = runRules(rules.reduce, state, { events, now, ...rules.context?.() });
      state = result.state;
      if (events.length) activity?.record(result.activity ?? result.actions, now, animate);
      if (retainedCycle) retainedCycle.state = state;
      const current = cycle ? result.actions.filter(action => !(action.at < cycle.current.start)) : result.actions;
      actions = animate ? current : current.map(action => ({ ...action, animate: false }));
      interior?.apply?.(actions, state, { active: !!handlers });
    }

    function archivedRows(data) {
      return (hud(data).actions ?? data.actions).filter(action => action.at >= data.period.start && action.at < data.period.end);
    }

    function archivePeriod(bounds, archivedState, archivedActions) {
      if (!hud) return;
      const data = { state: archivedState, actions: archivedActions, period: bounds, backfill: { status: 'ready' } };
      const rows = archivedRows(data);
      if (!rows.length) return;
      previousPeriods.set(bounds.start, { data, rows, language: lang() });
      if (previousPeriods.size > 6) previousPeriods.delete(Math.min(...previousPeriods.keys()));
    }

    function archiveSnapshot(batch, fromMs, merge = false) {
      if (!hud || !cycle) return;
      const periods = new Map();
      for (const event of batch) {
        const at = eventTime(event);
        if (!(at >= fromMs && at < cycle.current.start)) continue;
        const start = Math.floor(at / period.lengthMs) * period.lengthMs;
        if (!periods.has(start)) periods.set(start, []);
        periods.get(start).push(event);
      }
      for (const [start, events] of periods) {
        const previous = previousPeriods.get(start);
        if (previous && !merge) continue;
        const end = start + period.lengthMs;
        const replay = runRules(rules.reduce, previous?.data.state ?? rules.initialState, { events, now: end - 1, ...rules.context?.() });
        archivePeriod({ start, end }, replay.state, replay.actions);
      }
    }

    function feedRows(model) {
      const rows = model.actions ?? actions;
      if (!cycle || model.feedGroups) return { actions: rows };
      const { start } = cycle.current;
      const earlier = new Map();
      const add = row => {
        const key = feedActionKey(row);
        if (key && row.at < start) earlier.set(key, row);
      };
      const language = lang();
      for (const entry of previousPeriods.values()) {
        if (language !== entry.language) {
          entry.rows = archivedRows(entry.data);
          entry.language = language;
        }
        entry.rows.forEach(add);
      }
      const current = rows.filter(row => !(row.at < start));
      rows.forEach(add);
      for (const row of current) earlier.delete(feedActionKey(row));
      return {
        actions: current,
        previousActions: [...earlier.values()].sort((a, b) => b.at - a.at || b.block - a.block
          || (b.ref?.logIndex ?? 0) - (a.ref?.logIndex ?? 0)).slice(0, PREVIOUS_FEED_LIMIT),
      };
    }

    function quietState(now) {
      refreshQuietAt = now + 30_000;
      const bounds = cycle?.current ?? quietPeriod;
      if (!activity || !bounds) return '';
      const data = { now, ...activity.read(bounds) };
      const coverage = session?.coverage;
      if (id === 'workshop' && Number.isFinite(coverage?.since) && now - coverage.until < 60_000) {
        data.observedSince = Math.min(data.observedSince ?? coverage.since, coverage.since);
      }
      const text = quietLine({ ...data, knownWindow: data.periodCount ? undefined : activity.window(coverage) })
        .map(({ key, params }) => t(key, params)).join(' · ');
      interior.setQuiet?.({
        idle: venueIdle(id, data), text,
        minutes: Number.isFinite(data.lastEventAt) ? elapsedMinutes(now, data.lastEventAt) : undefined,
      });
      return text;
    }

    function paintHud() {
      if (!display) return;
      const data = { state, actions, period: cycle?.current, backfill: backfillStatus };
      const loading = backfillStatus.status === 'loading';
      const model = hud(data);
      quietPeriod = model.quietPeriod;
      quietOverride = model.quiet;
      const failed = backfillStatus.status === 'error';
      const failure = failed && (backfillStatus.retrying ? t('venueBackfillRetrying')
        : backfillStatus.retrySeconds == null ? t('venueBackfillFailed')
          : t('venueBackfillRetry', { n: backfillStatus.retrySeconds }));
      const quiet = quietState(Date.now());
      display.update({ title: t('cityPlace_' + id), ...model, ...feedRows(model), quiet: failed || loading ? '' : (model.quiet ?? quiet), loading,
        ...(failed && {
          metrics: model.metrics?.filter(metric => metric.value !== '').map(metric => ({ ...metric, value: '—' })),
          feedEmpty: failure,
        }),
        coverage: failure || model.coverage });
    }

    let enteredAt;
    function coverageStart() {
      return retainedCycle?.since == null && enteredAt > cycle?.current.start ? enteredAt : retainedCycle?.partialSince;
    }

    function enterCycle(now) {
      if (!session) return;
      enteredAt = now;
      retainedCycle = session.enter(cycle.current.start, () => rules.initialState);
      state = retainedCycle.state;
    }

    function cover(range, now) {
      if (!retainedCycle || !range) return;
      const { head, blockSeconds } = latestCityQueryState(net.key) ?? {};
      const times = blockRangeTimes({ ...range, since: range.since ?? (range.from === 0 ? cycle.current.start : undefined) },
        { head, now, blockSeconds });
      retainedCycle.cover({ ...range, ...times });
    }

    function roll(now) {
      const bounds = cycle?.current;
      const snapshot = cycle?.roll(now);
      if (snapshot) {
        if (rules) archivePeriod(bounds, state, actions);
        if (session) {
          const since = retainedCycle?.partialSince ?? (retainedCycle?.since == null ? enteredAt : undefined);
          if (since != null) reportCoverage.set(snapshot.start, Math.max(since, snapshot.start));
          while (reportCoverage.size > 6) reportCoverage.delete(reportCoverage.keys().next().value);
          const previousState = state;
          const previousCursor = retainedCycle?.cursor;
          const boundary = cycle.current.start;
          const continuous = handlers && now < boundary + 2000;
          enterCycle(continuous ? boundary : now);
          if (continuous && previousCursor != null) retainedCycle.cover({ from: previousCursor, to: previousCursor, since: boundary });
          // 各 reducer 在换周期时保留场景所需的滚动状态。
          state = previousState;
        }
      }
      const epoch = period?.refreshMs && Math.floor(now / period.refreshMs);
      const refreshing = epoch != null && epoch !== ruleEpoch;
      if (refreshing) ruleEpoch = epoch;
      if (rules && (snapshot || refreshing)) reduce([], now, false);
      if (snapshot && (handlers || period?.refreshMs)) pendingPeriod = snapshot;
      if (handlers && (pendingPeriod || refreshing)) {
        if (pendingPeriod) interior.roll?.(pendingPeriod);
        if (pendingPeriod || period.paintOnRefresh !== false) paintHud();
        pendingPeriod = null;
      }
    }

    function apply(events, now, animate = !!handlers, range) {
      roll(now);
      const previous = coverageStart();
      reduce(events, now, animate);
      cover(range, now);
      if (handlers && (events.length || previous !== coverageStart())) paintHud();
    }

    function startBackfill(ctx, retry = 0, initialCursor) {
      const cursor = retainedCycle?.cursor;
      const { head, blockSeconds } = latestCityQueryState(net?.key) ?? {};
      const trySnapshot = replaySnapshot && !retry && net.key === 'mainnet' && (cursor == null || head - cursor > RECENT_GAP_BLOCKS);
      if ((!backfill && !trySnapshot) || !rules) {
        if (liveQuery?.filters.length) backfillStatus = { status: 'loading' };
        return session ? query?.start({ cursor: retainedCycle?.cursor, catchUp: true }) : query?.start();
      }
      const previous = backfillStatus;
      if (retry) {
        backfillStatus = { ...previous, retrySeconds: undefined, retrying: true };
        paintHud();
      } else backfillStatus = { status: 'loading' };
      const active = backfillController = new AbortController();
      const now = Date.now();
      if (!retry && previous.status !== 'error' && head != null && cursor >= head && (!previous.stage || previous.stage === 'complete')) {
        backfillStatus = previous.stage ? previous : { status: 'ready', events: 0 };
        return query?.start({ cursor });
      }
      const deferred = new Map();
      const visitSignal = handlers.signal;
      if (trySnapshot && history) pendingBus = [];
      let initialSnapshot = false;
      let total = 0, retrySeconds;
      function flushBus() {
        const buffered = pendingBus;
        pendingBus = undefined;
        for (const { events, range } of buffered ?? []) apply(events, Date.now(), true, range);
      }
      function commit({ events, logs, ...status }) {
        if (active.signal.aborted) return;
        const batch = events ?? backfill?.adapt?.(logs, ctx, status) ?? [];
        const from = status.coveredFromBlock;
        const to = status.endBlock ?? status.head;
        let range;
        if (from != null && Number.isSafeInteger(to) && from <= to) {
          range = { from, to, since: status.snapshot?.fromMs ?? (from === 0 ? cycle?.current.start : undefined), until: status.snapshot?.toMs };
          Object.assign(range, blockRangeTimes(range, { head: status.head, now, blockSeconds: status.blockSeconds ?? blockSeconds }));
        }
        total += batch.length;
        const history = range || !status.error ? status : {
          ...status, historyFromBlock: previous.historyFromBlock, since: previous.since, midnight: previous.midnight,
        };
        backfillStatus = {
          ...(initialSnapshot && { snapshot: backfillStatus.snapshot, truncated: backfillStatus.truncated }),
          status: status.error && !initialSnapshot ? 'error' : 'ready', ...history, events: total,
        };
        apply(batch, Date.now(), false, range);
        // 即使一页都没读到，也让实时查询接过当前 head，保留不完整的口径。
        if (!range && !status.error && !status.companionFailed && Number.isSafeInteger(to) && (cursor == null || to > cursor)) {
          retainedCycle?.skip(to, now);
        }
        paintHud();
      }
      let readCursor = retry && previous.historyFromBlock == null ? initialCursor : cursor;
      function defer(key, resolve) {
        if (!deferred.has(key)) deferred.set(key, resolve);
      }
      function startDetails() {
        for (const resolve of deferred.values()) {
          void Promise.resolve().then(() => !visitSignal.aborted && resolve(visitSignal)).then(result => {
            if (result && !visitSignal.aborted) apply([result].flat(), Date.now(), false);
          }).catch(error => {
            if (!visitSignal.aborted) console.warn('场所回填补充数据失败：', error);
          });
        }
        deferred.clear();
      }
      const options = { head, blockSeconds, now, previous, signal: active.signal, fromBlock: readCursor == null ? undefined : readCursor + 1,
        progress: commit, defer };
      const read = typeof backfill === 'function'
        ? () => backfill(ctx, options.fromBlock == null ? retained : [], options)
        : backfill && (async () => {
          if (!defaultBackfill && !options.snapshotGap && !previous.snapshot) return { events: [] };
          return (await import('./backfill.js')).backfill({ net, ...backfill, id, ...options });
        });
      function showSnapshot({ coverage, events, generatedAt }, previousCoverage) {
        const added = previousCoverage ? events.filter(event => event.block < previousCoverage.fromBlock
          || event.block > previousCoverage.toBlock) : events;
        const batch = typeof replaySnapshot === 'function' ? replaySnapshot(added, { coverage, defer }) : added;
        roll(Date.now());
        archiveSnapshot(batch, coverage.fromMs, Boolean(previousCoverage));
        initialSnapshot = true;
        readCursor = Math.max(readCursor ?? 0, coverage.toBlock);
        commit({ events: batch, head: coverage.toBlock, coveredFromBlock: coverage.fromBlock,
          snapshot: coverage, since: coverage.fromMs, midnight: new Date(generatedAt).setHours(0, 0, 0, 0) });
        startDetails();
      }
      const task = pendingBackfill = Promise.resolve().then(async () => {
        if (trySnapshot) {
          const { loadVenueSnapshot, needsRecentSnapshotRefresh, refreshVenueSnapshot, waitForSnapshotHead } =
            await import('../chain/recent-snapshot.js');
          const boot = document.getElementById?.('city-boot');
          const value = await loadVenueSnapshot(net.key, id, {
            signal: active.signal, allowSingle: allowSingleSnapshot,
            waitForPrefetch: allowSingleSnapshot && !!boot && boot.dataset.phase !== 'ready',
          });
          active.signal.throwIfAborted();
          if (value) {
            const snapshotHead = () => waitForSnapshotHead(net.key, readCursor, active.signal);
            showSnapshot(value);
            const stale = needsRecentSnapshotRefresh(value);
            let current = !stale ? await snapshotHead() : undefined;
            if (stale || current?.head - readCursor > RECENT_GAP_BLOCKS) {
              const updated = await refreshVenueSnapshot(net.key, id, value, { signal: active.signal });
              active.signal.throwIfAborted();
              if (updated) showSnapshot(updated, value.coverage);
              current = latestCityQueryState(net.key);
            }
            // 专属轮询按实际链头补最后的小段。总线场所补读后再合入暂存事件。
            if (query) return;
            if (current?.head == null || current.head < readCursor) current = await snapshotHead();
            if (!current || current.head <= readCursor) return;
            const fromBlock = Math.max(readCursor + 1, current.head - RECENT_GAP_BLOCKS + 1);
            if (fromBlock > readCursor + 1) backfillStatus.truncated = true;
            Object.assign(options, { fromBlock, head: current.head, blockSeconds: current.blockSeconds, now: Date.now(), snapshotGap: true });
          } else flushBus();
        }
        active.signal.throwIfAborted();
        return read?.();
      }).then(result => {
        if (pendingBackfill !== task || !result) return;
        commit(result);
        if (result.error != null && !initialSnapshot) throw new Error(result.error);
        startDetails();
      }).catch(error => {
        if (pendingBackfill !== task || active.signal.aborted) return;
        if (initialSnapshot) {
          backfillStatus.truncated = true;
          paintHud();
          console.warn('场所快照补读失败：', error);
          return;
        }
        retrySeconds = backfillRetryDelays[retry];
        backfillStatus = { ...previous, ...backfillStatus, status: 'error', retrySeconds, retrying: false };
        paintHud();
        console.warn('场所回填失败：', error);
      }).finally(() => {
        if (pendingBackfill === task) {
          pendingBackfill = backfillController = null;
          flushBus();
          if (retrySeconds != null) {
            backfillRetryTimer = setTimeout(() => startBackfill(ctx, retry + 1, readCursor), retrySeconds * 1000);
          } else {
            void query?.start({ cursor: retainedCycle?.cursor ?? readCursor, silentCatchUp: initialSnapshot,
              maxCatchUpBlocks: initialSnapshot ? RECENT_GAP_BLOCKS : undefined,
              catchUp: initialSnapshot || (!backfill ? !!session
                : backfillStatus.status === 'error' && liveQuery?.catchUpOnBackfillError !== false) });
          }
        }
      });
      return task;
    }

    function localize() {
      overlay.querySelector('button').textContent = t('cityExitVenue');
      if (sign) {
        const labels = [t('cityConstruction'), t('cityPlace_' + id), t(sign.dataKey), t('venueOpens', { n: sign.phase })];
        [...panel.children].forEach((node, i) => { node.textContent = labels[i]; });
      }
      const language = lang();
      if (signLanguage && signLanguage !== language) {
        interior.scene?.traverse(({ material }) => material?.map?.userData?.localize?.());
      }
      signLanguage = language;
      interior.localize?.();
      localizeFacility();
      paintHud();
      cues?.localize();
    }

    function localizeFacility() {
      if (!facilityInfo) return;
      facilityNote.firstElementChild.textContent = facilityInfo.label[lang()];
      facilityNote.lastElementChild.textContent = facilityInfo.description[lang()];
    }

    function showFacility(info) {
      if (!facilityNote) {
        facilityNote = document.createElement('div');
        facilityNote.className = 'venue-facility-note';
        facilityNote.setAttribute('role', 'status');
        facilityNote.append(document.createElement('strong'), document.createElement('p'));
      }
      facilityInfo = info;
      facilityNote.dataset.facility = info.key;
      localizeFacility();
      if (display) display.showTab(info.tab, facilityNote);
      else interior.showFacility?.(info.tab, facilityNote);
    }

    const venue = {
      id, mapSample,
      get scene() { return interior?.scene; },
      get camera() { return interior?.camera; },
      get grade() { return interior?.grade; },
      mount(ctx) {
        engine = ctx.engine;
        function showReport(report) {
          closeReport?.();
          const readReport = typeof report === 'function' ? report : () => report;
          const since = reportCoverage.get(readReport().period?.start);
          const visit = handlers;
          let cancelled = false, close;
          closeReport = () => { cancelled = true; close?.(); };
          void import('./report-card.js').then(({ openVenueReport }) => {
            if (cancelled || !visit || visit.signal.aborted) return;
            close = openVenueReport(since == null ? readReport : () => ({ ...readReport(), coverageSince: since }), { id });
          }).catch(error => {
            if (!cancelled && !visit?.signal.aborted) console.warn('场所报告加载失败：', error);
          });
        }
        net = (hud || liveQuery || backfill) && pickNet(globalThis.location?.search);
        if (net && (cycle || hud)) {
          const venueSession = getVenueSession(net.key, id);
          if (cycle && (backfill || liveQuery?.filters.length)) session = venueSession;
          if (hud) {
            activity = venueSession.activity;
            previousPeriods = venueSession.previousPeriods;
          }
        }
        if (live && rules) query = live.createLiveQuery({
          net, query: liveQuery,
          apply(events, now, range, animate = true) {
            const loading = backfillStatus.status === 'loading';
            if (loading) backfillStatus = { status: 'ready', events: events.length };
            apply(events, now, !!handlers && animate, range);
            if (loading || range && !events.length) paintHud();
            if (animate) rules.publish?.(actions);
          },
          onSkip(_blocks, now, range) {
            roll(now);
            retainedCycle?.skip(range.to, now);
            if (backfillStatus.status === 'loading') backfillStatus = { status: 'ready', truncated: true };
            else if (backfillStatus.snapshot) backfillStatus.truncated = true;
            paintHud();
          },
          onReady() {
            if (backfillStatus.status === 'loading') {
              backfillStatus = { status: 'ready', events: 0 };
              paintHud();
            }
          },
          onError() {
            if (backfillStatus.status === 'loading') {
              backfillStatus = { status: 'error' };
              paintHud();
            }
          },
        });
        interior = createInterior({
          id, sign, engine, showReport, net, place: ctx.place,
          go: (...args) => ctx.go(...args), refreshHud: paintHud,
          applyDetails: (events, animate = false) => { if (handlers && events.length) apply(events, Date.now(), animate); },
          recordActivity: rows => activity?.record(rows, Date.now(), false),
          showDetail: action => display?.select(action),
          closeDetail: () => display?.close(),
          showTab: index => display?.showTab(index),
          markTransaction: (...args) => cues?.mark(...args),
        });
        if (session) {
          roll(Date.now());
          if (!retainedCycle) enterCycle(Date.now());
        }
        signLanguage = lang();
        overlay = document.createElement('section');
        overlay.className = 'venue-shell';
        overlay.dataset.venue = id;
        panel = document.createElement('div');
        panel.className = engine.webgl ? 'venue-sign-text' : 'venue-sign-fallback';
        if (sign) for (const tag of ['small', 'h1', 'p', 'p']) panel.append(document.createElement(tag));
        const back = document.createElement('button');
        back.type = 'button';
        overlay.append(back, panel);
        // hud 从规则状态生成通用组件所需的展示数据。
        if (hud) {
          display = createVenueHud({
            onSelectionChange() {
              picked = undefined;
              picker?.setSelected(null);
            },
            net, goToPlace: focus => ctx.go('map', { focus }),
            openLookup: addr => openLookup(addr, ctx),
          });
          overlay.append(display.root);
          if (rules && interior.ambient) cues = createAmbientCues(overlay, action => display.select(action), interior.ambientHint);
        }
        interior.mountHud?.(overlay);
        document.body.append(overlay);
        if (rules && history && retainedCycle?.cursor == null) {
          const now = Date.now();
          retained = bus.history({ kinds: history.kinds, sinceMs: now - (history.minutes ?? 60) * 60_000 });
          replayed = retained.length;
          reduce(retained, now, false);
        } else if (rules && cycle) reduce([], Date.now(), false);
        else interior.apply?.([], state, { active: false });
        venue.resume(ctx);
      },
      resume(ctx) {
        resetHudCollapse();
        resetCameraFollow();
        handlers = new AbortController();
        const unsubscribeLookup = bus.on('lookup:open', addr => { void openLookup(addr, ctx); });
        handlers.signal.addEventListener('abort', unsubscribeLookup, { once: true });
        activity?.observe(Date.now());
        const exit = () => ctx.go('map', { focus: interior.returnFocus?.() });
        overlay.querySelector('button').onclick = exit;
        addEventListener('keydown', e => {
          if (e.key !== 'Escape' || e.defaultPrevented) return;
          e.preventDefault();
          if (lookup?.escape()) return;
          if (document.querySelector('#report[data-venue-report]:not([hidden])')) closeReport?.();
          else if (!interior.closeDetail?.() && !display?.close?.()) exit();
        }, { signal: handlers.signal });
        overlay.hidden = false;
        document.body.classList.add('venue-active');
        if (interior.grade) engine.setGrade(interior.grade);
        if (cycle) roll(Date.now());
        if (!subscription && rules && (!liveQuery || rules.select || history)) subscription = bus.on('city:events', ({ raw, compound, ranges }) => {
          const range = ranges?.[history?.source ?? 'primary'];
          const events = rules.select ? rules.select(raw, compound) : [...raw, ...compound];
          if (pendingBus) pendingBus.push({ events, range });
          else apply(events, Date.now(), !!handlers, range);
        });
        void startBackfill(ctx);
        localize();
        if (cinemaEnabled()) {
          const visitSignal = handlers.signal;
          void import('../cinema/open.js').then(({ cinemaTool }) => {
            if (visitSignal.aborted) return;
            const tool = cinemaTool(id, ctx, visitSignal);
            if (tool) overlay.append(tool);
          }).catch(error => console.warn('讲解入口加载失败：', error));
        }
        cues?.resume();
        const unsubscribe = bus.on('lang', localize);
        handlers.signal.addEventListener('abort', unsubscribe, { once: true });
        interior.resume?.(ctx);
        if (engine.webgl) seasonDressing?.({ signal: handlers.signal, interior });
        const root = interior.facilitiesRoot ?? interior.scene;
        if (engine.webgl && facilities && root) facilityHits = createFacilityHits(root, facilities, interior.facilityRoots);
        if (engine.webgl && (interior.interaction || facilityHits)) {
          const { onSelect, onHover, label, handlesDrag, resolve, targets, ...options } = interior.interaction ?? {};
          const canvas = engine.renderer.domElement;
          picker = createPicker({
            canvas, camera: interior.camera,
            isActive: () => !!handlers && !releaseLookupRender && !engine.transitioning && !document.body.classList.contains('tv'),
            label: target => target.facility?.label[lang()] ?? label?.(target) ??
              (lang() === 'zh' ? '点击查看详情' : 'Click for details'),
            dragCamera: Boolean(interior.interaction) && !handlesDrag,
            ...options,
            ambientBlockers: interior.ambient?.pickBlockers,
            targets: () => [...(targets?.() ?? []), ...(facilityHits?.targets ?? [])],
            resolve: facilityHits ? hit => facilityHits.resolve(hit) ?? resolve?.(hit) : resolve,
            onHover: target => onHover?.(target?.facility ? undefined : target),
            onSelect(target) {
              if (target.facility) {
                showFacility(target.facility);
                return false;
              }
              if (onSelect?.(target) !== true) return false;
              picked = target;
              return true;
            },
          });
          if (window.__cityE2E && facilityHits) {
            window.__cityE2E.facilityPoints = () => facilityHits?.points(interior.camera, canvas);
          }
          if (picked) picker.setSelected(picked);
        }
        interior.ambient?.resume();
      },
      onRoute(route) { interior.onRoute?.(route); },
      suspend() {
        query?.stop();
        if (session) { subscription?.(); subscription = undefined; }
        clearTimeout(backfillRetryTimer);
        pendingBackfill = pendingBus = null;
        backfillController?.abort();
        backfillController = null;
        handlers?.abort();
        handlers = null;
        lookup?.close();
        closeReport?.();
        overlay.hidden = true;
        document.body.classList.remove('venue-active');
        picker?.dispose();
        picker = undefined;
        facilityHits?.dispose();
        facilityHits = undefined;
        facilityNote?.remove();
        facilityInfo = undefined;
        display?.suspend?.(interior.resetHudOnSuspend);
        cues?.suspend();
        interior.ambient?.suspend();
        interior.suspend?.();
      },
      dispose() {
        if (handlers) venue.suspend();
        subscription?.();
        subscription = undefined;
        query = undefined;
        retained = undefined;
        if (backfillStatus.status === 'loading') backfillStatus = { status: 'idle' };
        pendingBackfill = null;
        display?.dispose?.();
        interior.ambient?.dispose();
        interior.dispose();
        overlay.remove();
        interior = panel = overlay = display = cues = null;
      },
      update(dt, now) {
        const wallTime = Date.now();
        if (cycle) roll(wallTime);
        if (handlers && activity && (cycle || quietPeriod) && wallTime >= refreshQuietAt) {
          const quiet = quietState(wallTime);
          if (!['error', 'loading'].includes(backfillStatus.status) && quietOverride == null) display?.updateQuiet(quiet);
        }

        picker?.beforeCameraUpdate?.();
        interior.update?.(dt, now);
        picker?.afterCameraUpdate(dt);
        interior.ambient?.update(dt, wallTime);
        display?.tick();
        cues?.paint(interior.camera, engine.renderer.domElement, engine.transitioning);
      },
      ambientStats: () => interior?.ambient?.stats() ?? { actors: 0, moving: 0 },
      ambientFraming: () => interior?.ambient?.framing(interior.camera, engine.renderer.domElement,
        ['apartments', 'bridge', 'bazaar', 'vending'].includes(id) ? 30 : 60),
      ambientPoint: bounds => interior?.ambient?.screenPoint(interior.camera, engine.renderer.domElement, bounds),
      tick() { if (cycle && interior) roll(Date.now()); },
      stats: () => ({ period: cycle?.current, history: cycle?.history, state, actions, backfill: backfillStatus, replayed, liveQuery: query?.status() }),
    };
    return venue;
  };
}
