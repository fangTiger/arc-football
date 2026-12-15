import { bus } from '../bus.js';
import { watchPlace } from '../city/footprint.js';
import { pickNet } from '../config.js';
import { countsRecentEvent, RECENT_CURVE_MINUTES, RECENT_MINUTE_MS } from '../chain/recent-contract.js';
import { BRIDGE, LAYOUT } from './catalog.js';
import { placeForKind } from './data.js';
import { createRewindRecorder } from './rewind-recorder.js';
import { classifySpectacle, sampleSpecimen } from './spectacle-events.js';

const places = [...LAYOUT, BRIDGE].map(place => place.id);
const retained = new Set(['whale', 'x402', 'mint', 'burn', 'bridge', 'fx.settle', 'supply.reason', 'vault']);
const recentKinds = { launch: 'recent.launch', listing: 'recent.listing', deploy: 'recent.deploy' };
let recorder, net;

export function cityRewind() {
  return recorder ??= createRewindRecorder({ places, openedAt: Date.now() - performance.now() });
}

function eventRef(event) {
  const hash = event.hash ?? event.ref?.tx ?? event.transactionHash;
  const index = Number(event.idx ?? event.ref?.logIndex ?? event.logIndex);
  return hash && Number.isSafeInteger(index) ? hash.toLowerCase() + ':' + index : undefined;
}

function observedAt(event, observed) {
  const at = event.blockTime ?? event.at ?? (event.blockTimestamp && Number(event.blockTimestamp) * 1000) ?? event.seenAt;
  return Number.isFinite(at) && at > 0 ? Math.min(at, observed) : observed;
}

function compact(entry, ref) {
  const { place, kind, tier, payload, sample } = entry;
  if (sample) return { place, tier, sample };
  const { amount, symbol, domain, direction, type, usdc, value, rate, tradeIds, score, to, vehicle, protocol } = payload ?? {};
  // 演出及播报只需这些字段。原交易引用用于标识同一事件，无需保留整份日志。
  return { place, kind, tier, ref, payload: { amount, symbol, domain, direction, type, usdc,
    value: value == null ? undefined : Number(value), rate, tradeIds: tradeIds?.length ? [String(tradeIds.at(-1))] : undefined,
    score: score?.slice(0, 2), to, vehicle, protocol, reason: entry.reason ?? payload?.reason } };
}

function addEvents({ compound = [], raw = [] }) {
  if (!(compound.length || raw.length)) return;
  const record = cityRewind();
  const wall = Date.now();
  net ??= pickNet(globalThis.location?.search ?? '');
  const compoundHashes = new Set(compound.filter(event => classifySpectacle(event)).map(event => event.hash).filter(Boolean));
  for (const events of [compound, raw]) {
    for (const event of events) {
      const { kind } = event;
      const at = observedAt(event, wall), ref = eventRef(event), precise = Number.isFinite(event.blockTime);
      const place = placeForKind(kind) ?? (kind === 'vault' ? 'vault' : null);
      if (place) record.record(at, place, 1, ref, precise);
      const transfer = kind === 'usdc.transfer' || kind === 'eurc.transfer';
      if (transfer && compoundHashes.has(event.hash)) continue;
      const landing = kind === 'usdc.transfer' ? watchPlace(event.payload?.to, event.payload?.from, net) : undefined;
      const entry = classifySpectacle(event, landing);
      if (entry || retained.has(kind) && events === compound) {
        record.addEntry(at, compact(entry ?? { ...event, place: place ?? 'mint' }, ref), ref, precise);
      }
    }
  }
}

bus.on('city:events', addEvents);

export function recordRewindShow(at, entry, event) {
  const ref = event?.hash ? eventRef(event) : event?.sampleRef;
  cityRewind().addEntry(at, compact(entry, ref), ref, Number.isFinite(event?.blockTime));
}

export function recordRewindSample(id, sample, logs, matched) {
  if (!sample.sampled) return;
  const record = cityRewind();
  if (logs) {
    for (const log of matched ?? []) {
      if (log.removed || !(Number(log.blockTimestamp) > 0)) continue;
      record.record(observedAt(log, sample.at), id, 1, eventRef(log), true);
    }
    for (const log of logs) {
      if (Number(log.blockTimestamp) > 0) continue;
      record.record(sample.at, id, 1, eventRef(log));
    }
  } else record.record(sample.at, id, sample.delta);
  const entry = sampleSpecimen(id, sample);
  if (entry?.sample.count) recordRewindShow(sample.at, entry, { sampleRef: 'sample:' + sample.at });
}

export function recordRewindSnapshot({ scope, coverage, events }) {
  if (!coverage || !places.includes(scope)) return;
  const wall = Date.now();
  if (coverage.toMs < wall - RECENT_CURVE_MINUTES * RECENT_MINUTE_MS) return;
  const record = cityRewind();
  function* rows() {
    for (const event of events) {
      const at = event.blockTime ?? event.at;
      if (!Number.isFinite(at) || at < coverage.fromMs || at > coverage.toMs || at > wall) continue;
      const ref = eventRef(event);
      const classified = classifySpectacle({ ...event, animate: true, backfilled: false });
      const recent = recentKinds[event.kind];
      const entry = classified ?? (recent && { place: scope, kind: recent, tier: 'medium' })
        ?? (retained.has(event.kind) ? { ...event, place: scope } : null);
      yield { at, place: scope, ref, count: Number(countsRecentEvent(scope, event)), entry: entry && compact(entry, ref) };
    }
  }
  record.warm(coverage.fromMs, rows());
}
