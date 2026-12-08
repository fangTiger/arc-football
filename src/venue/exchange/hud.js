import { lang, t } from '../../world/i18n-city.js';
import { shortAddress } from '../log-fields.js';
import { node, renderNode } from '../hud/nodes.js';
import { copyField, field, getRows, link, percent, section, time, transaction } from '../market-hud.js';
import { exchangeSummary, exchangeTokenLabel, rankQuotes } from './rules.js';

const name = id => exchangeTokenLabel(id, t('exchangeUnknown'));
export const tradePair = ({ base, unit, pair, pool }) => base ? name(base) + ' / ' + unit
  : pair ? [pair.token0, pair.token1].map(name).join(' / ') : shortAddress(pool);
export const tradeDirection = ({ direction }) => t(({ buy: 'exchangeBuy', sell: 'exchangeSell' })[direction] ?? 'exchangeFlat');
export const tradePrice = ({ price, unit }) => price == null ? '—' :
  (price < .000001 ? price.toExponential(4) : price.toLocaleString(lang(), { maximumSignificantDigits: 6 })) + ' ' + unit;
export const quotePrice = trade => trade.price == null ? t('exchangePricing') : tradePrice(trade);
export const tradeAmount = (amount, unit) => amount == null ? '—' : amount.toLocaleString(lang(), { maximumFractionDigits: 2 }) + ' ' + unit;
export const quoteChange = value => (value > 0 ? '▲ ' : value < 0 ? '▼ ' : '') + percent(value, true);
const trend = value => value > 0 ? 'exchange-up' : value < 0 ? 'exchange-down' : '';

export function exchangeRow(event) {
  const pair = tradePair(event), version = event.version.toUpperCase();
  const listing = event.kind === 'listing';
  const direction = tradeDirection(event), price = tradePrice(event), amount = tradeAmount(event.amount, event.unit);
  const equation = event.price == null ? price : '1 ' + name(event.base) + ' = ' + price;
  const columns = listing ? [time(event.at), pair, shortAddress(event.pool)] : [time(event.at), pair, direction, price, amount];
  return {
    ...event, label: columns.slice(1).join(' · '), detailTitle: listing ? t('exchangeListing') : pair,
    columns: columns.map((value, index) => ({ tag: index ? 'span' : 'time', value })),
    fields: [field('exchangePair', pair), field('exchangeVersion', version), ...(!listing ?
      [field('exchangeDirection', direction), field('exchangePrice', equation), field('exchangeAmount', amount)] : [])],
    sections: [section('marketChain', [
      copyField('exchangePool', event.pool), copyField('exchangeTrader', event.sender),
      ...(event.recipient ? [copyField('exchangeRecipient', event.recipient)] : []), transaction(event.ref.tx),
    ])],
    reason: listing ? undefined : t('exchangeRule'), note: t('exchangeNotice'),
  };
}

function drawQuotes(document, state, select, runtime) {
  const content = document.createElement('section');
  const controls = document.createElement('div');
  controls.className = 'exchange-sort';
  const rows = document.createElement('div');
  const volumeRows = rankQuotes(state);
  function draw() {
    const ranked = sort === 'change' ? rankQuotes(state, sort) : volumeRows;
    for (const button of controls.children) button.setAttribute('aria-pressed', String(button.value === sort));
    const header = renderNode(document, { ...node('div', null,
      ['exchangePair', 'exchangePrice', 'exchangeChange', 'exchangeCount', 'exchangeVolume'].map(key => node('span', t(key)))),
      className: 'exchange-quote exchange-table-head' });
    rows.replaceChildren(header, ...ranked.map(row => renderNode(document, {
      ...node('button', null, [
        node('span', tradePair(row.latest)), node('span', quotePrice(row.latest)),
        { ...node('span', row.change == null ? '' : quoteChange(row.change)), className: trend(row.change) },
        node('span', row.count), node('span', tradeAmount(row.volume, row.unit)),
      ]), className: 'exchange-quote', onClick: () => select(exchangeRow(row.latest)),
    })));
    if (!ranked.length) rows.append(renderNode(document, node('p', t('exchangeAwait'))));
  }
  let sort = runtime.sort ?? 'volume';
  for (const [value, key] of [['volume', 'exchangeRankVolume'], ['change', 'exchangeRankChange']]) {
    const button = renderNode(document, { ...node('button', t(key)), onClick() { runtime.sort = sort = value; draw(); } });
    button.value = value;
    controls.append(button);
  }
  content.append(controls, rows);
  draw();
  return content;
}

