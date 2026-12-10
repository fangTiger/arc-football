// 地址抽屉：查询生命周期与比赛独立；链上内容只通过文本和经过校验的属性写入。
import { createLedger, toCsv, filterRows, sortRows, pageRows } from './ledger.js';
import { latestCityQueryState } from '../city/query-state.js';
import { rpcText } from '../chain/rpc.js';
import { getReceipt } from '../chain/receipt.js';
import { createLazyTxAnatomy } from '../venue/hud/tx-anatomy-lazy.js';
import { copyValue, renderNode, txLink } from '../venue/hud/nodes.js';
import { isTxHash } from '../venue/rules.js';
import { createHistory } from '../chain/history.js';
import { createIndexSource, xkey } from '../chain/index-source.js';
import { createScanner } from '../chain/scan.js';
import { ZERO, HISTORY_BLOCKS, SCAN_REDRAW_MS, SCAN_KEEP } from '../config.js';
import { seat, roleOf } from '../match/rules.js';
import { aggregateTotals, mergeExpansion } from '../graph/aggregate.js';
import { buildTimeline, cutoffState } from '../graph/timeline.js';
import { createTimeline } from './timeline.js';
import { bus } from '../bus.js';
import { lang, t } from '../i18n.js';
import { fmtUsd, fmtInt, fmtDate, fmtDateTime, fmtSpan, fmtMB, fmtMinutes, shortA } from './format.js';

