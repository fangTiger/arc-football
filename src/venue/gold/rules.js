import { TRANSFER_TOPIC, ZERO } from '../../config.js';
import { describeSwap, parseSwap } from '../bazaar/swap.js';
import { coverBlock, eventKey, eventOrder, hourStart, inHour } from '../hourly.js';
import { logFields, topicAddress, words } from '../log-fields.js';
import { TOKENS } from '../venue-tokens.js';
import { BURN, CIRBTC, GOLD_PAIR, GOLD_POOLS, MINT, matchesGold } from './filters.js';

const priceFormatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatGoldPrice = value => Number.isFinite(value) ? priceFormatter.format(value) : '—';

export const CIRBTC_DECIMALS = TOKENS[CIRBTC].decimals;
const MIN_TRANSFER = 10n ** BigInt(CIRBTC_DECIMALS - 1);

export function parseGold(log, { now = Date.now(), pair = () => GOLD_PAIR } = {}) {
  if (!Array.isArray(log?.topics) || !matchesGold(log)) return null;
  if (log.address.toLowerCase() !== CIRBTC) {
    const swap = parseSwap(log, { now });
    if (!swap) return null;
    const priced = describeSwap({ ...swap, pair: pair(swap.pool) });
    return { ...swap, kind: 'price', amount: priced.amount < 0n ? -priced.amount : priced.amount,
      direction: priced.direction, price: priced.price, from: swap.sender, to: swap.recipient,
      reason: '用池子成交的 sqrtPriceX96 换算以 USDC 计价的 cirBTC 成交价' };
  }
  const base = logFields(log, now), [signature, first, second] = log.topics;
  const raw = words(log.data, 1);
  if (!base || !raw) return null;
  const amount = raw[0], topic = signature.toLowerCase();
  if (topic === TRANSFER_TOPIC && log.topics.length !== 3) return null;
  const from = topic === MINT ? ZERO : topicAddress(first);
  const to = topic === BURN ? ZERO : topicAddress(second ?? (topic === MINT ? first : null));
  if (!from || !to || from === ZERO && to === ZERO) return null;
  const kind = from === ZERO ? 'mint' : to === ZERO ? 'burn' : 'transfer';
  if (kind === 'transfer' && (amount < MIN_TRANSFER || GOLD_POOLS.includes(from) || GOLD_POOLS.includes(to))) return null;
  const reason = { mint: 'Mint 或零地址发出 Transfer', burn: 'Burn 或 Transfer 转入零地址',
    transfer: '双方为非零地址、均不在已核实池子中，金额至少 0.1 cirBTC' }[kind];
  return { ...base, kind, amount, from, to, reason };
}

const empty = start => ({ start, blocks: null, mints: 0, burns: 0, transfers: 0, minted: 0n, burned: 0n,
  trades: 0, first: null, last: null, high: null, low: null, top: [] });
export const goldInitial = { day: empty(null), latest: null, seen: new Set(), recent: [] };

export function reduceGold(state = goldInitial, { events, now }) {
  const start = hourStart(now), same = state.day.start === start;
  if (same && !events.length) return { state, actions: [] };
  const day = same ? { ...state.day } : empty(start);
  const seen = events.length ? new Set(state.seen) : state.seen;
  let latest = state.latest;
  const actions = [];
  for (const event of [...events].sort(eventOrder)) {
    const key = eventKey(event);
    if (seen.has(key)) continue;
    seen.add(key);
    const action = { ...event, type: event.kind };
    actions.push(action);
    if (action.type === 'price' && (!latest || eventOrder(action, latest) > 0)) latest = action;
    if (!inHour(action, start)) continue;
    day.blocks = coverBlock(day.blocks, action.block);
    if (action.type === 'price') {
      day.trades++;
      if (!day.first || eventOrder(action, day.first) < 0) day.first = action;
      if (!day.last || eventOrder(action, day.last) > 0) day.last = action;
      day.high = Math.max(day.high ?? action.price, action.price);
      day.low = Math.min(day.low ?? action.price, action.price);
    } else if (action.type === 'mint') {
      day.mints++;
      day.minted += action.amount;
    } else if (action.type === 'burn') {
      day.burns++;
      day.burned += action.amount;
    } else {
      day.transfers++;
      day.top = [...day.top, action].sort((a, b) => a.amount === b.amount ? eventOrder(a, b) : a.amount > b.amount ? -1 : 1).slice(0, 5);
    }
  }
  return { actions, state: { day, latest, seen, recent: [...(same ? state.recent : []), ...actions.filter(event => inHour(event, start))].slice(-45) } };
}

export function goldSummary({ day, latest }) {
  const { blocks, trades, mints, burns, transfers, minted, burned, high, low, top } = day;
  const open = day.first?.price ?? null, close = day.last?.price ?? null;
  return { blocks, trades, mints, burns, transfers, minted, burned, high, low, top, open, close,
    price: latest?.price ?? null, change: open ? close / open - 1 : null, count: trades + mints + burns + transfers };
}
