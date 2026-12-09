import { coverBlock, eventKey, eventOrder, HOUR_MS, hourStart, inHour } from '../hourly.js';

export const DRAWER_LIMIT = 96;
const empty = start => ({
  start, seen: new Set(), registrations: [], boundary: [], drawers: [], recent: [], blocks: null,
  metadata: 0, feedback: 0, validation: 0,
});
export const agentInitial = empty(null);
const counters = { agentMetadata: 'metadata', agentFeedback: 'feedback', agentValidation: 'validation' };

// 按所有者滑动时间窗，标记满足门槛的窗口中的每个登记。
function batchKeys(registrations) {
  const owners = new Map(), marked = new Set();
  for (const event of registrations) {
    if (!owners.has(event.owner)) owners.set(event.owner, []);
    owners.get(event.owner).push(event);
    if (event.batch) marked.add(eventKey(event));
  }
  for (const records of owners.values()) {
    records.sort((a, b) => a.at - b.at);
    for (let left = 0, right = 0, until = -1; right < records.length; right++) {
      while (records[right].at - records[left].at > 60_000) left++;
      if (right - left < 4) continue;
      for (let i = Math.max(left, until + 1); i <= right; i++) marked.add(eventKey(records[i]));
      until = right;
    }
  }
  return marked;
}

export function reduceAgents(previous = agentInitial, { now, events }) {
  const start = hourStart(now);
  const current = previous.start === start ? previous : {
    ...empty(start), drawers: previous.drawers, recent: previous.recent,
    boundary: previous.registrations.filter(event => event.at >= start - 60_000),
  };
  if (!events.length) return { state: current, actions: [] };

  const state = { ...current, seen: new Set(current.seen) };
  const accepted = [], registrations = new Map();
  const keys = new Set([...current.drawers, ...current.recent].filter(event => !event.archiveOnly).map(eventKey));

  for (const event of [...current.boundary, ...current.drawers, ...current.registrations]) registrations.set(eventKey(event), event);
  for (const event of events.slice().sort(eventOrder)) {
    const key = eventKey(event);
    if (event.at >= start + HOUR_MS || keys.has(key) || state.seen.has(key)) continue;
    if (event.kind === 'agentRegistration') registrations.set(key, event);
    if (event.archiveOnly) continue;
    keys.add(key);
    accepted.push(event);
    state.seen.add(key);
    if (!inHour(event, start)) continue;
    state.blocks = coverBlock(state.blocks, event.block);
    const counter = counters[event.kind];
    if (counter) state[counter]++;
  }

  const marked = batchKeys(registrations.values());
  const decorate = event => event.kind === 'agentRegistration' ? { ...event, batch: marked.has(eventKey(event)) } : event;
  const ordered = [...registrations.values()].sort(eventOrder).map(decorate);
  state.registrations = ordered.filter(event => !event.archiveOnly && inHour(event, start));
  state.drawers = ordered.slice(-DRAWER_LIMIT);
  state.recent = [...current.recent, ...accepted].sort(eventOrder).slice(-40).map(decorate);
  return { state, activity: accepted, actions: accepted.filter(event => inHour(event, start)).map(event => ({
    ...decorate(event), reason: '注册表事件对应大厅窗口',
  })) };
}

export function agentSummary(state) {
  const registrations = state.registrations.length;
  const batch = state.registrations.filter(event => event.batch).length;
  return { registrations, metadata: state.metadata, feedback: state.feedback,
    validation: state.validation, batch, batchShare: registrations ? batch / registrations : 0, blocks: state.blocks };
}
