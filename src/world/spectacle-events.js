import { CITY_WHALE_THRESHOLDS } from '../config.js';
import { broadcastEvent } from './broadcast-text.js';

// 顺序为场所、中档下限、大档下限、绝对大档。
const thresholds = {
  'usdc.transfer': ['stadium', 30, 1_500],
  'eurc.transfer': ['fx', 1, 100],
  mint: ['mint', 5, 1_000, 5_000_000],
  burn: ['mint', 5, 1_000, 5_000_000],
  bridge: ['bridge', 25, 800, 2_000_000],
  whale: ['lighthouse', CITY_WHALE_THRESHOLDS.blue, CITY_WHALE_THRESHOLDS.blue, CITY_WHALE_THRESHOLDS.gold],
  'fx.settle': ['fx', 5, 250],
  x402: ['vending', .002, 100],
  vault: ['vault', 25, 1_000],
  goal: ['stadium', 0, 0, 0],
  'record.volume': ['stadium', 5_000_000, 5_000_000, 5_000_000],
};

export function spectacleAmount(event, place) {
  const { kind, payload = {} } = event;
  if (!Object.hasOwn(thresholds, kind)) return null;
  const [defaultPlace, floor, majorFloor, absolute = Infinity] = thresholds[kind];
  const amount = kind === 'whale' ? payload.amountUsd : kind === 'fx.settle' ? payload.usdcOut
    : kind === 'vault' ? (payload.usdc ? Number(payload.value) / 1e6 : 0)
    : kind === 'goal' ? 0 : payload.amount;
  if (!Number.isFinite(amount) || amount <= 0 && kind !== 'goal') return null;
  const entry = broadcastEvent(event) ?? { place: place ?? defaultPlace, kind, payload };
  return { entry, amount, floor, majorFloor, absolute, key: kind + ':' + entry.place };
}

export function classifySpectacle(event, place) {
  if (event.animate === false || event.backfilled) return null;
  const value = spectacleAmount(event, place);
  if (!value || value.amount < value.floor) return null;
  return { ...value.entry, tier: value.amount >= value.absolute ? 'major' : 'medium' };
}

const samplePlaces = new Set(['apartments', 'bazaar', 'keys', 'gold', 'post', 'dock', 'gallery', 'agents']);
export function sampleSpecimen(place, sample) {
  const count = place === 'apartments' ? sample.arrivals : sample.delta;
  if (!sample.sampled || !samplePlaces.has(place) || !Number.isSafeInteger(count) || count < 0) return null;
  return { place, tier: 'medium', sample: { count, incremental: true } };
}

const limits = {
  major: { max: 2, duration: 6000, cooldown: 40_000 },
  medium: { max: 4, duration: 3600, cooldown: 18_000 },
};

export function createSpectacleSchedule(spacing = { major: 35_000, medium: 8000 }, { replay = false } = {}) {
  const active = [], lastTier = {}, nextPlace = new Map();
  function update(now) {
    for (let i = active.length - 1; i >= 0; i--) {
      if (now >= active[i].until) active.splice(i, 1);
    }
    return active;
  }
  function ready(tier, now, place) {
    return now >= (nextPlace.get(place) ?? -Infinity) && now - (lastTier[tier] ?? -Infinity) >= spacing[tier]
      && active.filter(show => show.entry.tier === tier && now < show.until).length < limits[tier].max;
  }
  return {
    update, ready,
    start(entry, now, position) {
      const { tier, place } = entry;
      if (!replay && !ready(tier, now, place)) return null;
      const limit = limits[tier];
      update(now);
      if (replay) {
        const samePlace = active.findIndex(show => show.entry.place === place && show.entry.tier === tier);
        if (samePlace >= 0) active.splice(samePlace, 1);
        const lane = active.filter(show => show.entry.tier === tier);
        if (lane.length >= limit.max) active.splice(active.indexOf(lane[0]), 1);
      } else {
        lastTier[tier] = now;
        nextPlace.set(place, now + limit.cooldown);
      }
      const show = { entry, at: now, until: now + limit.duration, position };
      active.push(show);
      return show;
    },
    clear() {
      active.length = 0;
      nextPlace.clear();
      delete lastTier.major;
      delete lastTier.medium;
    },
  };
}

// 按总线实际观测的一分钟转账量计纪录。断档的窗口重新计时。
export function createVolumeRecord() {
  let start, last, best = null, total = 0;
  return {
    update(now, transfers) {
      let record = null;
      if (start == null || now - last > 45_000) {
        start = now;
        total = 0;
      } else if (now - start >= 60_000) {
        if (best != null && total > best * 1.2) {
          record = classifySpectacle({ kind: 'record.volume', payload: { amount: total } });
        }
        best = Math.max(best ?? 0, total);
        start = now;
        total = 0;
      }
      last = now;
      for (const { kind, payload, backfilled, animate } of transfers) {
        if (kind === 'usdc.transfer' && !backfilled && animate !== false && Number.isFinite(payload?.amount)) {
          total += payload.amount;
        }
      }
      return record;
    },
    clear() { start = last = undefined; best = null; total = 0; },
  };
}
