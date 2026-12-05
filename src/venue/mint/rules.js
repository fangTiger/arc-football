import { ROLES } from '../../city/registry.js';
import { isTxHash } from '../rules.js';
import { reasonKey } from './reasons.js';
import { MINT_SHIFT_MS, MINT_SYMBOLS } from './config.js';

const SCALE = 1_000_000;
const CURVE_SIZE = 2_000;
const REASON_RANK = new Map([['other', 1], ['cctp-in', 2], ['cctp-out', 2], ['gateway-in', 2], ['gateway-out', 2]]);
const RECENT_ACTIONS = 50;
const SUPPLY_KIND = /^(?:(usdc|eurc)\.)?(mint|burn)$/;
const perSymbol = make => Object.fromEntries(MINT_SYMBOLS.map(symbol => [symbol, make()]));
const units = raw => Number(raw) / SCALE;
const chainOrder = (a, b) => a.block - b.block || a.idx - b.idx;
const timelineOrder = (a, b) => a.at - b.at || a.block - b.block || a.ref.logIndex - b.ref.logIndex;

export function emptyMintTotals() {
  return perSymbol(() => ({
    mintCount: 0, burnCount: 0, mintedRaw: 0n, burnedRaw: 0n, netRaw: 0n, minted: 0, burned: 0, net: 0,
  }));
}

function emptyShift(start) {
  return { start, totals: emptyMintTotals(), actions: [] };
}

function count(totals, action) {
  const { symbol, amountRaw, type } = action;
  const row = { ...totals[symbol] };
  // 链上金额以百万分之一代币累加，BigInt 避免舍入误差和大额溢出。
  if (type === 'press') {
    row.mintCount++;
    row.mintedRaw += amountRaw;
  } else {
    row.burnCount++;
    row.burnedRaw += amountRaw;
  }
  row.netRaw = row.mintedRaw - row.burnedRaw;
  row.minted = units(row.mintedRaw);
  row.burned = units(row.burnedRaw);
  row.net = units(row.netRaw);
  totals[symbol] = row;
}

function candidates(events) {
  const byRef = new Map();
  for (const event of events) {
    const match = SUPPLY_KIND.exec(event.kind);
    const { hash, idx, payload } = event;
    if (!match || !isTxHash(hash) || !Number.isSafeInteger(idx) || idx < 0) continue;
    const [, token, kind] = match;
    const symbol = payload?.symbol ?? token?.toUpperCase();
    if (!MINT_SYMBOLS.includes(symbol) || (token && symbol !== token.toUpperCase())) continue;
    const amountRaw = typeof payload?.amountRaw === 'bigint' ? payload.amountRaw
      : Number.isFinite(payload?.amount) && Number.isSafeInteger(Math.round(payload.amount * SCALE))
        ? BigInt(Math.round(payload.amount * SCALE)) : 0n;
    if (amountRaw <= 0n || !Number.isFinite(units(amountRaw))) continue;
    const tx = hash.toLowerCase();
    const key = `${tx}:${idx}`;
    if (!byRef.has(key) || !token) byRef.set(key, {
      ...event, key, kind, symbol, amountRaw, ref: { tx, logIndex: idx }, payload: payload ?? {},
    });
  }
  return [...byRef.values()].sort(chainOrder);
}

function makeAction(event, now, minters, roles) {
  const { kind, symbol, amountRaw, ref, block, payload, backfilled } = event;
  const amount = units(amountRaw);
  const magnitude = Math.log10(amount);
  const base = {
    amount, amountRaw, symbol, ref, block, at: Number.isFinite(event.blockTime) ? event.blockTime : event.seenAt ?? now,
    animate: backfilled !== true, backfilled: backfilled === true,
    crossChecked: payload.crossChecked === true, supplyReason: payload.reason ?? 'pending',
    supplyEvidence: payload.evidence ?? [],
  };
  if (kind === 'burn') {
    // 金额不足 1 时 log10 为负，火焰至少保留 0.3 米，保证每次销毁都看得见。
    const raw = 1.15 * magnitude;
    const flame = Math.max(0.3, raw);
    const shown = `1.15 × log10 ${amount} = ${Number(raw.toFixed(2))} 米`;
    return { ...base, type: 'furnace', flame, from: payload.from, reason: raw < 0.3 ? `max(0.3, ${shown})` : shown };
  }

  const minter = typeof payload.minter === 'string' ? payload.minter.toLowerCase() : undefined;
  const official = minter && roles[minter]?.name;
  if (minter && !official && !Object.hasOwn(minters, minter)) minters[minter] = Object.keys(minters).length + 1;
  const minterNumber = minter && !official ? minters[minter] : undefined;
  const minterLabel = official || (minterNumber == null ? undefined : `未知铸造方 #${minterNumber}`);
  // 金额不足 1 时 ⌈log10⌉ ≤ 0，至少飞出 1 枚硬币。
  const uncapped = Math.ceil(magnitude) * 2;
  const coins = Math.max(1, Math.min(20, uncapped));
  const formula = `⌈log10 ${amount}⌉ × 2`;
  const reason = uncapped > 20 ? `min(20, ${formula}) = ${coins}` : uncapped < 1 ? `max(1, ${formula}) = ${coins}` : `${formula} = ${coins}`;
  return { ...base, type: 'press', coins, to: payload.to, minter, minterNumber, minterLabel, reason };
}

