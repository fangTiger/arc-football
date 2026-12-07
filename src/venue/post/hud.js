import '../market-copy.js';
import { postSource } from './copy.js';
import { lang, t } from '../../world/i18n-city.js';
import { fitText } from '../../ui/report-card.js';
import { formatSummaryAmount, formatTokenAmount } from '../amount.js';
import { field, getRows, time } from '../market-hud.js';
import { node, renderNode } from '../hud/nodes.js';
import { postInitial, postSummary } from './rules.js';

const types = { pos: 'postPos', epos: 'postEpos', atm: 'postAtm', bank: 'postBank', push: 'postPush', ramp: 'postRamp', other: 'postOther' };
const intents = { 1: 'postWithdraw', 2: 'postDeposit', 3: 'postSwap', 5: 'postSavings', 6: 'postSavings',
  7: 'postLoan', 9: 'postPoints' };
const direction = { out: 'postOut', in: 'postIn', account: 'postAccounts' };
const ranked = entries => entries.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const currencyEntries = score => ranked(Object.entries(score.currencies).map(([key, { count }]) => [key, count]));
const typeEntries = score => ranked(Object.entries(score.types));
const paint = ['#e4b86c', '#91cfb9', '#89b6ec', '#d59a81', '#c6a0db', '#b6ba88'];

export function fiat(amount, currency, compact = false) {
  // 法币统一两位小数；仅在流水、跑马灯里对 1 万以上的大额用紧凑写法
  const large = compact && Number(amount) / 1e18 >= 10_000;
  return currency + ' ' + (large ? formatSummaryAmount(Number(amount) / 1e18) : formatTokenAmount(amount, 18, 2));
}

function describeAction(action) {
  const { kind, category, currency, amount, at, block, ref, settlement, settlementAmount, transactionType } = action;
  const way = t(direction[kind]);
  const letter = kind !== 'account';
  const type = letter ? t(types[category]) : way;
  const label = category === 'other' && transactionType ? transactionType : type;
  const value = letter ? fiat(amount, currency, true) : '—';
  const timestamp = new Date(at).toLocaleString(lang() === 'zh' ? 'zh-CN' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'medium', hourCycle: 'h23',
  });
  return {
    ref, label: [way, ...(letter ? [label, value] : [])].join(' · '), detailTitle: t('marketOverview'),
    columns: [time(at), way, letter ? label : '—', value].map(value => ({ value })),
    fields: [field('postType', label), field('postDirection', way), field('postCurrency', currency ?? '—'),
      field('postAmount', letter ? fiat(amount, currency) : '—'), field('postTime', timestamp), field('postBlock', block)],
    sections: [{ title: t('postTechnical'), collapsed: true, fields: [
      { ...field('marketTx', ref.tx), copy: ref.tx },
      ...(letter ? [field('postSettlement', settlement
        ? settlement + ' ' + formatTokenAmount(settlementAmount, 18)
        : t('postUnknownToken') + ' · ' + settlementAmount + ' (' + t('marketRaw') + ')')] : []),
      field('postSource', postSource[lang()]),
    ] }],
  };
}

function showAnalysis(document, currencies, categories) {
  let percent = 0;
  const total = currencies.reduce((n, [, count]) => n + count, 0);
  const segments = currencies.map(([, count], index) => {
    const start = percent;
    percent += count / total * 100;
    return paint[index % paint.length] + ' ' + start + '% ' + percent + '%';
  });
  const list = values => values.length ? node('ul', null, values.map(value => node('li', value))) : node('p', t('venueEmpty'));
  const root = renderNode(document, node('section', null, [
    node('h3', t('postCurrencies')),
    list(currencies.map(([code, count]) => code + ' · ' + count + ' · ' + Math.round(count / total * 100) + '%')),
    node('h3', t('postTypes')),
    list(categories.map(([type, count]) => t(types[type]) + ' · ' + count)),
  ]));
  if (segments.length) {
    const ring = document.createElement('div');
    ring.className = 'post-ring';
    ring.setAttribute('aria-hidden', 'true');
    ring.style.backgroundImage = 'conic-gradient(' + segments.join(', ') + ')';
    root.firstElementChild.after(ring);
  }
  return root;
}

