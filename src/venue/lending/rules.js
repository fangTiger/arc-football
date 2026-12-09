import { coverBlock, eventKey, eventOrder, HOUR_MS, hourStart, inHour } from '../hourly.js';
import { TOKENS } from '../venue-tokens.js';
import { knownMarket } from './filters.js';

export const MAX_MARKETS = 6;
const empty = start => ({
  start, markets: new Map(), recent: [], seen: new Set(), totals: new Map(), peak: null, count: 0, blocks: null,
});
export const lendingInitial = empty(null);
const groups = {
  lendingSupply: ['supply', 1n], lendingBorrow: ['borrow', 1n], lendingRepay: ['repay', 1n],
  lendingSupplyCollateral: ['collateral', 1n], lendingWithdrawCollateral: ['collateral', -1n],
  lendingLiquidate: ['collateral', -1n],
};

export const utilization = status => !status ? null : status.totalSupplyAssets
  ? Number(status.totalBorrowAssets) / Number(status.totalSupplyAssets) : 0;
export const annualBorrowRate = rate => rate == null ? null : Number(rate) / 1e18 * 31_536_000;
export const marketToken = (event, params = knownMarket(event.market)) =>
  event.collateral ? params?.collateralToken : params?.loanToken;

export function collateralPrice(raw, loanDecimals, collateralDecimals) {
  if (typeof raw !== 'bigint' || raw <= 0n || raw >= 2n ** 256n ||
      ![loanDecimals, collateralDecimals].every(value => Number.isInteger(value) && value >= 0 && value <= 255)) return null;
  const scale = 36 + loanDecimals - collateralDecimals;
  if (scale <= 0) return Number(raw * 10n ** BigInt(-scale));
  const unit = 10n ** BigInt(scale);
  // 先按整数拆出整部和小数部，再一次性转换，避免除法截掉小额报价。
  return Number((raw / unit) + '.' + (raw % unit).toString().padStart(scale, '0'));
}

function peakOf(markets) {
  const ratios = [...markets.values()].map(row => utilization(row.status)).filter(ratio => ratio != null);
  return ratios.length ? Math.max(...ratios) : null;
}

export function reduceLending(previous = lendingInitial, { now, events }) {
  const start = hourStart(now);
  const current = previous.start === start ? previous : {
    ...empty(start), markets: previous.markets, recent: previous.recent, peak: peakOf(previous.markets),
  };
  if (!events.length) return { state: current, actions: [] };
  const state = { ...current, markets: new Map(current.markets), seen: new Set(current.seen), totals: new Map(current.totals) };
  const accepted = [];
  const ordered = events.filter(event => event.kind !== 'lendingMarketState').sort(eventOrder);
  // 初次回填时优先保留最近出现的六个市场。
  for (const { market } of ordered.toReversed()) {
    if (state.markets.size >= MAX_MARKETS) break;
    if (!state.markets.has(market)) state.markets.set(market, { id: market });
  }
  for (const event of events.filter(event => event.kind === 'lendingMarketState')) {
    const row = state.markets.get(event.market);
    if (!row) continue;
    const params = event.params ?? row.params;
    const price = collateralPrice(event.priceRaw, TOKENS[params?.loanToken]?.decimals, TOKENS[params?.collateralToken]?.decimals);
    state.markets.set(event.market, {
      ...row, params, status: event.status ?? row.status, failed: event.failed ?? row.failed,
      ...(event.resetPriceBase && { priceBase: undefined }),
      ...(price != null && { price, priceBase: row.priceBase ?? price, priceAt: now }),
    });
  }
  const priorRecent = new Set(current.recent.map(eventKey));
  for (const event of ordered) {
    const key = eventKey(event);
    if (event.at >= start + HOUR_MS || state.seen.has(key) || priorRecent.has(key)) continue;
    accepted.push(event);
    if (inHour(event, start)) state.seen.add(key);
    if (event.kind === 'lendingAccrueInterest') {
      const row = state.markets.get(event.market);
      if (row && (!row.accrual || eventOrder(row.accrual, event) < 0)) state.markets.set(event.market, { ...row, accrual: event });
    }
    if (!inHour(event, start)) continue;
    state.count++;
    state.blocks = coverBlock(state.blocks, event.block);
    const totals = { ...state.totals.get(event.market) };
    if (event.kind !== 'lendingAccrueInterest') totals.activity = (totals.activity ?? 0) + 1;
    const group = groups[event.kind];
    if (group) {
      const [key, sign] = group;
      totals[key] = (totals[key] ?? 0n) + event.raw * sign;
    }
    state.totals.set(event.market, totals);
  }
  state.recent = [...current.recent, ...accepted].sort(eventOrder).slice(-40);
  const peak = peakOf(state.markets);
  if (peak != null) state.peak = Math.max(state.peak ?? 0, peak);
  return { state, activity: accepted, actions: accepted.filter(event => inHour(event, start)).map(event => ({
    ...event, reason: '借贷市场事件对应柜台动作',
  })) };
}

export function lendingSummary(state = lendingInitial) {
  const score = { count: state.count, blocks: state.blocks, peak: state.peak,
    supply: new Map(), borrow: new Map(), repay: new Map(), collateral: new Map(), top: undefined };
  let busiest = 0;
  for (const [id, totals] of state.totals) {
    const params = state.markets.get(id)?.params ?? knownMarket(id);
    for (const key of ['supply', 'borrow', 'repay', 'collateral']) {
      if (totals[key] == null) continue;
      const token = (key === 'collateral' ? params?.collateralToken : params?.loanToken) ?? id;
      score[key].set(token, (score[key].get(token) ?? 0n) + totals[key]);
    }
    if (totals.activity > busiest) { busiest = totals.activity; score.top = id; }
  }
  return score;
}

export const marketSupply = ({ status, params }) =>
  Number(status?.totalSupplyAssets ?? 0n) / 10 ** (TOKENS[params?.loanToken]?.decimals ?? 0);

export function tankHeight(amount, largest) {
  const ratio = amount > 0 ? Math.max(.18, Math.min(1, 1 - (Math.log10(largest) - Math.log10(amount)) / 4)) : .18;
  return 1.12 + 2.45 * ratio;
}

export function rankedMarkets(state = lendingInitial) {
  return [...state.markets.values()].sort((a, b) => marketSupply(b) - marketSupply(a));
}
