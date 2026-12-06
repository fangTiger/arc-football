import { ZERO } from '../../config.js';
import { coverBlock, eventKey, eventOrder, hourStart, inHour } from '../hourly.js';
import { address, logFields, topicAddress, words } from '../log-fields.js';
import { isTxHash } from '../rules.js';
import { ACCOUNT_DEPLOYED, BEFORE_EXECUTION, ENTRY_POINT, USER_OPERATION } from './filters.js';

export const FLOORS = 40;
export const COLUMNS = 15;
export const WINDOWS = FLOORS * COLUMNS;

export function windowHash(account) {
  let hash = 2166136261;
  for (const char of account) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % WINDOWS;
}

export function parseApartment(log, { now = Date.now() } = {}) {
  if (address(log?.address) !== ENTRY_POINT || !Array.isArray(log.topics)) return null;
  const base = logFields(log, now);
  if (!base) return null;
  const [signature, hash, indexedSender, indexedPaymaster] = log.topics;
  const topic = typeof signature === 'string' && signature.toLowerCase();
  if (topic === BEFORE_EXECUTION) return log.topics.length === 1 && log.data === '0x' ? { ...base, kind: 'before' } : null;
  const sender = topicAddress(indexedSender);
  if (!sender || !isTxHash(hash)) return null;
  const userOpHash = hash.toLowerCase();
  if (topic === USER_OPERATION && log.topics.length === 4) {
    const paymaster = topicAddress(indexedPaymaster), data = words(log.data, 4);
    if (!paymaster || !data || data[1] > 1n) return null;
    const [nonce, success, gasCost, gasUsed] = data;
    return { ...base, kind: 'operation', sender, userOpHash, paymaster, nonce, success: success === 1n, gasCost, gasUsed,
      reason: success === 1n ? 'UserOperationEvent 成功，窗户亮起' : 'UserOperationEvent 失败，窗户闪红' };
  }
  if (topic === ACCOUNT_DEPLOYED && log.topics.length === 3 && words(log.data, 2)) {
    const factory = topicAddress('0x' + log.data.slice(2, 66)), paymaster = topicAddress('0x' + log.data.slice(66));
    if (factory && paymaster) return { ...base, kind: 'deploy', sender, userOpHash, factory, paymaster,
      reason: 'AccountDeployed 登记住户，搬家车抵达后点亮窗户' };
  }
  return null;
}

const empty = start => ({ start, blocks: null, operations: 0, sponsored: 0, failed: 0, before: 0, active: new Set(), newResidents: new Set() });
export const apartmentInitial = { night: empty(null), residents: new Map(), occupied: [], activity: [], seen: new Set(), recent: [] };

function assign(residents, occupied, sender) {
  let slot = residents.get(sender);
  if (slot != null) residents.delete(sender);
  else if (residents.size >= WINDOWS) {
    const oldest = residents.keys().next().value;
    slot = residents.get(oldest);
    residents.delete(oldest);
  } else {
    slot = windowHash(sender);
    while (occupied[slot]) slot = (slot + 1) % WINDOWS;
  }
  residents.set(sender, slot);
  occupied[slot] = sender;
  return slot;
}

export function reduceApartments(state = apartmentInitial, { events, now }) {
  const start = hourStart(now), same = state.night.start === start;
  if (same && !events.length) return { state, actions: [] };
  const night = same ? { ...state.night, active: new Set(state.night.active), newResidents: new Set(state.night.newResidents) } : empty(start);
  const residents = new Map(state.residents), occupied = [...state.occupied], seen = new Set(state.seen);
  const actions = [], activity = state.activity.slice();
  for (const event of [...events].sort(eventOrder)) {
    const key = eventKey(event);
    if (seen.has(key)) continue;
    seen.add(key);
    const current = inHour(event, start);
    if (current) night.blocks = coverBlock(night.blocks, event.block);
    if (event.kind === 'before') {
      if (current) night.before++;
      continue;
    }
    const slot = assign(residents, occupied, event.sender);
    const previous = activity[slot];
    activity[slot] = { sender: event.sender, at: Math.max(event.at, previous?.sender === event.sender ? previous.at : 0) };
    actions.push({ ...event, type: event.kind, slot, floor: Math.floor(slot / COLUMNS) + 1, column: slot % COLUMNS + 1 });
    if (!current) continue;
    if (event.kind === 'deploy') night.newResidents.add(event.sender);
    else {
      night.active.add(event.sender);
      night.operations++;
      if (!event.success) night.failed++;
      if (event.paymaster !== ZERO) night.sponsored++;
    }
  }
  return { actions, state: { night, residents, occupied, activity, seen, recent: [...(same ? state.recent : []),
    ...actions.filter(event => inHour(event, start))].slice(-45) } };
}

export function apartmentSummary({ night }) {
  const { blocks, operations, sponsored, failed, before } = night;
  return { blocks, operations, before, active: night.active.size, newResidents: night.newResidents.size,
    sponsoredRate: operations ? sponsored / operations : 0, failureRate: operations ? failed / operations : 0,
    count: operations + night.newResidents.size };
}
