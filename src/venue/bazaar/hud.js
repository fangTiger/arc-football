import '../market-copy.js';
import { describeHexChip, lookupAddress } from '../../ui/hex-chip.js';
import { t } from '../../world/i18n-city.js';
import { USDC } from '../../config.js';
import { cameraFollow } from '../camera-follow.js';
import { formatSummaryAmount } from '../amount.js';
import { node, renderNode } from '../hud/nodes.js';
import { shortAddress } from '../log-fields.js';
import { actionRows, amount, bulletin, copyField, field, getRows, percent, priceText, section, time, transaction } from '../market-hud.js';
import { TOKENS } from '../venue-tokens.js';
import { summarizeBazaar } from './report.js';

export const pairName = row => row.label?.startsWith('池 #')
  ? t('bazaarPoolUnknown', { id: row.label.slice(3) }) : row.label;
const direction = { buy: 'bazaarBuy', sell: 'bazaarSell', flat: 'bazaarFlat' };
const reasonDirection = { buy: 'bazaarDirectionBuy', sell: 'bazaarDirectionSell', flat: 'bazaarFlat' };
const reasonSign = { positive: 'bazaarPositive', negative: 'bazaarNegative', zero: 'bazaarZero' };

function quantity(row, token, raw, index) {
  const known = TOKENS[token];
  const label = known?.symbol ?? (token ? shortAddress(token) : t('keysToken') + ' ' + index);
  return { label, value: amount(raw < 0n ? -raw : raw,
    token === USDC && row.pair?.nativeUsdc ? 18 : known?.decimals, label) };
}

