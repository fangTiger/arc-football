// 明细查询不依赖 DOM；金额比较与导出均保持六位整数精度。
import { ZERO, TEAM, LEDGER_PAGE } from '../config.js';
import { teamOfAddr } from '../match/rules.js';
import { renderNode, txLink } from '../venue/hud/nodes.js';
import { fmtDateTime, shortA, fmtRaw6 } from './format.js';

export function rowDirection(row, center) {
  const addr = center?.toLowerCase();
  return row.from.toLowerCase() === addr ? row.to.toLowerCase() === addr ? 'self' : 'out' : 'in';
}
export function rowKind(row) {
  const from = row.from.toLowerCase(), to = row.to.toLowerCase();
  return from === ZERO ? 'throw' : to === ZERO ? 'out' : teamOfAddr(from) === teamOfAddr(to) ? 'pass' : 'steal';
}
export function filterRows(rows, { center, dir = 'all', party, minAmount = 0, maxBlock = null } = {}) {
  const target = party?.toLowerCase(), addr = center?.toLowerCase(), min = BigInt(Math.round(Number(minAmount) * 1e6));
  return rows.filter(r => (maxBlock == null || r.block <= maxBlock) && (dir === 'all' || rowDirection(r, addr) === dir)
    && (!target || (r.from.toLowerCase() === addr ? r.to.toLowerCase() : r.from.toLowerCase()) === target)
    && BigInt(r.amountRaw) >= min);
}
export function sortRows(rows, sort = 'time-desc') {
  const amount = sort.startsWith('amount'), sign = sort.endsWith('asc') ? 1 : -1;
  return rows.slice().sort((a, b) => sign * (amount
    ? (BigInt(a.amountRaw) < BigInt(b.amountRaw) ? -1 : BigInt(a.amountRaw) > BigInt(b.amountRaw) ? 1 : 0)
    : a.block - b.block || (a.idx ?? 0) - (b.idx ?? 0)));
}
export function pageRows(rows, page = 1, size = LEDGER_PAGE) {
  size = size === Infinity ? Math.max(1, rows.length) : Math.max(1, Math.floor(size) || LEDGER_PAGE);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  page = Math.max(1, Math.min(pages, Math.floor(page) || 1));
  return { rows: rows.slice((page - 1) * size, page * size), total: rows.length, page, pages, size };
}
const amountText = raw => { const value = BigInt(raw); return `${value / 1000000n}.${String(value % 1000000n).padStart(6, '0')}`; };
export const typeKey = row => row.kind === 'native' ? 'ledgerNative' : row.kind === 'erc20' ? 'ledgerErc20' : 'na';
export function toCsv(rows, { t, center } = {}) {
  const escape = value => { const s = String(value); return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; };
  const header = ['ledgerTime', 'ledgerDirection', 'ledgerFrom', 'ledgerTo', 'ledgerAmount', 'ledgerType', 'cardPlay', 'cardBlock', 'ledgerHash'].map(key => t(key));
  const body = rows.map(r => [Number.isFinite(r.blockTime) ? new Date(r.blockTime).toISOString() : '', t('dir_' + rowDirection(r, center)), r.from, r.to,
    amountText(r.amountRaw), t(typeKey(r)), t('k_' + rowKind(r)), r.block, r.hash]);
  return '\ufeff' + [header, ...body].map(row => row.map(escape).join(',')).join('\r\n') + '\r\n';
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

export function createLedger(host, { net, onOpen, onChange, onExport, t }) {
  let current = { dir: 'all', party: null, pair: null, sort: 'time-desc', page: 1, size: LEDGER_PAGE, maxBlock: null, cutoffTime: '' }, view = { rows: [], total: 0, page: 1, pages: 1 };
  function button(text, action, attrs = {}) {
    const b = el('button', null, text); b.type = 'button';
    for (const [key, value] of Object.entries(attrs)) b.setAttribute(key, value);
    b.addEventListener('click', action); return b;
  }
  function setFilter(filter) {
    current = { ...current, ...filter, page: filter.page ?? 1 };
    if (onChange) onChange({ ...current }); else render(view);
  }
  function render(next) {
    view = next; current.page = next.page;
    const scroll = host.scrollTop;
    const active = host.contains(document.activeElement) ? document.activeElement : null;
    const focusedRow = active?.getAttribute('data-ledger-row'), focusedHash = active?.getAttribute('data-ledger-hash');
    host.replaceChildren();
    const top = el('div', 'ledger-top'); top.append(el('h3', null, t('ledgerTitle')), button(t('ledgerExport'), () => onExport?.({ ...current }), { 'data-action': 'export' })); host.append(top);
    const filters = el('div', 'ledger-filters');
    for (const dir of ['all', 'out', 'in', 'self']) filters.append(button(t('dir_' + dir), () => setFilter({ dir }), { 'data-dir': dir, 'aria-pressed': String(current.dir === dir) }));
    if (current.party) filters.append(button((current.pair ? t('ledgerPair', { from: shortA(current.pair[0]), to: shortA(current.pair[1]) }) : t('ledgerParty', { addr: shortA(current.party) })) + ' ×', () => setFilter({ party: null, pair: null }), { 'data-action': 'clear-party', title: current.party }));
    host.append(filters);
    if (current.maxBlock != null) {
      const follow = el('div', 'ledger-follow');
      follow.append(el('span', null, t('timelineFollow', { date: current.cutoffTime })), button(t('timelineUnfollow'), () => setFilter({ maxBlock: null, cutoffTime: '' }), { 'data-action': 'unfollow' }));
      host.append(follow);
    }
    if (next.dropped) host.append(el('p', 'lookup-warning', t('ledgerDropped')));
    const header = el('div', 'ledger-header ledger-grid');
    const columns = [['ledgerTime', 'time'], ['ledgerDirection'], ['lookupCounterparties'], ['ledgerAmount', 'amount'], ['ledgerType']];
    if (!next.neutral) columns.push(['cardPlay']);
    for (const [key, field] of columns) {
      if (field) {
        const active = current.sort.startsWith(field), ascending = current.sort.endsWith('asc');
        header.append(button(t(key) + (active ? ascending ? ' ↑' : ' ↓' : ''), () => setFilter({ sort: field + (active && !ascending ? '-asc' : '-desc') }), { 'data-sort': field, 'aria-label': t('ledgerSort', { field: t(key) }) }));
      } else header.append(el('span', null, t(key)));
    }
    host.append(header);
    const list = el('ul', 'ledger-rows'); let restoreFocus = null;
    for (const row of next.rows) {
      const key = `${row.hash}:${row.idx}:${row.block}`;
      const li = el('li'), b = button('', () => onOpen?.(row), { 'data-ledger-row': key, 'data-hash': row.hash });
      b.className = 'ledger-row ledger-grid';
      const remaining = (next.highlights?.get(next.keyOf?.(row)) ?? 0) - Date.now();
      if (remaining > 0) { li.className = 'lookup-new'; li.style.animationDuration = `${remaining}ms`; }
      const other = row.from === next.center ? row.to : row.from, team = next.neutral ? null : teamOfAddr(other), party = el('span', 'ledger-party mono', shortA(other));
      party.setAttribute('title', other); const dot = el('i', 'ledger-dot'); dot.style.background = team == null ? '#788593' : TEAM[team].color; party.append(dot);
      b.append(el('span', 'ledger-time', Number.isFinite(row.blockTime) ? t('timeApprox') + fmtDateTime(row.blockTime) : '—'),
        el('span', 'ledger-dir', t('dir_' + rowDirection(row, next.center))), party,
        el('span', 'num ledger-amount', fmtRaw6(row.amountRaw)), el('span', 'ledger-type', t(typeKey(row))));
      if (!next.neutral) b.append(el('span', 'ledger-kind', t('k_' + rowKind(row))));
      li.append(b);
      const reference = txLink(net, row.hash);
      if (reference) {
        const link = renderNode(document, { ...reference, text: shortA(row.hash), className: 'ledger-hash mono', title: row.hash });
        link.setAttribute('data-ledger-hash', key);
        li.append(link);
        if (focusedHash === key) restoreFocus = link;
      }
      list.append(li);
      if (focusedRow === key) restoreFocus = b;
    }
    host.append(list); restoreFocus?.focus({ preventScroll: true });
    if (!next.rows.length) host.append(el('p', 'lookup-muted', t('lookupNoTransfers')));
    const nav = el('nav', 'ledger-pages'), prev = button(t('ledgerPrev'), () => setFilter({ page: current.page - 1 }), { 'data-action': 'prev-page' }), nextBtn = button(t('ledgerNext'), () => setFilter({ page: current.page + 1 }), { 'data-action': 'next-page' });
    prev.disabled = next.page <= 1; nextBtn.disabled = next.page >= next.pages;
    nav.append(prev, el('span', null, t('ledgerPage', { n: next.page, m: next.pages, total: next.total })), nextBtn); host.append(nav);
    if (scroll != null) host.scrollTop = scroll;
  }
  return { render, setFilter, state: () => ({ ...current }) };
}
