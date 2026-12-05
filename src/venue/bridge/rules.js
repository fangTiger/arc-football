import { CCTP_DOMAINS } from '../../city/registry.js';
import { isTxHash } from '../rules.js';
import { BRIDGE_LANE_INTERVAL_MS, BRIDGE_PERIOD_MS } from './config.js';

import { SAME_CHAIN } from './traffic.js';

const OTHER = 'other';
const units = raw => Number(raw) / 1e6;
const order = (a, b) => a.at - b.at || a.block - b.block || a.ref.logIndex - b.ref.logIndex;
const byTrips = (a, b) => b.trips - a.trips || (a.domain ?? Infinity) - (b.domain ?? Infinity);

function toVehicle({ hash, idx, block, blockTime, seenAt, backfilled, animate, payload }, now) {
  const { amountRaw, domain, protocol, finality, direction } = payload ?? {};
  if (!isTxHash(hash) || !Number.isSafeInteger(idx) || idx < 0 || typeof amountRaw !== 'bigint' || amountRaw <= 0n ||
      (direction !== 'in' && direction !== 'out') || (protocol !== 'cctp' && protocol !== 'gateway')) return null;
  const amount = units(amountRaw);
  const vehicle = protocol === 'gateway' ? 'van' : finality != null && finality <= 1000 ? 'sports' : 'truck';
  const peer = Number.isInteger(domain) && domain >= 0 ? domain : null;
  return {
    ...payload, type: 'vehicle', ref: { tx: hash.toLowerCase(), logIndex: idx }, block,
    at: Number.isFinite(blockTime) ? blockTime : seenAt ?? now, direction, protocol, vehicle, domain: peer, amount,
    chain: peer == null ? '未知' : CCTP_DOMAINS[peer] ?? '域 ' + peer,
    boxes: Math.max(1, Math.min(8, Math.ceil(Math.log10(amount)))),
    animate: animate !== false && !backfilled, backfilled: !!backfilled, reason: { protocol, direction, finality: finality ?? null },
  };
}

const laneFor = ({ domain }, lanes) => domain === SAME_CHAIN || lanes.includes(domain) ? domain : OTHER;
const byRoute = (a, b) => Number(a.domain === SAME_CHAIN) - Number(b.domain === SAME_CHAIN) || byTrips(a, b);

function addRoute(row, { domain, chain, direction, amountRaw }) {
  const inRaw = (row?.inRaw ?? 0n) + (direction === 'in' ? amountRaw : 0n);
  const outRaw = (row?.outRaw ?? 0n) + (direction === 'out' ? amountRaw : 0n);
  return { domain, chain, inRaw, outRaw, in: units(inRaw), out: units(outRaw), trips: (row?.trips ?? 0) + 1 };
}

export function bridgeRoutes(actions) {
  const rows = new Map();
  for (const action of actions) rows.set(action.domain, addRoute(rows.get(action.domain), action));
  return [...rows.values()].sort(byRoute);
}

export function bridgeTotals(actions, lanes) {
  let inRaw = 0n, outRaw = 0n, fast = 0;
  const laneTrips = new Map();
  for (const action of actions) {
    if (action.direction === 'in') inRaw += action.amountRaw;
    else outRaw += action.amountRaw;
    if (action.vehicle === 'sports') fast++;
    const lane = laneFor(action, lanes);
    const row = laneTrips.get(lane) ?? {
      lane, domain: lane === OTHER ? null : action.domain,
      chain: lane === OTHER ? '其他链' : action.chain, trips: 0,
    };
    row.trips++;
    laneTrips.set(lane, row);
  }
  const trips = actions.length;
  const netRaw = inRaw - outRaw;
  return { inRaw, outRaw, netRaw, in: units(inRaw), out: units(outRaw), net: units(netRaw), trips,
    fastShare: trips ? fast / trips : 0, busiestLane: [...laneTrips.values()].filter(row => row.domain !== SAME_CHAIN).sort(byTrips)[0] ?? null };
}

/** 车道依据滚动一小时，记分依据整点时段，本页航线明细跨时段保留。 */
export function createBridgeRules() {
  const initialState = {
    period: { start: null, actions: [] }, totals: bridgeTotals([], []),
    laneEpoch: null, lanes: [], recent: [], recentActions: [],
    seen: new Set(), routes: [], byChain: new Map(),
  };

  function reduce(state = initialState, { events, now }) {
    const start = Math.max(state.period.start ?? -Infinity, Math.floor(now / BRIDGE_PERIOD_MS) * BRIDGE_PERIOD_MS);
    const epoch = Math.floor(now / BRIDGE_LANE_INTERVAL_MS);
    const seen = new Set(state.seen);
    const next = [];
    for (const event of events) {
      if (event.kind !== 'bridge') continue;
      const action = toVehicle(event, now);
      if (!action) continue;
      const key = action.ref.tx + ':' + action.ref.logIndex;
      if (seen.has(key)) continue;
      seen.add(key);
      next.push(action);
    }

    const recent = [...state.recent, ...next].filter(action => action.at > now - BRIDGE_PERIOD_MS && action.at <= now);
    const reorder = state.laneEpoch == null ? recent.length > 0 : epoch > state.laneEpoch;
    const lanes = reorder ? bridgeRoutes(recent).filter(({ domain }) => domain !== SAME_CHAIN && Object.hasOwn(CCTP_DOMAINS, domain))
      .slice(0, 5).map(({ domain }) => domain) : state.lanes;
    const actions = next.sort(order).map(action => ({ ...action, lane: laneFor(action, lanes) }));
    const elapsed = state.period.start === start ? state.period.actions : [];
    const periodActions = [...elapsed, ...actions.filter(action => action.at >= start && action.at < start + BRIDGE_PERIOD_MS)];
    const period = { start, end: start + BRIDGE_PERIOD_MS, actions: periodActions, lanes };
    const byChain = new Map(state.byChain);
    const rows = new Map(state.routes.map(row => [row.domain, row]));
    for (const action of actions) {
      byChain.set(action.domain, [...byChain.get(action.domain) ?? [], action]);
      rows.set(action.domain, addRoute(rows.get(action.domain), action));
    }

    return { actions, state: {
      period, totals: bridgeTotals(periodActions, lanes), laneEpoch: reorder ? epoch : state.laneEpoch,
      lanes, recent, recentActions: [...state.recentActions, ...actions].sort(order).slice(-50),
      seen, routes: [...rows.values()].sort(byRoute), byChain,
      laneTrips: recent.reduce((counts, action) => {
        const lane = laneFor(action, lanes);
        counts[lane] = (counts[lane] ?? 0) + 1;
        return counts;
      }, {}),
    } };
  }

  return { initialState, reduce };
}
