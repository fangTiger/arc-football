import { USDC } from '../../config.js';
import { describeSwap } from '../bazaar/swap.js';
import { coverBlock, eventKey, eventOrder, hourStart, inHour } from '../hourly.js';
import { shortAddress } from '../log-fields.js';
import { TOKENS } from '../venue-tokens.js';
import { channelOf } from './channels.js';

export const exchangeTokenLabel = (id, unknown = '代币') => TOKENS[id]?.symbol ?? unknown + ' ' + shortAddress(id);

export function exchangeQuote(pair) {
  return [pair?.token0, pair?.token1].find(token => token === USDC) ??
    [pair?.token0, pair?.token1].find(token => TOKENS[token]?.symbol === 'EURC');
}

export function exchangeTrade(event) {
  const { pair } = event;
  const channel = channelOf(event.sender);
  const quote = exchangeQuote(pair);
  const reason = '交易池 Swap 记录一笔成交';
  if (!quote || pair.token0 === pair.token1) return { ...event, channel, reason };
  const quoteIndex = Number(pair.token1 === quote);
  const base = quoteIndex ? pair.token0 : pair.token1;
  const unit = TOKENS[quote].symbol;
  const decimals = quote === USDC && pair.nativeUsdc ? 18 : TOKENS[quote].decimals;
  const raw = quoteIndex ? event.amount1 : event.amount0;
  const absolute = raw < 0n ? -raw : raw;
  const amount = Number(absolute) / 10 ** decimals;
  const baseDecimals = TOKENS[base]?.decimals ?? event.decimals;
  const { price, direction } = describeSwap(event, {
    baseIndex: 1 - quoteIndex,
    tokens: [pair.token0, pair.token1].map(token => token === quote ? TOKENS[quote] :
      { symbol: exchangeTokenLabel(base), decimals: baseDecimals }),
  });
  const large = quote === USDC && absolute >= 10_000n * 10n ** BigInt(decimals);
  return { ...event, channel, key: base + ':' + quote, base, unit, amount, large, direction, reason,
    price: baseDecimals != null && Number.isFinite(price) && price > 0 ? price : null };
}

const empty = (start, basis = new Map(), visitPrices = new Map()) => ({
  start, basis, visitPrices, count: 0, other: 0, identifying: 0, usdc: 0, eurc: 0, newListings: 0, blocks: null,
  channels: Object.fromEntries(['router', 'aggregator', 'bot', 'other'].map(type => [type, { count: 0, usdc: 0, eurc: 0 }])),
  pairs: new Map(), seen: new Set(), pending: new Map(), recent: [], quotedRecent: [], listings: [],
});
export const exchangeInitial = empty(null);

export function rankQuotes(state, sort = 'volume') {
  return [...state.pairs.values()].sort((a, b) =>
    (sort === 'change' ? (b.change ?? -Infinity) - (a.change ?? -Infinity) : b.volume - a.volume) ||
    a.key.localeCompare(b.key));
}

function recordPrice(state, trade, now) {
  if (trade.price == null) return;
  const first = state.basis.get(trade.key);
  if (!first || eventOrder(trade, first) < 0) state.basis.set(trade.key, trade);
  if (trade.at >= now - 300_000) {
    const points = state.visitPrices.get(trade.key) ?? [];
    state.visitPrices.set(trade.key, [...points.filter(point => point.at >= now - 300_000), trade].sort(eventOrder));
  }
}

function recordTrade(state, trade, now, previous) {
  const { type } = trade.channel;
  const channel = { ...state.channels[type] };
  channel.count += Number(!previous);
  state.channels[type] = channel;
  if (!trade.key) return;
  const { key, unit } = trade;
  const extra = trade.amount - (previous?.amount ?? 0);
  state[unit.toLowerCase()] += extra;
  channel[unit.toLowerCase()] += extra;
  const current = state.pairs.get(key) ?? { key, unit, count: 0, volume: 0, points: [] };
  const row = { ...current, count: current.count + Number(!previous?.key), volume: current.volume + extra };
  if (!row.latest || row.latest.price == null && eventOrder(trade, row.latest) > 0) row.latest = trade;
  if (trade.price != null) {
    recordPrice(state, trade, now);
    row.points = [...row.points, trade].sort(eventOrder).slice(-24);
    row.latest = row.points.at(-1);
  }
  state.pairs.set(key, row);
}

const needsDetails = trade => !trade.pair ||
  (trade.base && TOKENS[trade.base]?.decimals === undefined && trade.decimals === undefined);
const classification = trade => !trade.pair ? 'identifying' : !exchangeQuote(trade.pair) ? 'other' : null;

