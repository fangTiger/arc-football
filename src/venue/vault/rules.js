export const VAULT_PERIOD_MS = 60 * 60_000;

export const initialState = { rows: new Map(), supply: new Map(), lastAt: null };
const key = ({ tx, logIndex }) => tx + ':' + logIndex;
const refFor = ({ hash, idx, ref }) => ref ?? { tx: hash, logIndex: idx };
const byChain = (a, b) => a.block - b.block || a.ref.logIndex - b.ref.logIndex;
const pairReason = { credit: 'gateway-in', withdraw: 'gateway-out' };
const motion = { deposit: 'capsule-in', withdraw: 'tube-then-van', batch: 'batch-van', credit: 'van-then-capsule' };

export function reduceVault(state, { events, now, supplyHistory = [] }) {
  if (!events.length && !supplyHistory.length) return { state, actions: [] };
  const rows = new Map(state.rows), supply = new Map(state.supply);
  const actions = [];
  let lastAt = state.lastAt;
  for (const event of [...supplyHistory, ...events]) {
    const ref = refFor(event);
    const id = key(ref);
    if (event.kind === 'mint' || event.kind === 'burn') {
      const p = event.payload;
      if (p.symbol === 'USDC' && ['gateway-in', 'gateway-out', 'pending'].includes(p.reason)) supply.set(id, { ref, kind: event.kind, block: event.block, ...p });
    } else if (event.kind === 'supply.reason') {
      const leg = supply.get(id);
      if (!leg) continue;
      if (['gateway-in', 'gateway-out'].includes(event.reason)) supply.set(id, { ...leg, reason: event.reason });
      else supply.delete(id);
    } else if (event.kind === 'vault' && !rows.has(id)) {
      const p = event.payload;
      const at = event.blockTime ?? event.seenAt ?? now;
      const action = { ...p, ref, block: event.block, gateway: event.address, at, reason: motion[p.type], vehicle: 'van' };
      rows.set(id, action);
      actions.push(action);
      lastAt = Math.max(lastAt ?? at, at);
    }
  }
  return { state: { rows, supply, lastAt }, actions };
}

export function vaultRows(state) {
  return [...state.rows.values()].sort(byChain);
}

export function pairVault(state, rows) {
  const used = new Set();
  const grouped = new Map();
  for (const leg of state.supply.values()) {
    if (!grouped.has(leg.ref.tx)) grouped.set(leg.ref.tx, []);
    grouped.get(leg.ref.tx).push(leg);
  }
  const pairs = rows.filter(row => row.usdc && pairReason[row.type]).map(row => {
    const supplyRef = row.supplyRef ?? null;
    if (supplyRef) used.add(key(supplyRef));
    return { row, supplyRef };
  });
  for (const pair of pairs) {
    if (pair.supplyRef) continue;
    const { row } = pair;
    const candidates = grouped.get(row.ref.tx)?.filter(leg => leg.reason === pairReason[row.type] &&
      leg.amountRaw === row.value && !used.has(key(leg.ref)) &&
      (row.type === 'credit' ? leg.kind === 'mint' && leg.to === row.recipient :
        leg.kind === 'burn' && leg.from === row.gateway)) ?? [];
    candidates.sort((a, b) => Math.abs(a.ref.logIndex - row.ref.logIndex) - Math.abs(b.ref.logIndex - row.ref.logIndex));
    if (candidates.length) {
      pair.supplyRef = candidates[0].ref;
      used.add(key(pair.supplyRef));
    }
  }
  return pairs;
}

const add = (map, key, raw) => map.set(key, (map.get(key) ?? 0n) + raw);
export const rankFlows = map => [...map].sort(([a, av], [b, bv]) => av === bv ? a - b : av > bv ? -1 : 1);

export function summarizeVault(state, { start, end }) {
  const rows = vaultRows(state).filter(row => row.at >= start && row.at < end);
  const sources = new Map(), destinations = new Map(), batchTokens = new Map();
  let depositRaw = 0n, withdrawRaw = 0n, batches = 0, nonUsdc = 0;
  let maxDeposit = null, maxWithdraw = null;
  for (const row of rows) {
    const { type, value } = row;
    if (type === 'batch') {
      batches++;
      batchTokens.set(row.token, (batchTokens.get(row.token) ?? 0) + 1);
    } else if (!row.usdc) nonUsdc++;
    else if (type === 'deposit') {
      depositRaw += value;
      add(sources, 26, value);
      if (!maxDeposit || value > maxDeposit.value) maxDeposit = row;
    } else if (type === 'withdraw') {
      withdrawRaw += value;
      add(destinations, row.destinationDomain, value);
      if (!maxWithdraw || value > maxWithdraw.value) maxWithdraw = row;
    } else if (type === 'credit') add(sources, row.sourceDomain, value);
  }
  return {
    depositRaw, withdrawRaw, netRaw: depositRaw - withdrawRaw, hottest: rankFlows(destinations)[0]?.[0] ?? null,
    batches, batchTokens, nonUsdc, sources, destinations, maxDeposit, maxWithdraw, rows, pairs: pairVault(state, rows),
  };
}