function appendCurve(state, actions) {
  const points = [...state.curve, ...actions.map(({ at, block, ref, symbol, amountRaw, type }) => ({
    at, block, ref, symbol, deltaRaw: type === 'press' ? amountRaw : -amountRaw,
  }))].sort(timelineOrder);
  const totals = { ...state.curveBase };
  const discard = Math.max(0, points.length - CURVE_SIZE);
  for (const { symbol, deltaRaw } of points.slice(0, discard)) totals[symbol] += deltaRaw;
  const curveBase = { ...totals };
  const curve = points.slice(discard).map(point => {
    totals[point.symbol] += point.deltaRaw;
    return { ...point, USDC: units(totals.USDC), EURC: units(totals.EURC) };
  });
  return { curve, curveBase };
}

/** 显式输入当前时钟，空批次也可推进班次。 */
export function createMintRules({ net, roles = ROLES[net?.key ?? 'mainnet'] ?? {}, dedupeSize = 5_000 } = {}) {
  if (!Number.isSafeInteger(dedupeSize) || dedupeSize < 1) throw new RangeError('去重窗口必须为正整数');
  const initialState = {
    totals: emptyMintTotals(), shift: emptyShift(null), minters: {}, seenRefs: [], recentActions: [],
    reasonUpdates: new Map(), curve: [], curveBase: perSymbol(() => 0n),
  };

  function reduce(state = initialState, { events, now }) {
    const start = Math.floor(now / MINT_SHIFT_MS) * MINT_SHIFT_MS;
    const shiftStart = Math.max(state.shift.start ?? start, start);
    let shift = state.shift.start === shiftStart ? state.shift : emptyShift(shiftStart);
    const seen = new Set(state.seenRefs);
    const minters = { ...state.minters };
    const actions = [], updates = new Map();
    let known;
    function updateReason(key, reason, evidence = []) {
      const rank = REASON_RANK.get(reason);
      if (!rank) return;
      known ??= new Map([...state.shift.actions, ...state.recentActions].map(action => [reasonKey(action), action.supplyReason]));
      const previous = updates.get(key)?.reason ?? state.reasonUpdates.get(key)?.reason ?? known.get(key);
      if (rank > (REASON_RANK.get(previous) ?? 0)) updates.set(key, { reason, evidence });
    }
    for (const event of candidates(events)) {
      if (seen.has(event.key)) {
        updateReason(event.key, event.payload.reason, event.payload.evidence);
      } else {
        seen.add(event.key);
        actions.push(makeAction(event, now, minters, roles));
      }
    }
    for (const event of events) {
      if (event.kind === 'supply.reason' && seen.has(reasonKey(event))) {
        updateReason(reasonKey(event), event.reason, event.evidence);
      }
    }
    const applyReason = action => {
      const update = updates.get(reasonKey(action));
      return update ? { ...action, supplyReason: update.reason, supplyEvidence: update.evidence } : action;
    };
    if (updates.size) {
      shift = { ...shift, actions: shift.actions.map(applyReason) };
      state = { ...state, recentActions: state.recentActions.map(applyReason),
        reasonUpdates: new Map([...state.reasonUpdates, ...updates].slice(-dedupeSize)) };
    }
    if (!actions.length) return { state: shift === state.shift ? state : { ...state, shift }, actions };
    const updatedActions = updates.size ? actions.map(applyReason) : actions;

    const totals = { ...state.totals };
    const shiftTotals = { ...shift.totals };
    const shiftActions = [];
    for (const action of updatedActions) {
      count(totals, action);
      if (action.at < shiftStart || action.at >= shiftStart + MINT_SHIFT_MS) continue;
      count(shiftTotals, action);
      shiftActions.push(action);
    }
    return {
      actions: updatedActions,
      state: {
        reasonUpdates: state.reasonUpdates, totals, shift: { start: shiftStart, totals: shiftTotals, actions: [...shift.actions, ...shiftActions] },
        minters, seenRefs: [...seen].slice(-dedupeSize),
        recentActions: [...state.recentActions, ...updatedActions].sort(timelineOrder).slice(-RECENT_ACTIONS),
        ...appendCurve(state, actions),
      },
    };
  }
  return { initialState, reduce };
}