export function describeTrade(row) {
  const name = pairName(row);
  const action = row.baseLabel ? t(direction[row.direction], { asset: row.baseLabel }) : t('bazaarFlat');
  const summary = row.baseLabel ? action : name;
  const usdcIndex = row.pair?.token0 === USDC ? 0 : row.pair?.token1 === USDC ? 1 : null;
  const total = usdcIndex == null ? '—' : formatSummaryAmount(row.volumeUsdc) + ' USDC';
  return {
    ref: row.ref, trade: row, label: [time(row.at), summary, total].join(' · '),
    columns: [
      { tag: 'time', value: time(row.at), className: 'market-row-time' },
      { tag: 'span', value: summary, className: 'market-row-' + row.direction },
      { tag: 'span', value: total, className: 'market-row-amount' },
    ],
    detailTitle: t('marketOverview'),
    fields: [field('bazaarPair', name), field('bazaarDirection', action)],
    sections: [
      section('marketAmounts', [
        quantity(row, row.pair?.token0, row.amount0, 0),
        quantity(row, row.pair?.token1, row.amount1, 1),
        ...(row.price != null ? [field('bazaarPrice', priceText(row.price, row.unit))] : []),
      ]),
      section('marketChain', [
        copyField(row.version === 'v4' ? 'poolId' : 'bazaarPool', row.pool, { prefix: row.version }),
        ...(row.fee != null ? [field('bazaarFee', (row.fee / 10_000).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') + '%')] : []),
        copyField('bazaarSender', row.sender), transaction(row.ref.tx),
      ]),
    ],
    reason: row.reason && t('bazaarSwapReason', {
      version: row.version, index: row.reason.index, sign: t(reasonSign[row.reason.sign]), direction: t(reasonDirection[row.direction]),
    }),
    note: t('bazaarNotice'),
  };
}

function trend(document, rows) {
  const prices = rows.filter(trade => trade.price != null).map(trade => trade.price);
  if (!prices.length) return null;
  const graph = document.createElement('canvas');
  graph.className = 'market-chart';
  graph.width = 580;
  graph.height = 152;
  graph.setAttribute('aria-label', t('bazaarTrend'));
  const ctx = graph.getContext('2d');
  const low = Math.min(...prices), high = Math.max(...prices);
  ctx.strokeStyle = '#ffca82';
  ctx.lineWidth = 4;
  ctx.beginPath();
  prices.forEach((price, i) => {
    const x = prices.length === 1 ? 290 : 18 + 544 * i / (prices.length - 1);
    const y = high === low ? 77 : 115 - 89 * (price - low) / (high - low);
    if (i) ctx.lineTo(x, y);
    else { ctx.moveTo(x, y); if (prices.length === 1) ctx.lineTo(x + 3, y); }
  });
  ctx.stroke();
  ctx.fillStyle = '#ffe1be';
  ctx.font = '23px system-ui';
  ctx.fillText(priceText(prices.at(-1), rows.at(-1)?.unit), 18, 142, 544);
  return graph;
}

function stallPanel(state, runtime, document, select) {
  const root = document.createElement('section');
  const paint = () => {
    const stall = state.pools.get(runtime.pool);
    if (!stall) {
      runtime.pool = null;
      const rows = state.stalls.map(({ pool, last }) => node('li', null, [{
        ...node('button', pairName(last)), onClick: () => { runtime.pool = pool; paint(); },
      }]));
      root.replaceChildren(renderNode(document, node('h3', t('bazaarStall'))),
        renderNode(document, rows.length ? { ...node('ul', null, rows), className: 'market-list' } : node('p', t('venueEmpty'))));
      return;
    }
    const back = renderNode(document, { ...node('button', t('marketBack')), onClick: () => { runtime.pool = null; paint(); } });
    const addresses = new Map();
    const trades = stall.trades.slice().sort((a, b) => a.at - b.at);
    for (const { sender } of trades) addresses.set(sender, 1 + (addresses.get(sender) ?? 0));
    const list = [...addresses].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([address, count]) =>
      node('li', null, [describeHexChip(address, { lookup: true, openLookup: lookupAddress }), node('span', ' · ' + count)]));
    root.replaceChildren(renderNode(document, node('h3', pairName(stall.last))), back);
    const graph = trend(document, trades);
    if (graph) root.append(graph);
    root.append(...[
      node('h3', t('bazaarAddresses')), node('ul', null, list), node('h3', t('venueFeed')),
    ].map(description => renderNode(document, description)), actionRows(document, getRows(trades.slice(-16), describeTrade), select));
  };
  paint();
  return root;
}

const busiest = data => data.busiestMinute ? time(data.busiestMinute.at) + ' · ' + data.busiestMinute.count : '—';

export function bazaarHud({ state, period }, runtime) {
  const score = summarizeBazaar(state, period);
  const rows = getRows(state.recent, describeTrade);
  const rise = score.changes[0];
  return {
    metrics: [field('bazaarTrades', score.count), field('bazaarStalls', state.pools.size), field('bazaarVisitors', score.addresses),
      field('bazaarHottest', score.trades[0] ? pairName(score.trades[0]) : '—'), field('bazaarBusy', busiest(score)),
      field('bazaarVolume', formatSummaryAmount(score.volumeUsdc) + ' USDC'), field('bazaarRise', rise?.change > 0 ? pairName(rise) + ' ' + percent(rise.change, true) : '—')],
    actions: rows,
    ticker: rows.slice(0, 8).map(({ columns }) => columns.map(({ value }) => value).join(' · ')),
    follow: { ...cameraFollow, label: t('bazaarFollow') },
    describeAction(action) {
      const trade = action.trade ?? action;
      const current = state.pools.get(trade.pool)?.trades.find(({ ref }) => ref.tx === trade.ref.tx && ref.logIndex === trade.ref.logIndex);
      return trade.amount0 != null ? describeTrade(current ?? trade) : action;
    },
    tabs: [{ label: t('bazaarStall'), draw: (document, select) => stallPanel(state, runtime, document, select) }],
  };
}

export function bazaarReport(snapshot, net) {
  const data = snapshot.data;
  const columns = [
    { heading: t('bazaarTradeRank'), rows: (data?.trades ?? []).map(row => pairName(row) + '   ·   ' + row.count) },
    { heading: t('bazaarChanges'), rows: (data?.changes ?? []).map(row => pairName(row) + '   ·   ' + percent(row.change, true)) },
    { heading: t('bazaarNewRank'), rows: (data?.newStalls ?? []).map(row => time(row.openedAt) + '   ·   ' + pairName(row)) },
  ];
  return bulletin(snapshot, net, t('bazaarReport'), [
    field('bazaarTrades', data?.count ?? 0), field('bazaarVolume', formatSummaryAmount(data?.volumeUsdc ?? 0) + ' USDC'),
    field('bazaarBusy', data ? busiest(data) : '—'), field('bazaarVisitors', data?.addresses ?? 0),
  ], columns, data?.count, t('bazaarReportDisclaimer'));
}
