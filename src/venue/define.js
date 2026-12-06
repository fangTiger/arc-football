import { bus } from '../bus.js';
import { lang, t } from '../world/i18n-city.js';
import { pickNet } from '../config.js';
import { backfill as readBackfill } from './backfill.js';
import { createPeriod } from './period.js';
import { openVenueReport } from './report-card.js';
import { runRules } from './rules.js';
import { createAmbientCues } from './hud/ambient-cues.js';
import { createVenueHud } from './hud/index.js';
import './venue.css';

// 工厂在路由请求时才加载室内。宿主可同步挂载已准备好的场景。
export function defineVenue({ id, load, rules, period, backfill, history, hud, sign, liveQuery, mapSample }) {
  return async function createVenue() {
    const { createInterior } = await load();
    const live = liveQuery && await import('./live-query.js');
    let engine, interior, panel, overlay, handlers, display, closeReport, cues;
    let query, signLanguage;
    let state = rules?.initialState;
    const cycle = period && createPeriod({
      ...period,
      snapshot: bounds => period.snapshot ? period.snapshot(bounds, state) : interior?.snapshot?.(bounds, state),
    });
    let actions = [], subscription, pendingBackfill, ruleEpoch, pendingPeriod, replayed = 0;
    let periodSkippedBlocks = 0;
    let backfillStatus = { status: backfill ? 'idle' : 'disabled' };

    function reduce(events, now, animate) {
      const result = runRules(rules.reduce, state, { events, now, ...rules.context?.() });
      state = result.state;
      actions = animate ? result.actions : result.actions.map(action => ({ ...action, animate: false }));
      interior.apply?.(actions, state, { active: !!handlers });
    }

    function paintHud() {
      if (!display) return;
      const data = { state, actions, period: cycle?.current, backfill: backfillStatus, periodSkippedBlocks };
      display.update({ title: t('cityPlace_' + id), actions, ...hud(data) });
    }

    function roll(now) {
      const snapshot = cycle?.roll(now);
      if (snapshot) periodSkippedBlocks = 0;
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

    function apply(events, now, animate = !!handlers) {
      roll(now);
      reduce(events, now, animate);
      if (handlers && events.length) paintHud();
    }

    function startBackfill(ctx, retained) {
      if (!backfill || !rules || backfillStatus.status !== 'idle') return;
      backfillStatus = { status: 'loading' };
      const read = typeof backfill === 'function' ? () => backfill(ctx, retained) : () => readBackfill({ ...backfill, id });
      const task = pendingBackfill = Promise.resolve().then(read).then(result => {
        if (pendingBackfill !== task) return;
        const { events, logs, ...status } = result;
        const batch = events ?? backfill.adapt?.(logs, ctx) ?? [];
        backfillStatus = { status: 'ready', ...status, events: batch.length };
        apply(batch, Date.now(), false);
        if (!batch.length) paintHud();
      }).catch(error => {
        if (pendingBackfill !== task) return;
        backfillStatus = { status: 'error' };
        paintHud();
        console.warn('场所回填失败：', error);
      });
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
      paintHud();
      cues?.localize();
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
          closeReport = openVenueReport(report, { id });
        }
        const net = (hud || liveQuery) && pickNet(location.search);
        if (live && rules) query = live.createLiveQuery({
          net, query: liveQuery,
          apply(events, now) {
            apply(events, now);
            rules.publish?.(actions);
          },
          onSkip(blocks, now) {
            roll(now);
            periodSkippedBlocks += blocks;
            paintHud();
          },
        });
        interior = createInterior({
          id, sign, engine, showReport, net,
          go: (...args) => ctx.go(...args), refreshHud: paintHud,
          showDetail: action => display?.select(action),
          showTab: index => display?.showTab(index),
          markTransaction: (...args) => cues?.mark(...args),
        });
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
          display = createVenueHud({ net });
          overlay.append(display.root);
          if (interior.ambient) cues = createAmbientCues(overlay, action => display.select(action));
        }
        document.body.append(overlay);
        let retained;
        if (rules && history) {
          const now = Date.now();
          retained = bus.history({ kinds: history.kinds, sinceMs: now - (history.minutes ?? 60) * 60_000 });
          replayed = retained.length;
          reduce(retained, now, false);
        } else if (rules && cycle) reduce([], Date.now(), false);
        else interior.apply?.([], state, { active: false });
        startBackfill(ctx, retained);
        if (rules && (!liveQuery || rules.select || history)) subscription = bus.on('city:events', ({ raw, compound }) =>
          apply(rules.select ? rules.select(raw, compound) : [...raw, ...compound], Date.now()));
        venue.resume(ctx);
      },
      resume(ctx) {
        handlers = new AbortController();
        const exit = () => ctx.go('map', { focus: id });
        overlay.querySelector('button').onclick = exit;
        addEventListener('keydown', e => {
          if (e.key !== 'Escape' || e.defaultPrevented) return;
          e.preventDefault();
          if (document.querySelector('#report[data-venue-report]:not([hidden])')) closeReport?.();
          else if (!display?.close?.()) exit();
        }, { signal: handlers.signal });
        overlay.hidden = false;
        document.body.classList.add('venue-active');
        if (interior.grade) engine.setGrade(interior.grade);
        localize();
        cues?.resume();
        const unsubscribe = bus.on('lang', localize);
        handlers.signal.addEventListener('abort', unsubscribe, { once: true });
        interior.resume?.();
        interior.ambient?.resume();
        if (cycle) roll(Date.now());
        void query?.start();
      },
      suspend() {
        query?.stop();
        handlers?.abort();
        handlers = null;
        closeReport?.();
        overlay.hidden = true;
        document.body.classList.remove('venue-active');
        display?.suspend?.();
        cues?.suspend();
        interior.ambient?.suspend();
        interior.suspend?.();
      },
      dispose() {
        if (handlers) venue.suspend();
        subscription?.();
        query = undefined;
        if (backfillStatus.status === 'loading') backfillStatus = { status: 'idle' };
        pendingBackfill = null;
        display?.dispose?.();
        interior.ambient?.dispose();
        interior.dispose();
        overlay.remove();
        interior = panel = overlay = display = cues = null;
      },
      update(dt, now) {
        if (cycle) roll(Date.now());

        interior.update?.(dt, now);
        interior.ambient?.update(dt, Date.now());
        display?.tick();
        cues?.paint(interior.camera, engine.renderer.domElement, engine.transitioning);
      },
      ambientStats: () => interior?.ambient?.stats() ?? { actors: 0, moving: 0 },
      ambientFraming: () => interior?.ambient?.framing(interior.camera, engine.renderer.domElement,
        ['apartments', 'bridge', 'bazaar', 'vending'].includes(id) ? 30 : 60),
      ambientPoint: () => interior?.ambient?.screenPoint(interior.camera, engine.renderer.domElement),
      tick() { if (cycle && interior) roll(Date.now()); },
      stats: () => ({ period: cycle?.current, history: cycle?.history, state, actions, backfill: backfillStatus, replayed, liveQuery: query?.status() }),
    };
    return venue;
  };
}
