import { coverBlock, eventKey, eventOrder } from '../hourly.js';
import { logFields } from '../log-fields.js';
import { INTENT_FILTER, POST_CONTRACTS, POST_TOPICS } from './filters.js';

export const MAILBAGS = ['EUR', 'USD', 'GBP', 'SGD', 'other'];
export const SHIFT_MS = 30 * 60_000;

const categoryRules = [
  [/^Card-(Debit|Credit)-POS$/, 'pos'], [/^Card-.+-ePOS$/, 'epos'],
  [/^Card-Debit-ATM$/, 'atm'], [/^BT-/, 'bank'], [/^OCT-/, 'push'], [/^OnRamp-/, 'ramp'],
];
const settlementSymbols = {
  '8cd7e5a2240a1a7efaa9b164caa1dc80e9ed23a3': 'AEUR',
  f5b08979251f398180385b54381ee3d6fa1bbe09: 'AUSD',
  a073783b43dfbfa2a78e0ae015a82968d816f41a: 'AGBP',
  b933aa3454b119610d4c9fb7ebf2ef781e87ee36: 'WUSD',
  '7ce5e3fb080545c8912cf93297d93441911e9e4d': 'ABTC',
  '26d1ffbbb8b310b090ee0536748b4adfc88ae644': 'AWORP',
};

function ascii(hex) {
  let text = '';
  for (let offset = 0; offset < hex.length; offset += 2) {
    const byte = parseInt(hex.slice(offset, offset + 2), 16);
    if (byte === 0 && /^0+$/.test(hex.slice(offset))) break;
    if (byte < 32 || byte > 126) return '';
    text += String.fromCharCode(byte);
  }
  return text;
}

export function parsePost(log, now = Date.now()) {
  const base = logFields(log, now);
  if (!base || log.topics?.length !== 1 || typeof log.data !== 'string') return null;
  const address = log.address?.toLowerCase(), topic = log.topics[0]?.toLowerCase();
  if (address === POST_CONTRACTS.accounts && topic === POST_TOPICS.account && /^0x[\da-f]{128}$/i.test(log.data)) {
    return { ...base, kind: 'account', wallet: '0x' + log.data.slice(-40).toLowerCase(), reason: 'postAccountReason' };
  }
  if (address !== POST_CONTRACTS.funds || !/^0x[\da-f]{640}$/i.test(log.data)) return null;
  const kind = topic === POST_TOPICS.out ? 'out' : topic === POST_TOPICS.in ? 'in' : null;
  if (!kind) return null;
  // ABI 固定十个字，第七个字是钱包地址，业务 ID 不进入应用数据。
  const [, , rawType, rawCurrency, , rawAmount, rawWallet, rawSettlement, settlementAmount, createdAt] = log.data.slice(2).match(/.{64}/g);
  const at = Number(BigInt('0x' + createdAt));
  if (at <= 0 || at > 8.64e15) return null;
  const transactionType = ascii(rawType);
  const code = ascii(rawCurrency.slice(0, 6));
  const currency = /^[A-Z]{3}$/.test(code) && /^0+$/.test(rawCurrency.slice(6)) ? code : '?';
  return {
    ...base, kind, at, transactionType, currency, amount: BigInt('0x' + rawAmount),
    wallet: '0x' + rawWallet.slice(-40).toLowerCase(),
    category: categoryRules.find(([pattern]) => pattern.test(transactionType))?.[1] ?? 'other',
    bag: MAILBAGS.includes(currency) ? currency : 'other',
    settlement: settlementSymbols[rawSettlement.slice(-40).toLowerCase()] ?? null,
    settlementAmount: BigInt('0x' + settlementAmount),
    reason: kind === 'out' ? 'postOutReason' : 'postInReason',
  };
}

export function parseIntent(log) {
  if (!log || log.removed || log.address?.toLowerCase() !== INTENT_FILTER.address ||
    log.topics?.[0]?.toLowerCase() !== POST_TOPICS.intent) return null;
  const value = log.topics[2]?.toLowerCase();
  return INTENT_FILTER.topics[2].includes(value) ? Number(value) : null;
}

export function tallyIntents(types) {
  const counts = {};
  for (const type of types) counts[type] = (counts[type] ?? 0) + 1;
  return counts;
}

const emptyShift = start => ({ start, blocks: null, out: 0, in: 0, accounts: 0, currencies: {}, types: {}, minutes: {}, bags: {} });
export const postInitial = { shift: emptyShift(null), seen: new Set(), recent: [] };

export function reducePost(state = postInitial, { events, now }) {
  const start = Math.floor(now / SHIFT_MS) * SHIFT_MS;
  const same = start === state.shift.start;
  if (same && !events.length) return { state, actions: [] };
  const shift = same ? { ...state.shift, currencies: { ...state.shift.currencies },
    types: { ...state.shift.types }, minutes: { ...state.shift.minutes }, bags: { ...state.shift.bags } } : emptyShift(start);
  const seen = new Set(same ? state.seen : []);
  const actions = [];
  for (const event of [...events].sort(eventOrder)) {
    const key = eventKey(event);
    if (event.at < start || event.at >= start + SHIFT_MS || seen.has(key)) continue;
    seen.add(key);
    actions.push({ ...event, type: event.kind });
    shift.blocks = coverBlock(shift.blocks, event.block);
    if (event.kind === 'account') {
      shift.accounts++;
      continue;
    }
    shift[event.kind]++;
    if (event.kind === 'out') shift.bags[event.bag] = (shift.bags[event.bag] ?? 0) + 1;
    const totals = { ...(shift.currencies[event.currency] ?? { count: 0, out: 0n, in: 0n }) };
    totals.count++;
    totals[event.kind] += event.amount;
    shift.currencies[event.currency] = totals;
    shift.types[event.category] = (shift.types[event.category] ?? 0) + 1;
    const minute = Math.floor(event.at / 60_000) * 60_000;
    shift.minutes[minute] = (shift.minutes[minute] ?? 0) + 1;
  }
  const recent = [...(same ? state.recent : []), ...actions].sort(eventOrder).slice(-45);
  return { state: { shift, seen, recent }, actions };
}

export function postSummary({ shift }) {
  const { minutes, ...score } = shift;
  const currencies = Object.entries(score.currencies).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]));
  const types = Object.entries(score.types).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const peak = Object.entries(minutes).sort((a, b) => b[1] - a[1] || Number(a[0]) - Number(b[0]))[0];
  return { ...score, topCurrency: currencies[0]?.[0], topType: types[0]?.[0], peak,
    count: score.out + score.in + score.accounts };
}
