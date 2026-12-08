import { coverBlock, eventKey, eventOrder, hourStart, inHour } from '../hourly.js';

const empty = start => ({ start, add: 0, remove: 0, blocks: null, pools: new Map(), seen: new Set(), unresolved: new Map(), details: new Map(), recent: [] });
export const dockInitial = empty(null);
export const dockNet = ({ add, remove }) => add - remove;
export const DOCK_STACK_LIMIT = 16;
export const dockLookupKey = event => event.version === 'v3' ? event.pool : eventKey(event);
export const rankDockPools = pools => [...pools].sort((a, b) =>
  (b.add + b.remove) - (a.add + a.remove) || a.pool.localeCompare(b.pool));

export function dockZones(pools, ordered) {
  const ranked = rankDockPools(pools);
  const primary = ordered ?? ranked.slice(0, 6);
  const other = ordered ? ranked : ranked.slice(6);
  const zones = Array.from({ length: 7 }, (_, index) => {
    const members = index === 6 ? other : primary[index] ? [primary[index]] : [];
    const entry = members[0];
    return {
      pool: index === 6 ? 'other' : entry?.pool ?? null, latest: entry?.latest, members,
      ...projectedCounts({ members }),
    };
  });
  return zones;
}

const count = (row, type, pending) => Math.max(0, row[type] - (pending?.get(row.pool)?.[type] ?? 0));

export function projectedCounts({ members }, pending) {
  const add = members.reduce((sum, row) => sum + count(row, 'add', pending), 0);
  const remove = members.reduce((sum, row) => sum + count(row, 'remove', pending), 0);
  return { add, remove, net: add - remove };
}

export function dockStack(zone, type, pending) {
  const boxes = [];
  for (const row of zone.members) {
    const size = Math.min(DOCK_STACK_LIMIT - boxes.length, count(row, type, pending));
    for (let i = 0; i < size; i++) boxes.push(row);
    if (boxes.length === DOCK_STACK_LIMIT) break;
  }
  return boxes;
}

export function dockDetails(state, event) {
  const pair = state.pools.get(event.pool)?.latest.pair ?? event.pair;
  return { ...event, pair, ...state.details.get(eventKey(event)) };
}

export const queueDock = (queue, actions) => [...queue, ...actions.filter(action => action.animate !== false)].slice(0, 24);
export const dockDuration = length => length > 8 ? 1.2 : 3;

export function reduceDock(previous = dockInitial, { events, now }) {
  const start = hourStart(now);
  const current = previous.start === start ? previous : empty(start);
  if (!events.length) return { state: current, actions: [] };
  const state = {
    ...current, pools: new Map(current.pools), seen: new Set(current.seen),
    unresolved: new Map(current.unresolved), details: new Map(current.details),
  };
  const actions = [];
  for (const event of events.filter(event => event.kind !== 'liquidityDetails').sort(eventOrder)) {
    if (!inHour(event, start)) continue;
    const key = eventKey(event);
    if (state.seen.has(key)) continue;
    state.seen.add(key);
    const pool = state.pools.get(event.pool) ?? { pool: event.pool, add: 0, remove: 0 };
    const reason = event.version === 'v4' ? (event.type === 'add' ? 'ModifyLiquidity 的流动性为正' : 'ModifyLiquidity 的流动性为负')
      : event.type === 'add' ? '池子 Mint 的流动性非零' : '池子 Burn 的流动性非零';
    const action = { ...event, reason, pair: event.pair ?? pool.latest?.pair };
    if (event.version === 'v4' || !event.pair) {
      const lookupKey = dockLookupKey(event);
      const queued = state.unresolved.get(lookupKey);
      if (!queued || eventOrder(event, queued) > 0) state.unresolved.set(lookupKey, event);
    }
    const latest = !pool.latest || eventOrder(action, pool.latest) > 0 ? action : pool.latest;
    state.pools.set(event.pool, { ...pool, latest, [event.type]: pool[event.type] + 1 });
    state[event.type]++;
    state.blocks = coverBlock(state.blocks, event.block);
    actions.push(action);
  }
  state.recent = [...state.recent, ...actions].sort(eventOrder).slice(-45);
  for (const { event, pair, amount0, amount1 } of events.filter(event => event.kind === 'liquidityDetails')) {
    if (!inHour(event, start) || !state.seen.has(eventKey(event))) continue;
    state.unresolved.delete(dockLookupKey(event));
    if (!pair) continue;
    if (amount0 != null) state.details.set(eventKey(event), { amount0, amount1 });
    const enrich = row => ({
      ...row, pair, ...state.details.get(eventKey(row)),
    });
    const pool = state.pools.get(event.pool);
    state.pools.set(event.pool, { ...pool, latest: enrich(pool.latest) });
    state.recent = state.recent.map(row => row.pool === event.pool ? enrich(row) : row);
  }
  return { state, actions };
}

export function dockSummary({ add, remove, blocks, pools }) {
  const ranked = rankDockPools(pools.values());
  return { add, remove, net: add - remove, blocks, count: add + remove, busiest: ranked[0]?.pool ?? null };
}
