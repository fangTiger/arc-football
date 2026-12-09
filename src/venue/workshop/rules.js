import { coverBlock, eventKey, eventOrder, HOUR_MS } from '../hourly.js';

export const RACK_CAPACITY = 8;
export const localMidnight = now => new Date(now).setHours(0, 0, 0, 0);
export const workshopInitial = { records: new Map(), recent: [], rack: [], lastLaunch: undefined, lastEvent: undefined };
const launch = row => row.kind === 'workshopLaunch';
const keyFor = row => launch(row) ? row.ref.tx : eventKey(row);

export function reduceWorkshop(state = workshopInitial, { events, now }) {
  const midnight = localMidnight(now);
  const earliest = Math.min(midnight, now - HOUR_MS);
  const records = new Map([...state.records].filter(([, row]) => row.at >= earliest));
  const added = new Map();
  let { lastLaunch, lastEvent } = state;
  const activity = [];
  for (const event of [...events].sort(eventOrder)) {
    lastEvent = Math.max(lastEvent ?? event.at, event.at);
    if (launch(event)) lastLaunch = Math.max(lastLaunch ?? event.at, event.at);
    activity.push(event);
    if (event.at < earliest) continue;
    const key = keyFor(event);
    const previous = records.get(key);
    if (previous) {
      if (launch(event) && !previous.contracts.some(item => item.address === event.address)) {
        const row = { ...previous, contracts: [...previous.contracts, event] };
        records.set(key, row);
        if (added.has(key)) added.set(key, row);
      }
      continue;
    }
    const row = { ...event, contracts: [event], reason: event.kind };
    records.set(key, row);
    added.set(key, row);
  }
  const ordered = [...records.values()].sort(eventOrder);
  return {
    state: { records, recent: ordered.slice(-40), rack: ordered.filter(row => launch(row) && row.at >= midnight).slice(-RACK_CAPACITY),
      lastLaunch, lastEvent },
    actions: [...added.values()],
    activity,
  };
}

export function workshopSummary(state, now, period) {
  const summary = { launches: 0, contracts: 0, upgrades: 0, establishments: 0, handovers: 0, lastHour: 0,
    lastLaunch: state.lastLaunch, blocks: undefined };
  const start = period?.start ?? localMidnight(now);
  const end = period?.end ?? now + 1;
  const contracts = new Set();
  for (const row of state.records.values()) {
    if (launch(row) && row.at >= now - HOUR_MS && row.at <= now) summary.lastHour++;
    if (row.at < start || row.at >= end) continue;
    summary.blocks = coverBlock(summary.blocks, row.block);
    if (launch(row)) {
      summary.launches++;
      for (const contract of row.contracts) contracts.add(contract.address);
    } else if (row.kind === 'workshopUpgrade') summary.upgrades++;
    else if (row.kind === 'workshopEstablish') summary.establishments++;
    else summary.handovers++;
  }
  summary.contracts = contracts.size;
  return summary;
}
