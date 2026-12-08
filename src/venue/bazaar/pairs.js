import { rpc as readRpc } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG, ZERO } from '../../config.js';
import { address, topicAddress, words } from '../log-fields.js';
import { SWAP_V4, V4_MANAGER } from './filters.js';

export function receiptPair(receipt, event) {
  if (receipt?.transactionHash?.toLowerCase() !== event.ref.tx || !Array.isArray(receipt.logs)) return null;
  const swaps = receipt.logs.filter(log => address(log.address) === V4_MANAGER && log.topics?.[0]?.toLowerCase() === SWAP_V4);
  // 多池交易的结算日志可能净额抵销，无法稳妥归到单个池子。
  if (swaps.some(log => log.topics[1]?.toLowerCase() !== event.pool) || !swaps.length) return null;
  const tokens = new Set();
  for (const log of receipt.logs) {
    const token = address(log.address);
    if (token && token !== ZERO && log.topics?.length === 3 && log.topics[0]?.toLowerCase() === TRANSFER_TOPIC
        && words(log.data, 1)?.[0] > 0n
        && log.topics.slice(1).some(topic => topicAddress(topic) === V4_MANAGER)) tokens.add(token);
  }
  if (tokens.size !== 2) return null;
  // 池键按货币地址排序，原生货币在池键中使用零地址。
  const [token0, token1] = [...tokens].map(token => token === USDC_NATIVE_LOG ? ZERO : token).sort()
    .map(token => token === ZERO ? USDC : token);
  return token0 !== token1 ? { token0, token1, nativeUsdc: tokens.has(USDC_NATIVE_LOG) } : null;
}

export function createPairCache({ net, capacity = 500, lookupLimit = 8, now = Date.now, rpc = readRpc, bucket = getNetworkBucket(net.key) }) {
  const cache = new Map(), pending = new Map();
  const verified = new Map();
  const lookups = [];

  function get(pool) {
    if (verified.has(pool)) return verified.get(pool);
    const hit = cache.get(pool);
    if (!hit) return undefined;
    cache.delete(pool);
    cache.set(pool, hit);
    return hit.pair;
  }

  async function identify(event, signal) {
    const request = async (method, params) => {
      await bucket.acquire('receipt');
      signal?.throwIfAborted();
      return rpc(net.rpc, method, params, undefined, undefined, undefined, signal);
    };
    if (event.version === 'v4') return receiptPair(await request('eth_getTransactionReceipt', [event.ref.tx]), event);
    if (!address(event.pool) || event.pool === USDC_NATIVE_LOG) return null;
    const call = async data => topicAddress(await request('eth_call', [{ to: event.pool, data }, 'latest']));
    const token0 = await call('0x0dfe1681');
    const token1 = await call('0xd21220a7');
    return token0 && token1 && token0 !== token1 && token0 !== ZERO && token1 !== ZERO ? { token0, token1 } : null;
  }

  return {
    get size() { return cache.size + verified.size; },
    has: pool => verified.has(pool) || cache.has(pool),
    get,
    addVerifiedV3(pool, pair) {
      cache.delete(pool);
      verified.set(pool, pair);
    },
    knownV3Pools: () => new Set([...verified.keys(), ...[...cache].filter(([, entry]) => entry.version === 'v3' && entry.pair).map(([pool]) => pool)]),
    async resolve(event, { signal } = {}) {
      const { pool } = event;
      signal?.throwIfAborted();
      const pair = get(pool);
      if (pair !== undefined) return pair;
      const outstanding = pending.get(pool);
      if (outstanding && !outstanding.signal?.aborted) return outstanding.task;
      const at = now();
      while (lookups.length && at - lookups[0] >= 30_000) lookups.shift();
      const cost = event.version === 'v4' ? 1 : 2;
      // 本轮额度不足时先用池编号展示，之后的成交仍可触发识别。
      if (lookups.length + cost > lookupLimit) return null;
      for (let i = 0; i < cost; i++) lookups.push(at);
      const task = identify(event, signal).catch(error => {
        if (signal?.aborted) throw error;
        return null;
      }).then(pair => {
        signal?.throwIfAborted();
        if (verified.has(pool)) return verified.get(pool);
        cache.set(pool, { version: event.version, pair });
        if (cache.size > capacity) cache.delete(cache.keys().next().value);
        return pair;
      }).finally(() => {
        if (pending.get(pool)?.task === task) pending.delete(pool);
      });
      pending.set(pool, { task, signal });
      return task;
    },
  };
}

const networkCaches = new Map();
export function getBazaarPairs(net) {
  const key = net.key;
  if (!networkCaches.has(key)) networkCaches.set(key, createPairCache({ net }));
  return networkCaches.get(key);
}
