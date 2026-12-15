import { addressPlace } from '../../city/footprint.js';
import { BRIDGE, LAYOUT } from '../../world/catalog.js';
import { PARK } from '../../world/world.js';
import { adventSundays, seasonWindow } from '../calendar.js';

export const ADVENT_DISTRICTS = ['finance', 'harbor', 'market', 'civic'];
export const TUNNEL_SPEED = 60;
export const WAVE_SLOTS = 256;
export const WAVE_STEP = 100;
const placements = new Map([...LAYOUT, BRIDGE].map(place => [place.id, place]));
const flowWindow = 60_000;

export function adventDates(date) {
  return adventSundays(seasonWindow(date).year);
}

export function adventPower(date) {
  const sundays = adventDates(date);
  return Object.fromEntries(ADVENT_DISTRICTS.map((district, i) => [district, date >= sundays[i]]));
}

export function windowShare(activity, apartments) {
  return Math.min(.9, .13 + (apartments ? .17 * Math.log2(1 + Math.max(0, activity))
    : .24 * Math.max(0, activity)));
}

export function tunnelPath(roads) {
  // 选从体育场环路通向公园的东北放射路，拱门放在实际可驾驶的道路中央。
  let best, last, nearest = Infinity;
  for (const road of roads) {
    if (road.name !== 'radial' || Math.hypot(...road.pts[0]) > 420) continue;
    for (let i = 1; i < road.pts.length; i++) {
      const [x, z] = road.pts[i];
      const d = Math.hypot(x - PARK.cx, z - PARK.cz);
      if (d < nearest) { best = road; last = i; nearest = d; }
    }
  }
  if (!best) return [];
  const path = best.pts.slice(0, last + 1), offsets = [0];
  for (let i = 1; i < path.length; i++) {
    offsets.push(offsets[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  }
  const end = offsets.at(-1);
  if (end < 60) return [];
  return Array.from({ length: 40 }, (_, i) => {
    const distance = (end - 16) * i / 39, offset = distance + 16;
    const index = offsets.findIndex(at => at >= offset);
    const [x, z] = path[index - 1], [nx, nz] = path[index];
    const length = offsets[index] - offsets[index - 1], u = (offset - offsets[index - 1]) / length;
    return { point: [x + (nx - x) * u, z + (nz - z) * u], side: [-(nz - z) / length, (nx - x) / length],
      width: best.w, distance };
  });
}

export function createLightTraffic(net) {
  const counts = new Uint8Array(WAVE_SLOTS), seen = new Map(), directions = [];
  let slot = -1, total = 0, revision = 0;
  function advance(now) {
    const next = Math.floor(now / WAVE_STEP);
    if (next <= slot) return slot;
    if (next - slot >= WAVE_SLOTS) {
      counts.fill(0);
      revision++;
    } else for (let i = slot + 1; i <= next; i++) {
      const index = i % WAVE_SLOTS;
      if (counts[index]) { counts[index] = 0; revision++; }
    }
    slot = next;
    for (const [key, at] of seen) {
      if (now - at < flowWindow) break;
      seen.delete(key);
    }
    while (directions.length && now - directions[0].at >= flowWindow) directions.shift();
    return slot;
  }
  function addDirection(payload, at) {
    const from = payload.from && placements.get(addressPlace(payload.from.toLowerCase(), net));
    const to = payload.to && placements.get(addressPlace(payload.to.toLowerCase(), net));
    if (!from || !to || from === to || from.id === 'stadium' || to.id === 'stadium') return;
    const dx = to.pos[0] - from.pos[0], dz = to.pos[1] - from.pos[1];
    const weight = Math.log1p(payload.amount) / Math.hypot(dx, dz);
    directions.push({ at, from: from.district, to: to.district, x: dx * weight, z: dz * weight });
  }
  return {
    counts, advance,
    get revision() { return revision; },
    get total() { return total; },
    ingest({ raw }, at) {
      const index = advance(at) % WAVE_SLOTS;
      for (const event of raw) {
        const { kind, hash, idx, id, payload } = event;
        if (event.backfilled || event.animate === false || kind !== 'usdc.transfer' && kind !== 'eurc.transfer'
            || !Number.isFinite(payload?.amount) || payload.amount <= 0) continue;
        const key = hash && Number.isSafeInteger(idx) ? hash.toLowerCase() + ':' + idx : id;
        if (!key || seen.has(key)) continue;
        seen.set(key, at);
        addDirection(payload, at);
        if (kind === 'usdc.transfer') {
          counts[index] = Math.min(255, counts[index] + 1);
          total++;
          revision++;
        }
      }
    },
    flow(now) {
      advance(now);
      const vectors = Object.fromEntries(ADVENT_DISTRICTS.map(key => [key, [0, 0]]));
      for (const { at, from, to, x, z } of directions) {
        const age = 1 - (now - at) / flowWindow;
        for (const district of from === to ? [from] : [from, to]) {
          if (!vectors[district]) continue;
          vectors[district][0] += x * age;
          vectors[district][1] += z * age;
        }
      }
      return vectors;
    },
    wave(now, distance) {
      const current = advance(now);
      const at = Math.floor((now - distance / TUNNEL_SPEED * 1000) / WAVE_STEP);
      return at < 0 || current - at >= WAVE_SLOTS ? 0 : counts[at % WAVE_SLOTS];
    },
  };
}
