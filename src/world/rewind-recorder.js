import { RECENT_REFRESH_AGE_MS } from '../chain/recent-contract.js';

// 秒桶和条目均用定长数组，覆盖窗口端点可能落在 3601 个不同秒内。
const windowMs = 3600_000, seconds = 3601, stride = 320;

export function createRewindRecorder({ places, openedAt = Date.now(), now = Date.now }) {
  const ids = places.slice(0, 32);
  const width = ids.length;
  const values = new Uint16Array(seconds * width), stamps = new Uint32Array(seconds);
  // 每种条目有独立额度，密集的中事不会覆盖大事。
  const rings = [256, 768, 512].map(n => ({
    times: new Float64Array(n), bytes: new Uint8Array(n * stride), sizes: new Uint16Array(n), next: 0,
  }));
  const refs = new Uint32Array(16_384), refTimes = new Float64Array(refs.length);
  let curve;
  const encode = new TextEncoder(), decode = new TextDecoder();
  const byteLength = [values, stamps, refs, refTimes, ...rings.flatMap(r => [r.times, r.bytes, r.sizes])]
    .reduce((n, array) => n + array.byteLength, 0);
  let first = openedAt;
  const oldest = () => now() - windowMs;
  const detached = () => curve?.toMs < Math.max(oldest() + 1, first - RECENT_REFRESH_AGE_MS);
  const bounds = () => {
    const to = now();
    const from = curve && !detached() ? Math.min(first, curve.fromMs) : first;
    // 挂钟回拨可能早于打开页面的时间，此时回放范围从当前秒开始。
    return { from: Math.min(to, Math.max(from, to - windowMs)), to };
  };
  // 同一引用后来有真实区块时间时，返回原观测时间以迁移计数。
  function remember(ref, at, precise) {
    if (!ref) return;
    let hash = 2166136261;
    for (let i = 0; i < ref.length; i++) hash = Math.imul(hash ^ ref.charCodeAt(i), 16777619);
    hash = (hash >>> 0) || 1;
    const base = hash % refs.length, limit = oldest();
    let slot = base, expired = -1, previous;
    for (let i = 0; i < 4; i++) {
      slot = (base + i) % refs.length;
      const value = refTimes[slot], prior = Math.floor(value / 2);
      if (prior < limit || !value) { if (expired < 0) expired = slot; continue; }
      if (refs[slot] !== hash) continue;
      if (!precise || value % 2) return null;
      previous = prior;
      break;
    }
    if (previous == null) slot = expired < 0 ? base : expired;
    refs[slot] = hash;
    refTimes[slot] = Math.floor(at) * 2 + Number(precise);
    return previous;
  }

  function record(at, place, count = 1, ref, precise = false) {
    const index = ids.indexOf(place);
    if (!Number.isFinite(at) || at < oldest() || index < 0 || !(count > 0)) return;
    const prior = remember(ref && place + ref, at, precise);
    if (prior === null) return;
    if (prior != null) {
      const sec = Math.floor(prior / 1000), slot = sec % seconds;
      const atIndex = slot * width + index;
      if (stamps[slot] === sec) values[atIndex] = Math.max(0, values[atIndex] - count);
    }
    first = Math.min(first, at);
    const sec = Math.floor(at / 1000), slot = sec % seconds, offset = slot * width;
    if (stamps[slot] !== sec) {
      stamps[slot] = sec;
      values.fill(0, offset, offset + width);
    }
    values[offset + index] = Math.min(65535, values[offset + index] + count);
  }

  function addEntry(at, entry, ref, precise = false) {
    if (!Number.isFinite(at) || at < oldest()) return;
    const bytes = encode.encode(JSON.stringify(precise ? { ...entry, precise } : entry));
    const key = ref && entry.place + ':' + (entry.tier ?? entry.kind) + ':' + ref;
    if (bytes.length > stride || remember(key, at, precise) === null) return;
    const ring = rings[entry.tier === 'major' ? 0 : entry.tier === 'medium' ? 1 : 2];
    const index = ring.next;
    if (ring.times[index] > at) return;
    ring.bytes.set(bytes, index * stride);
    ring.sizes[index] = bytes.length;
    ring.times[index] = at;
    ring.next = (index + 1) % ring.times.length;
  }

  function counts(at) {
    const result = {};
    const sec = Math.floor(at / 1000), slot = sec % seconds;
    if (at < oldest()) return result;
    if (stamps[slot] === sec) {
      for (let i = 0; i < width; i++) {
        const count = values[slot * width + i];
        if (count) result[ids[i]] = count;
      }
    }
    return curve?.counts(at, result) ?? result;
  }

  return {
    record, addEntry, counts, bounds,
    playbackBounds: () => detached() ? { from: curve.fromMs, to: curve.toMs } : bounds(),
    playback() {
      return detached() ? curve.history() : this;
    },
    get byteLength() { return byteLength + (curve?.byteLength ?? 0); },
    available: () => detached() || now() - bounds().from >= RECENT_REFRESH_AGE_MS,
    warm(from, rows) {
      if (Number.isFinite(from) && from <= now()) first = Math.min(first, from);
      for (const { at, place, count, entry, ref } of rows) {
        record(at, place, count, ref, true);
        if (entry) addEntry(at, entry, ref, true);
      }
    },
    warmCurve(next) {
      if (curve && curve.toMs >= next.toMs) return;
      curve = next;
    },
    entries({ from = -Infinity, to = now() } = {}) {
      const since = Math.max(from, oldest());
      const rows = [];
      for (const { times, sizes, bytes } of rings) {
        times.forEach((at, i) => {
          if (sizes[i] && at >= since && at <= to) {
            rows.push({ at, entry: JSON.parse(decode.decode(bytes.subarray(i * stride, i * stride + sizes[i]))) });
          }
        });
      }
      curve?.entries(rows, since, to);
      return rows.sort((a, b) => a.at - b.at);
    },
  };
}
