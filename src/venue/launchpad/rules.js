import { eventKey, eventOrder, HOUR_MS } from '../hourly.js';

export const localMidnight = now => new Date(now).setHours(0, 0, 0, 0);
export const launchpadInitial = { launches: new Map(), transfers: new Map(), recent: [], lastLaunch: undefined };

export function reduceLaunchpad(state = launchpadInitial, { events, now }) {
  const midnight = localMidnight(now), lastHour = now - HOUR_MS;
  const earliest = Math.min(midnight, lastHour);
  const launches = new Map([...state.launches].filter(([, row]) => row.at >= earliest));
  const transfers = new Map([...state.transfers].filter(([, row]) => row.at >= lastHour));
  const actions = [];
  let { lastLaunch } = state;
  for (const event of [...events].sort(eventOrder)) {
    if (event.kind === 'launch') {
      lastLaunch = Math.max(lastLaunch ?? event.at, event.at);
      const previous = launches.get(event.address);
      if (event.at < earliest || previous && eventOrder(previous, event) <= 0) continue;
      const action = { ...event, reason: 'launchpadEvidence' };
      launches.set(event.address, action);
      if (!previous) actions.push(action);
    } else if (event.kind === 'handoff' && event.at >= lastHour) {
      transfers.set(eventKey(event), event);
    }
  }
  const recent = [...launches.values()].sort(eventOrder);
  return { state: { launches, transfers, recent, lastLaunch }, actions, activity: actions };
}

export function launchpadSummary(state, now, transferSince = now - HOUR_MS) {
  const midnight = localMidnight(now), lastHour = now - HOUR_MS;
  const today = state.recent.filter(row => row.at >= midnight && row.at <= now);
  const counts = new Map();
  for (const row of state.transfers.values()) {
    const launch = state.launches.get(row.address);
    // 铸造交易里的初始分配不算上线后的转手。
    if (!launch || row.ref.tx === launch.ref.tx || eventOrder(row, launch) <= 0 || row.at < Math.max(lastHour, transferSince) || row.at > now) continue;
    counts.set(row.address, (counts.get(row.address) ?? 0) + 1);
  }
  const ranked = today.map(row => ({ ...row, handoffs: counts.get(row.address) ?? 0 }))
    .sort((a, b) => b.handoffs - a.handoffs || eventOrder(b, a));
  const active = ranked.filter(row => row.handoffs > 0).length;
  return {
    today: today.length, hour: state.recent.filter(row => row.at >= lastHour && row.at <= now).length,
    active, rate: today.length ? active / today.length : 0, top: active ? ranked[0] : undefined,
    lastLaunch: state.lastLaunch, ranked, counts,
  };
}
