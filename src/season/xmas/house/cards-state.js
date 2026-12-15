import { seasonStorage } from '../../storage.js';
import { getSeasonState } from '../../state.js';
import { BRIDGE, LAYOUT } from '../../../world/catalog.js';
import { localDay, seasonPhase } from '../../calendar.js';

const senders = new Set([...LAYOUT.map(place => place.id), BRIDGE.id]);
// 降临期最早从十一月二十七日开始，季末跨到次年一月六日。
const stamp = /^(?:11-(?:2[7-9]|30)|12-(?:0[1-9]|[12]\d|3[01])|01-0[1-6])$/;
export function cleanPlaces(raw) {
  const places = {};
  for (const id of senders) {
    const value = raw?.[id];
    if (typeof value === 'string' && stamp.test(value)) places[id] = value;
  }
  return places;
}

export function recordVisit(store, id, date) {
  if (!senders.has(id) || seasonPhase(date) === 'off') return false;
  const { house } = store.get(date);
  const saved = house?.v === 1 ? house : { v:1 };
  const places = cleanPlaces(saved.places);
  if (places[id]) return false;
  places[id] = localDay(date).slice(5);
  store.update(date, { house: { ...saved, places } });
  return true;
}

export function recordSeasonVisit(id) {
  const { enabled, date } = getSeasonState();
  if (enabled) recordVisit(seasonStorage, id, date);
}
