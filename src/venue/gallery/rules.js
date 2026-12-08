import { coverBlock, eventKey, eventOrder, HOUR_MS, hourStart, inHour } from '../hourly.js';
import { seriesStyle } from './paint.js';

export const ROOM_LIMIT = 8;
const empty = (start, firstSeen = new Map()) => ({
  start, firstSeen, series: new Map(), seen: new Set(), count: 0, blocks: null, recent: [], older: [],
});
export const galleryInitial = empty(null);
const newest = (a, b) => eventOrder(b, a);
const ranked = state => [...state.series.values()].sort((a, b) => b.count - a.count || a.series.localeCompare(b.series));

export function galleryRooms(state) {
  const earlier = new Map();
  for (const work of state.older) {
    if (!earlier.has(work.series)) earlier.set(work.series, []);
    earlier.get(work.series).push(work);
  }
  const candidates = ranked(state);
  if (candidates.length < 4) {
    for (const series of earlier.keys()) {
      if (!state.series.has(series)) candidates.push({ series, count: 0, works: [] });
    }
  }
  const top = [], styles = new Set();
  while (candidates.length && top.length < 4) {
    // 同分时先选墙上尚未出现的构图，铸造数仍决定展厅排名。
    const bestCount = candidates[0].count;
    const next = candidates.findIndex(row => row.count === bestCount && !styles.has(seriesStyle(row.series).composition));
    const [row] = candidates.splice(Math.max(0, next), 1);
    top.push(row);
    styles.add(seriesStyle(row.series).composition);
  }
  const rooms = Array.from({ length: 4 }, (_, i) => {
    const row = top[i];
    const series = row?.series;
    const works = row ? [...row.works, ...(earlier.get(series) ?? [])].sort(newest).slice(0, ROOM_LIMIT) : [];
    return { series, works };
  });
  const featured = new Set(top.map(row => row.series));
  const other = [...state.older.filter(work => !featured.has(work.series)),
    ...[...state.series.values()].filter(row => !featured.has(row.series)).flatMap(row => row.works)];
  other.sort(newest);
  if (other.length < ROOM_LIMIT) {
    // 主网铸造常集中在一两个系列：前四厅放不下的作品续挂到第 5 厅，避免墙面空着。
    const shown = new Set(rooms.flatMap(room => room.works));
    const overflow = top.flatMap(row => [...row.works, ...(earlier.get(row.series) ?? [])])
      .filter(work => !shown.has(work)).sort(newest);
    other.push(...overflow.slice(0, ROOM_LIMIT - other.length));
  }
  return [...rooms, { series: null, works: other.slice(0, ROOM_LIMIT) }];
}

export function reduceGallery(previous = galleryInitial, { now, events }) {
  const start = hourStart(now);
  const current = previous.start === start ? previous : empty(start, previous.firstSeen);
  if (!events.length) return { state: current, actions: [] };
  const state = { ...current, firstSeen: new Map(current.firstSeen), series: new Map(current.series), seen: new Set(current.seen) };
  const actions = [], older = [], accepted = [];
  for (const event of events.slice().sort(eventOrder)) {
    const key = eventKey(event);
    if (event.at >= start + HOUR_MS || state.seen.has(key)) continue;
    state.seen.add(key);
    state.firstSeen.set(event.series, Math.min(event.at, state.firstSeen.get(event.series) ?? Infinity));
    accepted.push(event);
    if (!inHour(event, start)) { older.push(event); continue; }
    const row = state.series.get(event.series) ?? { series: event.series, count: 0, works: [] };
    // 每个系列多留一厅的作品，系列集中时可续挂到第 5 厅。
    state.series.set(event.series, { ...row, count: row.count + 1, works: [event, ...row.works].sort(newest).slice(0, ROOM_LIMIT * 2) });
    state.count++;
    state.blocks = coverBlock(state.blocks, event.block);
    actions.push({ ...event, reason: '零地址转出一件 ERC-721 藏品' });
  }
  state.older = [...state.older, ...older].sort(newest).slice(0, 40);
  state.recent = [...accepted, ...state.recent].sort(newest).slice(0, 40).reverse();
  return { state, actions };
}

export function gallerySummary(state) {
  return {
    count: state.count, series: state.series.size, top: ranked(state)[0]?.series,
    newSeries: [...state.series.keys()].filter(series => state.firstSeen.get(series) >= state.start).length,
    blocks: state.blocks,
  };
}