function drawListings(document, state, select, net) {
  const rows = state.listings.map(event => ({
    ...node('li', null, [
      { ...node('button', [time(event.at), tradePair(event), shortAddress(event.pool)].join(' · ')), onClick: () => select(exchangeRow(event)) },
      link(t('venueTransaction'), net.tx + event.ref.tx),
    ]), className: 'exchange-listing',
  }));
  return renderNode(document, rows.length ? node('ul', null, rows) : node('p', t('exchangeAwaitListing')));
}

export function exchangeHud({ state }, runtime, net) {
  const { count, other, identifying, usdc, eurc, active, newListings } = exchangeSummary(state);
  const rows = getRows(state.recent, exchangeRow);
  return {
    metrics: [field('exchangeCount', count), field('exchangeVolume', tradeAmount(usdc, 'USDC')),
      ...(eurc ? [{ label: 'EURC', value: tradeAmount(eurc, 'EURC') }] : []),
      field('exchangeActive', active), field('exchangeListings', newListings), field('exchangeOther', other),
      field('exchangeIdentifying', t('exchangeTradeCount', { n: identifying }))],
    actions: rows, feedNotice: t('exchangeNotice'), ticker: getRows(state.quotedRecent.slice(-6), exchangeRow).map(row => row.label),
    tabs: [
      { label: t('exchangeQuotes'), draw: (document, select) => drawQuotes(document, state, select, runtime) },
      { label: t('exchangeListings'), draw: (document, select) => drawListings(document, state, select, net) },
    ],
  };
}

export function exchangeReport(snapshot, net) {
  const data = snapshot.data;
  const summary = (row, value) => row ? tradePair(row) + ' · ' + value : '—';
  return {
    title: () => t('exchangeReport'), net, previewOnly: true, period: { ...snapshot, empty: !data?.count && !data?.newListings },
    eventCount: (data?.count ?? 0) + (data?.newListings ?? 0), firstBlock: data?.blocks?.[0], lastBlock: data?.blocks?.[1],
    metrics: [
      field('exchangeHighestVolume', summary(data?.topVolume, tradeAmount(data?.topVolume?.amount, data?.topVolume?.unit))),
      field('exchangeTopRise', data?.topRise ? summary(data.topRise, quoteChange(data.topRise.change)) : '—'),
      field('exchangeTopFall', data?.topFall ? summary(data.topFall, quoteChange(data.topFall.change)) : '—'),
      field('exchangeListings', data?.newListings ?? 0),
    ],
    hero(ctx, box) {
      const values = [field('exchangeCount', data.count), field('exchangeVolume', tradeAmount(data.usdc, 'USDC')),
        field('exchangeActive', data.active), field('exchangeOther', data.other)];
      if (data.eurc) values.push({ label: 'EURC', value: tradeAmount(data.eurc, 'EURC') });
      ctx.textAlign = 'left';
      for (const [i, { label, value }] of values.entries()) {
        const y = box.y + 35 + i * 64;
        ctx.fillStyle = '#335463';
        ctx.fillRect(box.x + 26, y + 30, box.width - 52, 1);
        ctx.fillStyle = '#99c7ca';
        ctx.font = '600 20px system-ui,sans-serif';
        ctx.fillText(label, box.x + 29, y, 350);
        ctx.fillStyle = '#e2fff5';
        ctx.font = '700 28px ui-monospace,monospace';
        ctx.fillText(value, box.x + 430, y, box.width - 465);
      }
    },
    footer: { disclaimer: t('exchangeNotice'), url: '' },
  };
}