function boardTotals(counts) {
  const totals = {};
  for (const [id, count] of Object.entries(counts)) {
    const key = intents[id];
    if (key) totals[key] = (totals[key] ?? 0) + count;
  }
  return totals;
}

function boardText(board) {
  if (!board) return t('venueNoSamples');
  if (board.skipped) return t('postBoardSkipped');
  return Object.entries(boardTotals(board.counts)).map(([key, count]) => t(key) + ' ' + count).join(' · ') || t('postNoIntents');
}

export function postIntentCards(board) {
  const keys = ['postDeposit', 'postWithdraw', 'postSwap', 'postSavings', 'postLoan', 'postPoints'];
  const totals = board?.counts && boardTotals(board.counts);
  return keys.map(key => [t(key), totals ? totals[key] ?? 0 : '—']);
}

export function postHud({ state, backfill }, runtime) {
  const score = postSummary(state);
  const rows = getRows(state.recent, describeAction);
  return {
    metrics: [field('postOut', score.out), field('postIn', score.in), field('postTopCurrency', score.topCurrency ?? '—'),
      field('postTopType', score.topType ? t(types[score.topType]) : '—'), field('postAccounts', score.accounts)],
    feedTitle: t('postFeed'), actions: rows, ticker: rows.slice(0, 6).map(row => row.label), describeAction,
    ...(runtime.follow && { follow: { ...runtime.follow, label: t('postFollow') } }),
    ...(backfill?.truncated && { feedNotice: t('postPartial') }),
    ...(backfill?.status === 'error' && { feedNotice: t('postFillError') }),
    tabs: [{ label: t('postAnalysis'), draw: document => showAnalysis(document, currencyEntries(score), typeEntries(score)) },
      { label: t('postBoard'), draw: document => renderNode(document, node('section', null, [
        node('h3', t('postBoard')), node('p', boardText(runtime.board)),
        ...(runtime.board?.blocks ? [node('p', t('postSample', { n: runtime.board.blocks }))] : []),
      ])) }],
  };
}

export function postReport(snapshot, net) {
  const { start, end, data = postSummary(postInitial) } = snapshot;
  const { count, out, in: incoming, accounts, blocks, peak } = data;
  const currencies = currencyEntries(data).map(([currency, n]) => {
    const totals = data.currencies[currency];
    return currency + ' · ' + n + '    ' + t('postOut') + ' ' + fiat(totals.out, currency) + '    ' + t('postIn') + ' ' + fiat(totals.in, currency);
  });
  const categories = typeEntries(data).map(([key, n]) => t(types[key]) + ' · ' + n);
  const columns = [{ heading: t('postCurrencies'), rows: currencies }, { heading: t('postTypes'), rows: categories }];
  return {
    title: t('postReport'), net: { key: net.key }, period: { start, end, empty: count === 0 }, eventCount: count,
    firstBlock: blocks?.[0], lastBlock: blocks?.[1],
    footer: { url: globalThis.location ? globalThis.location.origin + '/?place=post' : '', disclaimer: t('rpDisclaimer') },
    metrics: [field('postOut', out), field('postIn', incoming), field('postAccounts', accounts),
      { ...field('postPeak', peak ? time(Number(peak[0])).slice(0, 5) + ' · ' + peak[1] : '—'), emptyValue: '—' }],
    hero(ctx, { x, y, width, height }) {
      ctx.textAlign = 'left';
      let left = x;
      for (const [index, { heading, rows }] of columns.entries()) {
        const cellWidth = width * (index === 0 ? .72 : .28);
        const step = Math.min(32, (height - 62) / Math.max(1, rows.length));
        ctx.fillStyle = index === 0 ? '#242f34' : '#1d292f';
        ctx.fillRect(left, y, cellWidth - 4, height);
        ctx.fillStyle = '#f2c984';
        ctx.font = '700 22px system-ui, sans-serif';
        ctx.fillText(heading, left + 20, y + 28);
        ctx.fillStyle = '#f1e7d6';
        ctx.font = '500 ' + Math.max(10, Math.min(19, step * .77)) + 'px system-ui, sans-serif';
        const measure = value => ctx.measureText(value).width;
        rows.forEach((row, i) => ctx.fillText(fitText(measure, row, cellWidth - 40), left + 20, y + 59 + i * step));
        left += cellWidth;
      }
    },
  };
}
