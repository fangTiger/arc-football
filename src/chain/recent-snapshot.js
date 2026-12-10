import { withDeadline } from './deadline.js';
import { RECENT_BLOCKS, RECENT_LIMITS, RECENT_MAX_AGE, RECENT_VENUES, RECENT_VERSION } from './recent-contract.js';

const hash = /^0x[\da-f]{64}$/i;
const address = /^0x[\da-f]{40}$/i;
const pool = /^0x(?:[\da-f]{40}|[\da-f]{64})$/i;
const uint = n => Number.isSafeInteger(n) && n >= 0;
const age = (at, now) => uint(at) && now - at <= RECENT_MAX_AGE && at <= now + 10_000;
const kinds = { launchpad: ['launch'], post: ['in', 'out', 'account'], bridge: ['bridge'], exchange: [undefined, 'listing'] };

function validCoverage(range, generatedAt, now) {
  if (!range) return false;
  const { fromBlock, toBlock, fromMs, toMs, minutes } = range;
  return uint(fromBlock) && uint(toBlock) && toBlock >= fromBlock && toBlock - fromBlock < RECENT_BLOCKS
    && uint(fromMs) && age(toMs, now) && toMs <= generatedAt + 10_000 && toMs >= fromMs
    && minutes === (toMs - fromMs) / 60_000 && minutes <= 45;
}

function restoreAmounts(event, fields) {
  for (const key of fields) {
    if (typeof event[key] !== 'string' || !/^-?\d{1,78}$/.test(event[key])) throw new TypeError('近期快照金额无效');
    event[key] = BigInt(event[key]);
  }
}

function decodeEvent(event, scope, range) {
  const { block, kind, at, ref, payload } = event;
  if (!uint(block) || block < range.fromBlock || block > range.toBlock || (kinds[scope] && !kinds[scope].includes(kind))) {
    throw new TypeError('近期快照事件类型或区块无效');
  }
  if (scope === 'bridge') {
    if (!hash.test(event.hash) || !uint(event.idx) || !uint(event.blockTime) || !payload
        || !['in', 'out'].includes(payload.direction) || !['cctp', 'gateway'].includes(payload.protocol)) {
      throw new TypeError('近期快照跨链事件无效');
    }
    restoreAmounts(payload, payload.feeRaw == null ? ['amountRaw'] : ['amountRaw', 'feeRaw']);
    return { ...event, backfilled: true, animate: false };
  }
  if (!hash.test(ref?.tx) || !uint(ref.logIndex) || !uint(at) || at > 8.64e15) throw new TypeError('近期快照事件标识无效');
  if (scope === 'post') {
    if (!address.test(event.wallet)) throw new TypeError('近期快照邮局事件无效');
    if (kind !== 'account') restoreAmounts(event, ['amount', 'settlementAmount']);
  } else if (scope === 'dock') {
    if (!pool.test(event.pool) || !['add', 'remove'].includes(event.type) || !['v3', 'v4'].includes(event.version)) {
      throw new TypeError('近期快照流动性事件无效');
    }
    restoreAmounts(event, event.version === 'v4' ? ['liquidityDelta'] : ['liquidityDelta', 'amount0', 'amount1']);
  } else if (scope === 'exchange') {
    if (!pool.test(event.pool) || !['v3', 'v4'].includes(event.version)) throw new TypeError('近期快照交易无效');
    if (kind === 'listing') {
      if (!address.test(event.pair?.token0) || !address.test(event.pair?.token1)) throw new TypeError('近期快照池键无效');
    } else restoreAmounts(event, ['amount0', 'amount1', 'sqrtPriceX96']);
  } else if (!address.test(event.address) || !Array.isArray(event.evidence?.topics) || !hash.test(event.evidence.data)) {
    throw new TypeError('近期快照发射事件无效');
  }
  return { ...event, animate: false };
}

export function isRecentSnapshotFresh(snapshot, now = Date.now()) {
  return age(snapshot?.generatedAt, now);
}

/** 每次调用至多发出一个同源请求，取消或超时后不提交结果。 */
export async function loadRecentSnapshot(net, scope, { fetch = globalThis.fetch, now = Date.now, signal, timeoutMs = 1800 } = {}) {
  if (net !== 'mainnet' || (scope !== 'map' && !RECENT_VENUES.includes(scope))) return;
  try {
    return await withDeadline(timeoutMs, async active => {
      const response = await fetch('/api/recent?' + (scope === 'map' ? 'map' : 'venue=' + scope), { signal: active });
      if (!response.ok) return;
      const data = await response.json();
      active.throwIfAborted();
      const time = now();
      if (data?.version !== RECENT_VERSION || data.net !== net || data.scope !== scope || !isRecentSnapshotFresh(data, time)) return;
      const valid = range => validCoverage(range, data.generatedAt, time);
      if (scope === 'map') {
        if (!data.venues || typeof data.venues !== 'object' || Array.isArray(data.venues)) return;
        const venues = Object.fromEntries(RECENT_VENUES.flatMap(id => {
          const entry = data.venues[id];
          if (!valid(entry)) return [];
          if (entry.minutes < 1) {
            const { count, ...coverage } = entry;
            return [[id, coverage]];
          }
          return uint(entry.count) && entry.count <= RECENT_LIMITS[id].events ? [[id, entry]] : [];
        }));
        return { ...data, venues };
      }
      if (!valid(data.coverage) || !Array.isArray(data.events) || data.events.length > RECENT_LIMITS[scope].events) return;
      return { ...data, events: data.events.map(event => decodeEvent(event, scope, data.coverage)) };
    }, signal);
  } catch { return undefined; }
}


/** 地图冷启动超时或缺项时，仅静默重取一次。 */
export async function loadMapRecent(net, signal, publish) {
  const load = () => loadRecentSnapshot(net, 'map', { signal });
  const snapshot = await load();
  if (signal.aborted) return;
  if (snapshot) publish(snapshot);
  if (Object.keys(snapshot?.venues ?? {}).length === RECENT_VENUES.length) return;
  const retry = setTimeout(async () => {
    signal.removeEventListener('abort', cancel);
    const refreshed = await load();
    if (!signal.aborted && refreshed && Object.keys(refreshed.venues).length) publish(refreshed);
  }, 20_000);
  const cancel = () => clearTimeout(retry);
  signal.addEventListener('abort', cancel, { once: true });
}
