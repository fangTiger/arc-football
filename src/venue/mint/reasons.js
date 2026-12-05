import { isTxHash } from '../rules.js';

export function classifyReason(kind, receiptLogs, roles) {
  const groups = { cctp: [], gateway: [] };
  for (const log of receiptLogs ?? []) {
    if (typeof log?.address !== 'string' || log.removed) continue;
    const address = log.address.toLowerCase();
    const role = roles[address]?.role;
    if (!Object.hasOwn(groups, role)) continue;
    const value = log.logIndex;
    const logIndex = typeof value === 'string' && /^0x[0-9a-f]+$/i.test(value) ? Number(value) : value;
    if (Number.isSafeInteger(logIndex) && logIndex >= 0) groups[role].push({ role, address, logIndex });
  }
  const role = groups.cctp.length ? 'cctp' : groups.gateway.length ? 'gateway' : null;
  if (!role) return { reason: 'other', evidence: [] };
  return { reason: role + (kind === 'burn' || kind.endsWith('.burn') ? '-out' : '-in'), evidence: groups[role] };
}

/** 缓存原始收据，同一交易里的多条铸销可分别判定。 */
export function createReasonQueue({
  rpc, bucket, now = Date.now, intervalMs = 6_000, cacheSize = 500,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
}) {
  if (!Number.isFinite(intervalMs) || intervalMs < 0 || !Number.isSafeInteger(cacheSize) || cacheSize < 1) {
    throw new RangeError('收据读取间隔与缓存上限无效');
  }
  const cache = new Map(), pending = new Map(), queued = new Map();
  let reads = 0, nextRead = -Infinity, draining = false;

  function complete(entry, error, receipt) {
    pending.delete(entry.tx);
    if (error) entry.reject(error);
    else entry.resolve(receipt);
  }

  async function read(entry, background) {
    queued.delete(entry.tx);
    try {
      await bucket.acquire('receipt');
      if (background) nextRead = now() + intervalMs;
      reads++;
      const receipt = await rpc(entry.tx);
      if (!Array.isArray(receipt?.logs)) throw new Error('收据尚不可用');
      cache.set(entry.tx, receipt);
      if (cache.size > cacheSize) cache.delete(cache.keys().next().value);
      complete(entry, null, receipt);
    } catch (error) {
      complete(entry, error);
    }
  }

  async function drain() {
    draining = true;
    try {
      while (queued.size) {
        const delay = nextRead - now();
        if (delay > 0) {
          await wait(delay);
          continue;
        }
        await read(queued.values().next().value, true);
      }
    } catch (error) {
      for (const entry of queued.values()) complete(entry, error);
      queued.clear();
    } finally {
      draining = false;
    }
  }

  return {
    request(txHash, { urgent = false } = {}) {
      if (!isTxHash(txHash)) return Promise.reject(new TypeError('交易哈希不合法'));
      const tx = txHash.toLowerCase();
      if (cache.has(tx)) {
        const receipt = cache.get(tx);
        cache.delete(tx);
        cache.set(tx, receipt);
        return Promise.resolve(receipt);
      }
      let entry = pending.get(tx);
      if (entry) {
        if (urgent && queued.has(tx)) void read(entry, false);
        return entry.promise;
      }
      entry = { tx };
      entry.promise = new Promise((resolve, reject) => { Object.assign(entry, { resolve, reject }); });
      pending.set(tx, entry);
      if (urgent) void read(entry, false);
      else {
        queued.set(tx, entry);
        if (!draining) void drain();
      }
      return entry.promise;
    },
    peek(txHash) { return isTxHash(txHash) ? cache.get(txHash.toLowerCase()) : undefined; },
    stats: () => ({ cached: cache.size, reads, queued: queued.size }),
  };
}
