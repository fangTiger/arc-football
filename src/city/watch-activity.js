import { pickTop } from '../chain/parse.js';
import { watchPlace } from './footprint.js';

export const WATCH_EVENT_LIMIT = 100;
const replayLimit = 8;
const total = () => ({ count: 0, amountRaw: 0n });
export const newestFirst = (a, b) => b.block - a.block || (b.idx ?? 0) - (a.idx ?? 0);
const unique = (events, key) => [...new Map(events.map(event => [key(event), event])).values()];
export const distinctTransfers = events => unique(events, event => event.id ?? event.hash + ':' + (event.idx ?? 0));

export function summarizeWatch(entry, net, transfers, calls, from, head) {
  const inRange = event => event.block >= from && event.block <= head;
  const sent = transfers == null ? null : total(), received = transfers == null ? null : total();
  const venues = new Map();
  const directCalls = unique((calls ?? []).filter(event => inRange(event) && event.to === entry.address), event => event.hash);
  const events = distinctTransfers((transfers ?? []).filter(event => inRange(event)
    && (event.from === entry.address || event.to === entry.address))).sort(newestFirst).slice(0, WATCH_EVENT_LIMIT);
  function add(place, event) {
    if (!venues.has(place)) venues.set(place, []);
    venues.get(place).push(event);
  }
  for (const event of events) {
    const raw = BigInt(event.amountRaw);
    const outgoing = event.from === entry.address;
    if (outgoing) { sent.count++; sent.amountRaw += raw; }
    if (event.to === entry.address) { received.count++; received.amountRaw += raw; }
    const place = watchPlace(outgoing ? event.to : event.from, entry.address, net);
    add(place, { ...event, place, idx: event.idx ?? 0, amount: Number(raw) / 1e6, direction: outgoing ? 'sent' : 'received' });
  }
  for (const event of directCalls) {
    const place = watchPlace(event.to, event.from, net);
    add(place, { ...event, place, idx: event.idx ?? 0, direction: 'call', amount: 0 });
  }
  const ranked = [...venues].map(([id, events]) => [id, events.sort(newestFirst)])
    .sort((a, b) => b[1].length - a[1].length || newestFirst(a[1][0], b[1][0]));
  const place = ranked[0]?.[0];
  // 保留主场所最近一条，再取其他最近事件。每个场所内沿用轮询事件顺序。
  const first = ranked[0]?.[1][0];
  const recent = first ? [first, ...[...venues.values()].flat().filter(event => event !== first).sort(newestFirst).slice(0, replayLimit - 1)] : [];
  const replay = ranked.flatMap(([id]) => pickTop(recent.filter(event => event.place === id), replayLimit));
  return { ...entry, sent, received, calls: calls == null ? null : directCalls.length, place, replay };
}