const scanEmpty = state => state?.status === 'done' && !state.transfers && !state.limited;
const scanDate = ms => lang() === 'zh' ? fmtDateTime(ms) : fmtDate(ms);
const HEX40 = /^0x[0-9a-f]{40}$/;
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function button(key, action, attr) {
  const b = el('button', null, t(key)); b.type = 'button'; if (attr) b.setAttribute('data-action', attr); b.addEventListener('click', action); return b;
}
function link(text, value, prefix, pattern) {
  const a = el('a', 'mono', text);
  if (prefix && pattern.test(value)) { a.setAttribute('href', prefix + value); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
  return a;
}
function syncUrl(addr, expanded = false) {
  const url = new URL(location.href);
  if (addr) url.searchParams.set('addr', addr); else url.searchParams.delete('addr');
  if (!addr) url.searchParams.delete('at');
  if (addr && expanded) url.searchParams.set('view', 'full'); else url.searchParams.delete('view');
  globalThis.history.replaceState(globalThis.history.state, '', url);
}

let shared;
export function getSharedLookup(net, { getHead, getBlockSeconds, ...options }) {
  if (!shared) {
    const clock = { getHead: () => shared.getHead?.(), getBlockSeconds: () => shared.getBlockSeconds?.() };
    const scanner = createScanner({ net, ...clock, abortable: true });
    // 地址扫描、合约检测和邻居展开共用队列。
    const history = createHistory({ net, queue: scanner.queue });
    const indexSource = createIndexSource({ net, fallback: scanner, ...clock });
    const getCode = (address, signal) => scanner.queue.run(() =>
      rpcText(net.rpc, 'eth_getCode', [address, 'latest'], undefined, { signal }));
    shared = { panel: createLookup({ net, scanner: indexSource, history, getCode }) };
  }
  shared.panel.configure(options);
  shared.getHead = getHead ?? (() => latestCityQueryState(net.key)?.head);
  shared.getBlockSeconds = getBlockSeconds ?? (() => latestCityQueryState(net.key)?.blockSeconds);
  return shared.panel;
}

const overlayCopy = {
  en: { contract: 'This is a contract address with no USDC transfers', stadium: 'Open in stadium' },
  zh: { contract: '这是合约地址，没有 USDC 往来', stadium: '在球场打开' },
};

export function createLookup({ net, scanner, history, getCode, ...options }) {
  const root = document.getElementById('lookup');
  let venue = options.context === 'venue', stadiumLayout = 'graph';
  let requests, transfer;
  const contracts = new Map();
  let expanded = false, opened = false, addr = '', status = 'idle', result = null, graph = null, revision = 0, selected = null;
  // 只有展开/收起按钮会改变本页后续查询的首选视图。
  let preferExpanded = true;
  let entry = null, timer = null, lastDraw = 0, drawnSegments = -1, drawnExpansions = -1, drawnTransfers = -1, tv = document.body.classList.contains('tv');
  let timelineData = null, timelineKey = '', lastTimeline = -Infinity, pendingAt = null, timelineBefore = false, followLedger = true, settingTimeline = false;
  let places = [];
  // 城市足迹和场所名文案只在打开查地址面板后加载，不进首包；加载完成后用当前结果补算一次。
  let footprintModule, footprintLoading;
  const footprintFor = snapshot => footprintModule && snapshot ? footprintModule.footprint(snapshot.counterparties, net, addr) : [];
  function loadFootprint() {
    footprintLoading ??= Promise.all([import('../city/footprint.js'), import('../world/i18n-city-common.js'), import('./lookup-footprint-copy.js')])
      .then(([module]) => {
        footprintModule = module;
        if (!opened || !result) return;
        places = footprintFor(result);
        renderFootprint();
      })
      .catch(() => { footprintLoading = null; });
  }
  const entries = new Map(), rendered = new Map();
  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const attr = (node, key, value) => { if (node.getAttribute(key) !== String(value)) node.setAttribute(key, value); };
  function changed(key, value) { const signature = JSON.stringify(value); if (rendered.get(key) === signature) return false; rendered.set(key, signature); return true; }
  let focusBefore = null;
  const heading = el('h2'), closeBtn = button('close', close), top = el('header', 'lookup-top');
  const fullBtn = button('lookupFull', () => {
    preferExpanded = !expanded;
    setExpanded(preferExpanded);
  }, 'full-view');
  heading.id = 'lookupTitle'; closeBtn.className = 'lookup-close'; top.append(heading, fullBtn, closeBtn);
  root.setAttribute('aria-labelledby', 'lookupTitle');
  const form = el('form', 'lookup-form'), input = el('input', 'mono'), submit = el('button');
  const field = el('div', 'lookup-field'), clear = el('button', 'lookup-clear', '×');
  input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('aria-describedby', 'lookupStatus');
  const syncClear = () => { clear.hidden = input.value === ''; };
  clear.type = 'button'; clear.hidden = true;
  input.addEventListener('input', syncClear);
  clear.addEventListener('click', () => {
    input.value = '';
    syncClear();
    input.focus({ preventScroll: true });
  });
  submit.type = 'submit'; field.append(input, clear); form.append(field, submit);
  form.addEventListener('submit', e => { e.preventDefault(); open(input.value); });
  const addressHead = el('div', 'lookup-address'), notice = el('div', 'lookup-status'); notice.id = 'lookupStatus'; notice.setAttribute('role', 'status'); notice.setAttribute('aria-live', 'polite');
  const progress = el('section', 'lookup-progress'), progressStatus = el('p', 'lookup-scan-status'), progressBar = el('div', 'lookup-progress-bar'), progressFill = el('span'), progressNumbers = el('p', 'lookup-scan-numbers mono'), scanActions = el('div', 'lookup-scan-actions');
  const sourceLine = el('p', 'lookup-source'), fallbackNotice = el('p', 'lookup-fallback');
  progress.append(sourceLine, fallbackNotice);
  progressBar.setAttribute('role', 'progressbar'); progressBar.setAttribute('aria-valuemin', '0'); progressBar.setAttribute('aria-valuemax', '100');
  progressBar.append(progressFill); progress.append(progressStatus, progressBar, progressNumbers, scanActions);
  const summary = el('div', 'lookup-summary'), footprintBox = el('section', 'lookup-footprint');
  const controls = el('div', 'lookup-layout'), graphBox = el('div', 'lookup-graph');
  const graphTitle = el('h3'); controls.append(graphTitle);
  for (const layout of ['graph', 'pitch']) {
    const b = button('layout_' + layout, () => {
      if (!venue) { stadiumLayout = layout; map?.setLayout(layout); layoutTexts(); }
    }); b.setAttribute('data-layout', layout); controls.append(b);
  }
  const contractNotice = el('p', 'lookup-contract');
  contractNotice.setAttribute('role', 'status');
  graphBox.append(contractNotice);
  const selection = el('div', 'lookup-selection venue-detail'), records = el('section', 'lookup-records'), recent = el('section', 'lookup-recent'), disclaimer = el('p', 'lookup-disclaimer');
  const body = el('div', 'lookup-body'), visual = el('div', 'lookup-visual'), details = el('div', 'lookup-details');
  const timelineBox = el('section', 'lookup-timeline');
  const stadiumBtn = button('lookupTitle', () => {
    const address = addr, go = options.onOpenStadium;
    close();
    go?.(address);
  }, 'open-stadium');
  const footer = el('footer', 'lookup-footer'); footer.append(stadiumBtn);
  const txDetail = el('section', 'lookup-tx');
  txDetail.setAttribute('role', 'dialog');
  txDetail.hidden = true;
  root.addEventListener('scroll', () => {
    if (transfer) txDetail.style.top = root.scrollTop + 'px';
  });
  visual.append(controls, graphBox, timelineBox); details.append(progress, summary, footprintBox, selection, records, recent, disclaimer); body.append(visual, details);
  root.replaceChildren(top, form, addressHead, notice, body, footer, txDetail);
  let ledgerCenter = '';
  function goToPlace(id) {
    const go = options.goToPlace;
    close();
    go?.(id);
  }
  function closeTransfer(restoreFocus = true) {
    if (!transfer) {
      if (!options.getTransferCard?.()) return false;
      options.closeTransferCard?.();
      return true;
    }
    const { receipt, focus } = transfer;
    receipt.abort();
    transfer = null;
    txDetail.hidden = true;
    txDetail.replaceChildren();
    if (restoreFocus) focus?.focus?.({ preventScroll: true });
    return true;
  }
  // 捕获阶段只收起旧卡，原点击仍交给按钮、图谱或明细行。
  document.addEventListener('click', event => {
    const card = transfer ? txDetail : options.getTransferCard?.();
    if (card?.contains(event.target)) return;
    if (card) closeTransfer(false);
    if (opened && selected && !selection.contains(event.target)) closeSelection();
  }, true);
  function openTransfer(ev, center = addr) {
    closeSelection();
    if (options.onOpenTx && !venue) return options.onOpenTx(ev, { source: 'lookup', center });
    if (!isTxHash(ev.hash)) return;
    closeTransfer(false);
    const focus = document.activeElement, receipt = new AbortController();
    const { signal } = receipt;
    transfer = { ev, focus, receipt, anatomy: createLazyTxAnatomy({ net, hash: ev.hash, t, goToPlace,
      read: (network, hash) => getReceipt(network, hash, signal) }) };
    renderTransfer(true);
  }
  function renderTransfer(focus = false) {
    if (!transfer) return;
    const { ev, anatomy } = transfer;
    const closeBtn = button('close', () => closeTransfer(), 'close-transfer');
    const details = renderNode(document, anatomy.describe());
    details.open = true;
    const card = el('article', 'venue-detail');
    const reference = txLink(net, ev.hash);
    const hash = reference ? renderNode(document, { ...reference, className: 'mono' }) : el('span', 'mono', ev.hash);
    const copy = renderNode(document, copyValue(ev.hash, t));
    const amount = ev.amount ?? Number(ev.amountRaw) / 1e6;
    card.append(closeBtn, el('h3', null, t('txAnatomyTitle')),
      el('p', null, `${fmtUsd(amount)} USDC · ${t('block')} ${fmtInt(ev.block)}`),
      el('p', 'mono', ev.from + ' → ' + ev.to), hash, copy, details);
    txDetail.setAttribute('aria-label', t('txAnatomyTitle'));
    txDetail.replaceChildren(card);
    txDetail.style.top = (root.scrollTop ?? 0) + 'px';
    txDetail.hidden = false;
    anatomy.show(details);
    if (focus) closeBtn.focus({ preventScroll: true });
  }
  const ledger = createLedger(recent, { net, t, onOpen: ev => openTransfer(ev, ledgerCenter), onChange: query => { if (!settingTimeline && query.maxBlock == null && !timeline.state().latest) followLedger = false; renderRecent(); }, onExport: query => {
    if (!entry?.handle) return;
    const rows = ledgerView({ ...query, page: 1, size: Infinity }).rows;
    const url = URL.createObjectURL(new Blob([toCsv(rows, { t, center: ledgerCenter })], { type: 'text/csv;charset=utf-8' }));
    const a = el('a'), now = new Date(), date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    a.setAttribute('href', url); a.setAttribute('download', `arc-address-${addr.slice(0, 6)}${addr.slice(-4)}-${date}.csv`);
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  } });
  let map, loadingMap, mapVisible;
  function setMapVisible(visible) {
    if (map && mapVisible !== visible) {
      mapVisible = visible;
      map.setVisible(visible);
    }
  }
  function loadMap() {
    if (map || loadingMap) return loadingMap;
    return loadingMap = import('../graph/pass-map.js').then(({ createPassMap }) => {
      map = createPassMap(graphBox, { onNode: node => {
        closeTransfer(false);
        selected = { node };
        renderSelection();
      }, onEdge: edge => {
        closeTransfer(false);
        selected = { edge };
        const source = edge.source.id, target = edge.target.id;
        if (source !== 'other' && target !== 'other') {
          const party = source === addr ? target : source;
          ledger.setFilter(source === addr || target === addr ? { party, pair: null } : { party: target, pair: [source, target] });
        }
        renderSelection();
      } });
      map.setNeutral(venue);
      if (graph) {
        map.setGraph(graph);
        const { block, latest, speed } = timeline.state();
        if (timelineData) applyTimeline({ block, latest,
          stepBlocks: Math.max(1, (timelineData.maxBlock - timelineData.minBlock) / 1200 * speed) });
      }
      map.setLayout(venue ? 'graph' : stadiumLayout);
      renderContract();
      layoutTexts();
    }).catch(error => console.warn('传球图加载失败：', error)).finally(() => { loadingMap = undefined; });
  }
  const timeline = createTimeline(timelineBox, { formatTime: timelineTime, onChange: applyTimeline, onCommit: block => {
    pendingAt = null;
    if (venue) return;
    const url = new URL(location.href);
    if (block == null) url.searchParams.delete('at'); else url.searchParams.set('at', String(block));
    globalThis.history.replaceState(globalThis.history.state, '', url);
  } });
  function blockTime(block, s = entry?.handle?.state()) {
    const range = result?.range;
    const anchorBlock = range?.toTimeBlock ?? s?.head, anchorTime = range?.toTime ?? s?.toTime;
    // 复用已读范围的区块与日期锚点，保持与扫描器的估算速度一致。
    const span = (range?.toTimeBlock ?? 0) - (range?.fromTimeBlock ?? 0);
    const interval = span > 0 ? (range.toTime - range.fromTime) / span : 500;
    return Number.isFinite(anchorTime) ? anchorTime - (anchorBlock - block) * (interval > 0 ? interval : 500) : null;
  }
  function timelineTime(block, s) {
    return fmtDateTime(blockTime(block, s));
  }
  // 英文足迹沿用原有日期写法。
  function footprintTime(block, s) {
    const ms = blockTime(block, s);
    if (!Number.isFinite(ms)) return '';
    if (lang() === 'zh') return t('timeApprox') + fmtDateTime(ms);
    const d = new Date(ms), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return t('timeApprox') + fmtDate(ms) + ' ' + hm;
  }
  function applyTimeline({ block, latest, stepBlocks }) {
    if (!timelineData || !graph) return;
    map?.setCutoff(latest ? null : cutoffState(timelineData, block, { stepBlocks }));
    if (latest) followLedger = true;
    const maxBlock = !latest && followLedger ? block : null;
    if (ledger.state().maxBlock !== maxBlock) {
      settingTimeline = true;
      try { ledger.setFilter({ maxBlock, cutoffTime: maxBlock == null ? '' : timelineTime(block) }); }
      finally { settingTimeline = false; }
    }
    // 跟随最新只清理既有 at，播放期间的每一帧不写 history。
    if (!venue && latest && pendingAt == null && !timeline.state().playing && new URL(location.href).searchParams.has('at')) {
      const url = new URL(location.href); url.searchParams.delete('at'); globalThis.history.replaceState(globalThis.history.state, '', url);
    }
  }
  function refreshTimeline() {
    if (!entry?.handle || !graph) return;
    const stats = entry.handle.ledgerStats(), s = entry.handle.state();
    const key = JSON.stringify([stats.version, graph.nodes.map(n => n.id), entry.expansions.length]);
    if (key !== timelineKey && Date.now() - lastTimeline >= SCAN_REDRAW_MS) {
      const current = entry;
      const rows = { *[Symbol.iterator]() {
        yield* current.handle.orderedRows();
        // 展开边采用全量图已经去重接受的记录，避免把中心转账重复计入。
        for (const row of graph.records ?? []) if (row.from !== addr && row.to !== addr) yield row;
      } };
      timelineData = buildTimeline(rows, addr, { nodes: graph.nodes });
      timelineKey = key; lastTimeline = Date.now();
      let block;
      if (pendingAt != null && timelineData.totalBlocks.length) {
        const covered = pendingAt >= timelineData.minBlock && pendingAt <= timelineData.maxBlock;
        if (covered || s.status === 'done' || stats.dropped) {
          timelineBefore = pendingAt < timelineData.minBlock; block = pendingAt; pendingAt = null;
        }
      }
      timeline.setData(timelineData, { block, dropped: stats.dropped, before: timelineBefore });
    } else if (pendingAt != null && timelineData && s.status === 'done' && key === timelineKey) {
      timelineBefore = pendingAt < timelineData.minBlock; const block = pendingAt; pendingAt = null;
      timeline.setData(timelineData, { block, dropped: stats.dropped, before: timelineBefore });
    }
  }

  function layoutTexts() {
    graphTitle.textContent = t(venue ? 'lookupTransferMap' : 'passMap');
    for (const b of controls.children) {
      const layout = b.getAttribute('data-layout');
      b.hidden = venue && Boolean(layout);
      if (layout) { b.textContent = t('layout_' + layout); b.setAttribute('aria-pressed', String((map?.state().layout ?? 'graph') === layout)); }
    }
  }
  function renderAddress() {
    addressHead.replaceChildren(); if (!HEX40.test(addr) || addr === ZERO) return;
    const full = link(addr, addr, net.addr, HEX40), copy = button('copy', async () => {
      try { await navigator.clipboard.writeText(addr); copy.textContent = t('copied'); } catch { copy.textContent = t('copyFail'); }
    });
    const line = el('div', 'lookup-address-line'); line.append(full, copy);
    addressHead.append(line);
    if (!venue && contractNotice.hidden) {
      const { team, idx } = seat(addr);
      addressHead.append(el('div', 'lookup-seat team-' + team, t('lookupSeat', { team: t('team' + team), n: idx, role: t('role_' + roleOf(idx)) })));
    }
  }
  function renderSummary() {
    const state = entry?.handle?.state();
    const empty = scanEmpty(state);
    if (!changed('summary', [venue, empty, t('lookupSent'), result?.totals, result?.range, result?.counterparties.length, state?.fromTime, state?.toTime, state?.timeEstimated])) return;
    summary.replaceChildren(); if (!result) return;
    const range = result.range, s = result.totals;
    if (!empty) {
      const from = range.fromTime ?? state.fromTime, to = range.toTime ?? state.toTime;
      const span = lang() === 'zh' ? fmtDateTime(from) + ' – ' + fmtDateTime(to) : fmtSpan(from, to);
      summary.append(el('p', 'mono lookup-range', t('lookupRange', {
        from: fmtInt(range.fromBlock ?? state.frontier ?? state.head), to: fmtInt(range.toBlock ?? state.head),
        span: (state.timeEstimated ? t('timeApprox') : '') + span })));
    }
    const dl = el('dl');
    const counterparties = result.counterparties.filter(p => p.addr !== addr).length;
    const fields = [
      ['lookupSent', t('lookupCountAmount', { n: fmtInt(s.sent.count), amount: fmtUsd(s.sent.amount) })],
      ['lookupReceived', t('lookupCountAmount', { n: fmtInt(s.received.count), amount: fmtUsd(s.received.amount) })],
      ['lookupCounterparties', fmtInt(counterparties)],
    ];
    if (!venue) fields.push(['stPassesLookup', fmtInt(s.passes)], ['stSteals', fmtInt(s.steals)]);
    for (const [key, val] of fields) dl.append(el('dt', null, t(key)), el('dd', 'num', val));
    summary.append(dl);
  }
  function renderFootprint(state = entry?.handle?.state()) {
    const title = t('lookupFootprint'), note = t('lookupFootprintNote');
    const countAmount = ({ count, amount }) => t('lookupCountAmount', { n: fmtInt(count), amount: fmtUsd(amount) });
    const rows = places.map(({ id, received, sent, lastBlock }) => {
      return { id, name: t('cityPlace_' + id), received: `${t('lookupReceived')} ${countAmount(received)}`,
        sent: `${t('lookupSent')} ${countAmount(sent)}`, time: footprintTime(lastBlock, state) };
    });
    if (!changed('footprint', [title, rows, note, Boolean(options.goToPlace)])) return;
    const focusedId = document.activeElement?.dataset.footprintPlace;
    let focusedButton;
    footprintBox.hidden = !rows.length;
    footprintBox.replaceChildren();
    if (!rows.length) return;
    const list = el('ul', 'lookup-footprint-list');
    for (const { id, name, received, sent, time } of rows) {
      const row = el('li', 'lookup-footprint-row');
      const place = options.goToPlace ? button('cityPlace_' + id, () => goToPlace(id)) : el('span', null, name);
      if (options.goToPlace) {
        place.dataset.footprintPlace = id;
        if (id === focusedId) focusedButton = place;
      }
      row.append(place);
      if (time) row.append(el('span', 'lookup-footprint-time mono', time));
      const amounts = el('div', 'lookup-footprint-amounts num');
      amounts.append(el('span', null, received), el('span', null, sent));
      row.append(amounts); list.append(row);
    }
    footprintBox.append(el('h3', null, title), list, el('p', 'lookup-muted', note));
    focusedButton?.focus({ preventScroll: true });
  }
  function ledgerView(query) {
    ledgerCenter = query.pair?.[0] ?? addr;
    if (!query.pair) return entry.handle.ledger(query);
    const key = JSON.stringify([query.pair, query.dir, query.sort, query.maxBlock, entry.expansions.length]);
    if (entry.pairCache?.key !== key) {
      const [source, target] = query.pair;
      const events = entry.expansions.flatMap(item => item.transfers).filter(ev =>
        (ev.from === source && ev.to === target) || (ev.from === target && ev.to === source));
      const rows = [...new Map(events.map(ev => [ev.id ?? `${ev.hash}:${ev.idx}`, ev])).values()];
      entry.pairCache = { key, rows: sortRows(filterRows(rows, { center: source, dir: query.dir, maxBlock: query.maxBlock }), query.sort) };
    }
    return { ...pageRows(entry.pairCache.rows, query.page, query.size), dropped: 0 };
  }
  function renderRecent() {
    const highlights = [...(entry?.highlights ?? [])].filter(([, until]) => until > Date.now());
    if (!changed('ledger', [t('ledgerTitle'), drawnTransfers, drawnExpansions, entry?.handle?.ledgerStats?.().version, ledger.state(), highlights])) return;
    const rootScroll = root.scrollTop, detailScroll = details.scrollTop;
    const view = (entry?.handle ? ledgerView(ledger.state()) : null) ?? { rows: [], total: 0, page: 1, pages: 1, size: 50 };
    ledger.render({ ...view, neutral: venue, center: ledgerCenter, highlights: new Map(highlights), keyOf: xkey });
    if (rootScroll != null) root.scrollTop = rootScroll;
    if (detailScroll != null) details.scrollTop = detailScroll;
  }
  function transferList(host, transfers, limit = 20) {
    const list = el('ul', 'lookup-transfers');
    for (const ev of transfers.slice(0, limit)) {
      const hash = shortA(ev.hash);
      const reference = txLink(net, ev.hash, hash);
      const row = el('li'), b = el('button', 'lookup-transfer'); b.type = 'button';
      b.append(el('span', 'mono', `${shortA(ev.from)} → ${shortA(ev.to)}`), el('span', 'num', `${fmtUsd(ev.amount ?? Number(ev.amountRaw) / 1e6)} USDC`));
      b.addEventListener('click', () => {
        const edge = selected?.edge, source = edge?.source.id ?? edge?.source, target = edge?.target.id ?? edge?.target;
        openTransfer(ev, edge && source !== addr && target !== addr ? source : addr);
      });
      row.append(b, reference
        ? renderNode(document, { ...reference, className: 'mono', title: ev.hash }) : el('span', 'mono', hash));
      list.append(row);
    }
    host.append(list);
  }
  function renderRecords() {
    records.hidden = venue;
    if (venue) { records.replaceChildren(); return; }
    const evs = [...(options.getRegistry?.().values() ?? [])].filter(e => (e.onPitch || e.kind) && (e.from?.toLowerCase() === addr || e.to?.toLowerCase() === addr)).reverse().slice(0, 10);
    if (!changed('records', [t('lookupRecords'), evs.map(e => [e.id, e.kind, e.amount, e.block])])) return;
    records.replaceChildren(); records.append(el('h3', null, t('lookupRecords')));
    if (!evs.length) records.append(el('p', 'lookup-muted', t('lookupNoRecords')));
    for (const ev of evs) {
      const b = el('button', 'lookup-record', `${t('k_' + (ev.kind || 'crowd'))} · ${fmtUsd(ev.amount)} USDC · ${t('block')} ${fmtInt(ev.block)}`);
      b.type = 'button'; b.addEventListener('click', () => options.onOpenTx?.(ev)); records.append(b);
    }
  }
  function closeSelection() {
    if (!selected) return false;
    selected = null;
    renderSelection();
    return true;
  }
  function renderSelection() {
    selection.replaceChildren(); selection.hidden = !selected; if (!selected) return;
    const dismiss = button('close', closeSelection); dismiss.className = 'lookup-dismiss'; selection.append(dismiss);
    if (selected.node) {
      const n = selected.node;
      selection.append(el('p', 'mono', n.other ? t('otherN', { n: n.otherCount }) : venue && n.address ? shortA(n.address) : n.team == null ? t('outside') : n.address));
      if (!venue && n.team != null) selection.append(el('p', null, t('lookupSeat', { team: t('team' + n.team), n: n.idx, role: t('role_' + n.role) })));
      selection.append(el('p', null, t('lookupCountAmount', { n: fmtInt(n.sent.count + n.received.count), amount: fmtUsd(n.sent.amount + n.received.amount) })));
      if (!n.other && n.id !== addr) selection.append(button('lookupFilter', () => ledger.setFilter({ party: n.id, pair: null }), 'filter-party'));
      if (n.expandable) {
        const expandBtn = button('lookupExpand', () => expand(n.id), 'expand'); expandBtn.disabled = entry?.expanding || graph.expanded.includes(n.id); expandBtn.setAttribute('data-neighbor', n.id); expandBtn.setAttribute('data-expanded', String(graph.expanded.includes(n.id)));
        const center = button('lookupCenter', () => open(n.id), 'center'); selection.append(expandBtn, center);
      }
    } else {
      const e = selected.edge, s = e.source.id ?? e.source, t2 = e.target.id ?? e.target;
      selection.append(el('h3', null, t('lookupEdgeTransfers')));
      const transfers = graph.edges.filter(x => (x.source === s && x.target === t2) || (x.source === t2 && x.target === s)).flatMap(x => x.transfers).sort((a, b) => b.block - a.block || b.idx - a.idx);
      transferList(selection, transfers);
    }
  }
  function renderContract(state = entry?.handle?.state()) {
    const show = contracts.get(addr)?.contract === true && state?.status === 'done' && !state.transfers;
    const visibilityChanged = contractNotice.hidden === show;
    contractNotice.hidden = !show;
    if (visibilityChanged) renderAddress();
    text(contractNotice, show ? overlayCopy[lang()].contract : '');
    graphBox.classList.toggle('contract', show);
    setMapVisible(opened && !!graph && !show && !document.hidden && !tv);
  }
  function checkContract(address) {
    const cached = contracts.get(address);
    if (!getCode || (cached && (cached.contract != null || !cached.signal?.aborted))) return;
    const signal = requests?.signal;
    const check = { signal };
    contracts.set(address, check);
    Promise.resolve().then(() => getCode(address, signal)).then(code => {
      check.contract = typeof code === 'string' && /^0x[0-9a-f]+$/i.test(code);
    }).catch(() => {
      // 取消的读取没有得到判断结果，下次打开时可重试。
      if (!signal?.aborted) check.contract = false;
      else if (contracts.get(address) === check) contracts.delete(address);
    }).finally(() => {
      check.signal = undefined;
      if (opened && addr === address) renderStatus();
    });
  }
  function renderStatus(s = entry?.handle?.state()) {
    attr(input, 'aria-invalid', String(status === 'invalid' || status === 'zero'));
    const key = { idle: 'lookupPrompt', invalid: 'lookupInvalid', zero: 'lookupZero' }[status];
    renderContract(s);
    const empty = scanEmpty(s);
    const message = key ? t(key) : '';
    text(notice, message && contractNotice.hidden ? message : (entry?.expandError ? t('lookupBusy') : ''));
    attr(root, 'aria-busy', String(status === 'loading'));
    progress.hidden = !entry;
    if (!s) return;
    const approx = s.timeEstimated ? t('timeApprox') : '';
    const date = approx + scanDate(s.fromTime);
    let statusKey = 'scan_' + s.status;
    if (s.status === 'done') {
      if (empty) statusKey = 'lookupScanEmpty';
      else if (s.limited) statusKey = 'scan_limited';
      else if (s.source === 'index') statusKey = 'index_done';
    }
    const fromTime = (s.status === 'confirm' || s.limited) && drawnTransfers === s.transfers ? result?.range.fromTime : null;
    text(progressStatus, t(statusKey, { date: fromTime == null ? date : approx + scanDate(fromTime), n: fmtInt(s.transfers) }));
    text(sourceLine, t('lookupSource', { source: t(s.source === 'index' ? 'sourceIndex' : 'sourceRpc') }) + (s.quota != null ? ' · ' + t('lookupQuota', { n: s.quota }) : ''));
    fallbackNotice.hidden = !s.fallbackReason; text(fallbackNotice, s.fallbackReason ? t('indexFallback') : '');
    progressNumbers.hidden = progressBar.hidden = empty;
    // 本批读完停在“加载更早”或已全部读完时，进度条固定为 100%，不再滚动。
    const settled = s.status === 'confirm' || s.status === 'done';
    const known = settled || (s.bound != null && s.frontier != null);
    const fraction = settled ? 1 : known ? Math.max(0, Math.min(1, (s.head - s.frontier) / Math.max(1, s.head - s.bound))) : 0;
    if (changed('bar', [known, fraction, s.status, t('scanProgress')])) {
      progressBar.setAttribute('aria-label', t('scanProgress'));
      progressBar.setAttribute('data-indeterminate', String(!known));
      progressBar.setAttribute('data-status', s.status);
      if (known) progressBar.setAttribute('aria-valuenow', fmtInt(fraction * 100)); else progressBar.removeAttribute('aria-valuenow');
      progressFill.style.width = known ? `${fraction * 100}%` : '35%';
    }
    // 首批或每批读完后已停下等用户确认，不再显示剩余时间，避免看起来仍在扫描。
    text(progressNumbers, empty ? '' : t(s.status === 'confirm' ? 'scanNumbersHeld' : 'scanNumbers', { date, block: s.frontier == null ? '—' : fmtInt(s.frontier), n: fmtInt(s.transfers), requests: fmtInt(s.requests), mb: fmtMB(s.bytes), m: fmtMinutes(s.etaMs) }));
    if (!changed('scanActions', [s.status, s.bound, s.source, s.limited, t('scanPause')])) return;
    scanActions.replaceChildren();
    if (['first', 'bound', 'scanning'].includes(s.status)) scanActions.append(button('scanPause', () => { entry.autoPaused = false; entry.manualPaused = true; entry.handle.pause(); update(true); }, 'pause'));
    if (['paused', 'error'].includes(s.status)) scanActions.append(button('scanResume', resume, 'resume'));
    if (s.status === 'confirm') scanActions.append(button('scanConfirm', () => { entry.handle.confirm(); update(true); }, 'confirm'));
    if (s.status === 'done' && !s.limited && s.source !== 'index' && s.bound > 0) scanActions.append(button('scanGenesis', () => { entry.handle.toGenesis(); update(true); }, 'genesis'));
    if (!['done', 'stopped', 'confirm'].includes(s.status)) scanActions.append(button('scanStop', () => { entry.autoPaused = false; entry.manualPaused = false; entry.handle.stop(); update(true); }, 'stop'));
  }
  function texts() {
    heading.textContent = t('lookupTitle'); input.placeholder = t('lookupPlaceholder'); input.setAttribute('aria-label', t('lookupAddress')); submit.textContent = t('lookupSearch'); closeBtn.textContent = t('close');
    clear.title = t('lookupClear'); clear.setAttribute('aria-label', clear.title);
    renderAddress(); renderStatus(); renderSummary(); renderFootprint(); layoutTexts(); map?.texts(); renderSelection(); renderRecords();
    renderRecent(); timeline.texts(); fullBtn.textContent = t(expanded ? 'lookupCollapse' : 'lookupFull');
    disclaimer.textContent = t('lookupDisclaimer');
    footer.hidden = !venue || !options.onOpenStadium || !addr;
    stadiumBtn.textContent = overlayCopy[lang()].stadium;
    renderTransfer();
    controls.hidden = graphBox.hidden = !graph;
  }
  function update(force = false) {
    if (!entry?.handle || !opened) return;
    const s = entry.handle.state();
    status = s.status === 'error' ? 'error' : s.segments ? (s.transfers ? 'ready' : 'empty') : 'loading';
    renderStatus(s);
    if (!s.segments || (!force && graph && Date.now() - lastDraw < SCAN_REDRAW_MS)) { refreshTimeline(); return; }
    if (drawnSegments !== s.segments || drawnExpansions !== entry.expansions.length || drawnTransfers !== s.transfers) {
      const rootScroll = root.scrollTop, detailScroll = details.scrollTop;
      result = entry.handle.snapshot();
      places = footprintFor(result);
      let next = aggregateTotals(result, addr);
      for (const { neighbor, transfers } of entry.expansions) next = mergeExpansion(next, neighbor, transfers);
      const incremental = !!graph; graph = next;
      if (map) map.setGraph(graph, { incremental });
      else loadMap();
      lastDraw = Date.now();
      drawnSegments = s.segments; drawnTransfers = s.transfers; drawnExpansions = entry.expansions.length;
      refreshTimeline();
      if (selected?.node) selected = { node: graph.nodes.find(n => n.id === selected.node.id) ?? selected.node };
      renderSelection(); renderSummary(); renderFootprint(s); renderRecent(); renderStatus(s);
      controls.hidden = graphBox.hidden = false;
      if (rootScroll != null) root.scrollTop = rootScroll;
      if (detailScroll != null) details.scrollTop = detailScroll;
    } else {
      // 最后一页到手后状态仍会独立变为完成，空地址的汇总范围也要同步更新。
      renderSummary();
      renderFootprint(s);
    }
    refreshTimeline();
  }
  function schedule() {
    clearTimeout(timer);
    if (!opened) return;
    timer = setTimeout(() => { update(); schedule(); }, SCAN_REDRAW_MS);
    timer.unref?.();
  }
  function attach(current, resume = true) {
    current.handle = scanner.start(addr, { resume, onProgress: s => {
      if (entry !== current || !opened || current.appending) return;
      const transition = current.lastStatus !== s.status; current.lastStatus = s.status;
      update(transition && ['done', 'confirm', 'paused', 'stopped', 'error'].includes(s.status));
    } });
  }
  function resume() {
    entry.autoPaused = false; entry.manualPaused = false;
    attach(entry); entry.handle.resume(); autoVisibility(); update(true);
  }
  function autoVisibility() {
    if (!entry?.handle) return;
    const blocked = !opened || document.hidden || tv;
    if (blocked) timeline.pause();
    const s = entry.handle.state();
    if (blocked && ['first', 'bound', 'scanning', 'confirm'].includes(s.status)) {
      entry.autoPaused = true; entry.handle.pause();
    } else if (!blocked && entry.autoPaused) {
      entry.autoPaused = false;
      if (s.status === 'paused') entry.handle.resume();
    }
    renderContract(s);
  }
  async function expand(neighbor) {
    if (!entry || entry.expanding) return;
    const current = entry, token = revision, head = current.handle.state().head, signal = requests?.signal;
    current.expanding = true; current.expandError = false; renderSelection();
    try {
      // fetchSegment 使用 scanner.queue，以高优先级独占两个近期日志请求。
      const r = await history.fetchSegment(neighbor, Math.max(0, head - HISTORY_BLOCKS + 1), head, ...(signal ? [signal] : []));
      const state = current.handle.state();
      // 邻居查询明确读取 ERC-20 日志；缺失日期时只估算，不增发请求。
      const transfers = r.transfers.map(ev => ({ ...ev, kind: 'erc20', amountRaw: BigInt(ev.amountRaw ?? Math.round(ev.amount * 1e6)),
        blockTime: ev.blockTime ?? (state.toTime ?? Date.now()) - ((state.head ?? ev.block) - ev.block) * 500 }));
      current.expansions.push({ neighbor, transfers });
    } catch { if (!signal?.aborted) current.expandError = true; }
    finally {
      current.expanding = false;
      if (entry === current && token === revision && opened) { update(true); renderSelection(); renderStatus(); }
    }
  }
  let contextChanged = false;
  function configure(next) {
    if (options.context !== next.context) {
      close();
      venue = next.context === 'venue';
      contextChanged = true;
      root.classList.toggle('venue-lookup', venue);
      map?.setNeutral(venue);
      map?.setLayout(venue ? 'graph' : stadiumLayout);
    }
    options = next;
  }
  root.classList.toggle('venue-lookup', venue);
  function open(value) {
    const fullLink = !venue && !opened && new URL(location.href).searchParams.get('view') === 'full';
    const firstOpen = !opened;
    if (firstOpen) {
      focusBefore = document.activeElement;
      if (venue) requests = new AbortController();
      options.onOpen?.();
    }
    opened = true; root.hidden = false; document.body.classList.add('lookup-open');
    loadFootprint();
    const normalized = typeof value === 'string' ? value.trim().toLowerCase() : addr;
    if (typeof value !== 'string' && !normalized) { setExpanded(preferExpanded); input.focus({ preventScroll: true }); texts(); return Promise.resolve(); }
    const same = normalized === addr;
    const reuseScan = contextChanged && same && !!entry?.handle;
    if (entry && !same) {
      autoPause(venue);
      if (venue) { requests.abort(); requests = new AbortController(); }
    }
    if (contextChanged || !same) {
      closeTransfer();
      contextChanged = false;
      timeline.pause(false); timelineData = null; timelineKey = ''; lastTimeline = -Infinity; timelineBefore = false; followLedger = true;
      pendingAt = null;
      if (!venue) {
        const url = new URL(location.href), at = url.searchParams.get('at');
        pendingAt = url.searchParams.get('addr')?.toLowerCase() === normalized && /^\d+$/.test(at ?? '') && Number.isSafeInteger(Number(at)) ? Number(at) : null;
        if (pendingAt == null) { url.searchParams.delete('at'); globalThis.history.replaceState(globalThis.history.state, '', url); }
      }
      timeline.setData(null); map?.setCutoff(null);
      revision++; selected = null;
      if (!same) {
        result = null; graph = null; entry = null; places = [];
        drawnSegments = drawnExpansions = drawnTransfers = -1;
        setMapVisible(false);
      }
      rendered.clear();
      ledger.setFilter({ dir: 'all', party: null, pair: null, sort: 'time-desc', maxBlock: null, cutoffTime: '', page: 1 });
    }
    input.value = normalized;
    syncClear();
    if (!HEX40.test(normalized) || normalized === ZERO) {
      addr = ''; status = normalized === ZERO ? 'zero' : 'invalid'; if (!venue) syncUrl(''); texts(); schedule(); return Promise.resolve();
    }
    addr = normalized; setExpanded(fullLink || preferExpanded);
    checkContract(addr);
    const ready = loadMap();
    entry = entries.get(addr);
    if (!entry) { entry = { handle: null, autoPaused: false, manualPaused: false, expansions: [], highlights: new Map(), lastPollBlock: null }; entries.set(addr, entry); }
    const shouldResume = !entry.handle || (!entry.manualPaused && !['error', 'stopped'].includes(entry.handle.state().status));
    const restore = entry.autoPaused;
    attach(entry, shouldResume && !reuseScan);
    if (restore && shouldResume) { entry.autoPaused = false; entry.handle.resume(); }
    entries.delete(addr); entries.set(addr, entry);
    while (entries.size > SCAN_KEEP) entries.delete(entries.keys().next().value);
    autoVisibility(); update(true); texts(); schedule();
    if (venue && firstOpen) input.focus({ preventScroll: true });
    return Promise.resolve(ready);
  }
  function autoPause(cancel = false) {
    if (!entry?.handle) return;
    if (['first', 'bound', 'scanning', 'confirm'].includes(entry.handle.state().status)) entry.autoPaused = true;
    if (entry.autoPaused || cancel) entry.handle.pause(cancel);
  }
  function append(events) {
    if (!opened || !entry?.handle || !events.length) return;
    const current = entry, state = current.handle.state();
    const blocks = events.map(event => event.block).filter(Number.isSafeInteger);
    const highest = Math.max(state.highestBlock ?? state.head ?? 0, current.lastPollBlock ?? 0);
    if (blocks.length) {
      const first = Math.min(...blocks), last = Math.max(...blocks);
      current.lastPollBlock = Math.max(highest, last);
      if (highest > 0 && first - highest > 30 && !current.gap && !document.hidden && !tv && !['paused', 'stopped'].includes(state.status)) {
        current.gap = Promise.resolve(current.handle.fillGap?.(highest + 1, last)).catch(() => {}).finally(() => { current.gap = null; });
      }
    }
    const related = events.filter(event => event.from?.toLowerCase() === addr || event.to?.toLowerCase() === addr);
    // 句柄同步通知会早于高亮标记；等本批入账和标记完成后统一按节流刷新。
    let accepted;
    current.appending = true;
    try { accepted = current.handle.append?.(related.map(ev => ({ ...ev, kind: 'erc20' }))) ?? []; }
    finally { current.appending = false; }
    for (const event of accepted) current.highlights.set(xkey(event), Date.now() + 3000);
    if (accepted.length) {
      const expiry = setTimeout(() => {
        for (const [key, until] of current.highlights) if (until <= Date.now()) current.highlights.delete(key);
        if (entry === current && opened) {
          if (current.handle.state().transfers === drawnTransfers) renderRecent(); else update();
        }
      }, 3000);
      expiry.unref?.();
    }
    update();
  }
  function close() {
    if (!opened) return;
    closeTransfer();
    closeSelection();
    requests?.abort(); requests = null;
    timeline.pause(); autoPause(venue); clearTimeout(timer); opened = false; revision++; root.hidden = true; document.body.classList.remove('lookup-open'); setExpanded(false); setMapVisible(false);
    options.onClose?.();
    if (root.contains(document.activeElement)) focusBefore?.focus?.({ preventScroll: true });
    focusBefore = null;
  }
  function escape() {
    if (!opened) return false;
    if (!closeTransfer() && !closeSelection() && !collapse()) close();
    return true;
  }
  function setExpanded(value) {
    expanded = (venue || !!value) && (globalThis.innerWidth ?? 1024) > 640 && opened;
    root.classList.toggle('expanded', expanded); document.body.classList.toggle('lookup-expanded', expanded);
    fullBtn.textContent = t(expanded ? 'lookupCollapse' : 'lookupFull'); fullBtn.setAttribute('aria-expanded', String(expanded));
    fullBtn.hidden = venue || (globalThis.innerWidth ?? 1024) <= 640;
    if (!venue) syncUrl(opened ? addr : '', expanded);
    map?.resize();
  }
  function collapse() { if (venue || !expanded) return false; setExpanded(false); return true; }
  globalThis.addEventListener?.('resize', () => { if (opened) setExpanded(expanded); else fullBtn.hidden = venue || (globalThis.innerWidth ?? 1024) <= 640; });
  fullBtn.hidden = venue || (globalThis.innerWidth ?? 1024) <= 640;
  bus.on('lang', texts);
  bus.on('action:start', () => { if (opened) renderRecords(); });
  bus.on('tv', value => { tv = value; if (value && venue) close(); else autoVisibility(); });
  document.addEventListener('visibilitychange', autoVisibility);
  texts();
  return {
    open, close, append, collapse, configure, escape,
    state: () => ({ open: opened, expanded, timeline: timeline.state(), ledger: ledger.state(), addr, status, layout: (map?.state().layout ?? 'graph'), nodes: graph?.nodes.length ?? 0, edges: graph?.edges.length ?? 0, segments: entry?.handle?.state().segments ?? 0, truncated: false, scan: entry?.handle ? Object.fromEntries(['status', 'segments', 'requests', 'bytes', 'transfers', 'frontier', 'bound', 'head', 'error', 'gapMs', 'source', 'quota', 'pages', 'fallbackReason', 'limited'].map(key => [key, entry.handle.state()[key]])) : null }),
  };
}