export function reduceExchange(previous = exchangeInitial, { now, events }) {
  const start = hourStart(now);
  const current = previous.start === start ? previous : empty(start, previous.basis, previous.visitPrices);
  if (!events.length) return { state: current, actions: [] };
  const state = { ...current, basis: new Map(current.basis), pairs: new Map(current.pairs),
    visitPrices: new Map(current.visitPrices), seen: new Set(current.seen), pending: new Map(current.pending),
    channels: { ...current.channels } };
  for (const [key, points] of state.visitPrices) {
    if (points.at(-1).at < now - 300_000) state.visitPrices.delete(key);
  }
  const actions = [];
  const changes = new Map();
  for (const event of events) {
    if (event.kind === 'visit') {
      state.basis.clear();
      for (const [id, trade] of state.pending) state.pending.set(id, { ...trade, animate: false });
      for (const [key, points] of state.visitPrices) {
        const first = points.find(point => point.at >= now - 300_000);
        if (first) state.basis.set(key, first);
      }
      for (const [key, row] of state.pairs) {
        const first = state.basis.get(key);
        state.pairs.set(key, { ...row, change: first && row.latest.price != null ? row.latest.price / first.price - 1 : undefined });
      }
    }
  }
  for (const event of events.filter(event => event.ref).sort(eventOrder)) {
    const currentHour = inHour(event, start);
    if (!currentHour && (event.kind === 'listing' || event.at >= start || event.at < now - 300_000)) continue;
    const id = eventKey(event);
    if (state.seen.has(id)) continue;
    state.seen.add(id);
    if (currentHour) state.blocks = coverBlock(state.blocks, event.block);
    if (event.kind === 'listing') {
      state.newListings++;
      state.listings = [...state.listings, event].sort(eventOrder).slice(-6).reverse();
      actions.push({ ...event, reason: 'V4 Initialize 登记新交易池' });
      continue;
    }
    const trade = exchangeTrade(event);
    if (needsDetails(trade)) state.pending.set(id, trade);
    if (!currentHour) { recordPrice(state, trade, now); continue; }
    state.count++;
    const category = classification(trade);
    if (category) state[category]++;
    recordTrade(state, trade, now);
    changes.set(id, trade);
    actions.push(trade);
  }
  for (const details of events.filter(event => event.kind === 'details')) {
    const ready = new Map(details.events.map(event => [eventKey(event), event]));
    if (details.pair) for (const [id, trade] of state.pending) {
      if (trade.pool === details.pool && !ready.has(id)) {
        ready.set(id, { ...trade, pair: details.pair, decimals: details.decimals });
      }
    }
    for (const event of [...ready.values()].sort(eventOrder)) {
      const id = eventKey(event), before = state.pending.get(id);
      if (!before) continue;
      const trade = exchangeTrade({ ...event, animate: before.animate });
      if (needsDetails(trade)) state.pending.set(id, trade);
      else state.pending.delete(id);
      if (!inHour(trade, start)) { recordPrice(state, trade, now); continue; }
      const oldCategory = classification(before), newCategory = classification(trade);
      if (oldCategory !== newCategory) {
        if (oldCategory) state[oldCategory]--;
        if (newCategory) state[newCategory]++;
      }
      recordTrade(state, trade, now, before);
      changes.set(id, trade);
      actions.push({ ...trade, detailUpdate: true, previouslyLarge: before.large });
    }
  }
  for (const [key, row] of state.pairs) {
    const first = state.basis.get(key);
    if (row.latest.price != null && first) state.pairs.set(key, { ...row, change: row.latest.price / first.price - 1 });
  }
  const recent = new Map(state.recent.map(event => [eventKey(event), event]));
  for (const [key, trade] of changes) recent.set(key, trade);
  state.recent = [...recent.values()].sort(eventOrder).slice(-45);
  const quotes = new Map(state.quotedRecent.map(event => [eventKey(event), event]));
  for (const [key, trade] of changes) if (trade.pair) quotes.set(key, trade);
  state.quotedRecent = [...quotes.values()].sort(eventOrder).slice(-8);
  return { state, actions };
}

export function exchangeSummary(state) {
  const { count, other, identifying, usdc, eurc, newListings, blocks } = state;
  const byChange = rankQuotes(state, 'change');
  const reportRow = row => row && ({ key: row.key, base: row.latest.base, unit: row.unit, amount: row.volume, change: row.change });
  return { count, other, identifying, usdc, eurc, newListings, blocks, active: state.pairs.size,
    autoShare: count ? state.channels.bot.count / count : null,
    topVolume: reportRow(rankQuotes(state)[0]), topRise: reportRow(byChange.find(row => row.change > 0)),
    topFall: reportRow(byChange.findLast(row => row.change < 0)) };
}

export function createBlockTrades() {
  let current, expires = 0;
  const queue = [];
  return {
    get current() { return current; },
    get queued() { return queue.length; },
    add(trade, now) {
      if (!trade.large || trade.animate === false) return;
      if (!current) { current = trade; expires = now + 3000; }
      else if (queue.length < 3) queue.push(trade);
    },
    tick(now) {
      if (current && now >= expires) { current = queue.shift(); expires = now + 3000; }
    },
    clear() { current = undefined; queue.length = 0; },
  };
}
