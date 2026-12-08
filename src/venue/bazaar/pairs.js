import { createCallBatcher, MulticallBatchError } from '../../chain/multicall.js';
import { rpc as readRpc } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { NETS, TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG, ZERO } from '../../config.js';
import { address, topicAddress, words } from '../log-fields.js';
import { parseLiquidity } from '../dock/filters.js';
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

// 主网 V4 头寸管理合约；poolKeys(bytes25) 以池编号前 25 字节为键返回池键。
export const V4_POSITION_MANAGER = '0x6049c9a0e26405c0985f9e3685c87d0ae917f82b';
const POOL_KEYS = '0x86b6be7d';

// 池键前两个字是 currency0、currency1。原生货币用零地址，在 Arc 上即 USDC；没登记的池子返回全零。
export function poolKeyPair(data) {
  const [currency0, currency1] = (typeof data === 'string' && data.length >= 2 + 64 * 2 ? words(data.slice(0, 2 + 64 * 2), 2) : null) ?? [];
  if (!currency1) return null;
  const [token0, token1] = [currency0, currency1].map(word => '0x' + word.toString(16).padStart(40, '0'));
  if (token1 === ZERO || token0 === token1) return null;
  return { token0: token0 === ZERO ? USDC : token0, token1, nativeUsdc: token0 === ZERO };
}

export function receiptLiquidity(receipt, event) {
  if (event.version !== 'v4' || receipt?.transactionHash?.toLowerCase() !== event.ref.tx || !Array.isArray(receipt.logs)) return null;
  // 管理器按交易结算。多次流动性操作或夹带成交时，无法将净额分给单条事件。
  const operations = receipt.logs.filter(log => address(log.address) === V4_MANAGER &&
    (log.topics?.[0]?.toLowerCase() === SWAP_V4 || parseLiquidity({
      ...log, transactionHash: log.transactionHash ?? receipt.transactionHash,
      blockNumber: log.blockNumber ?? receipt.blockNumber,
    })?.version === 'v4'));
  if (operations.length !== 1 || Number(operations[0].logIndex) !== event.ref.logIndex
      || operations[0].topics[1]?.toLowerCase() !== event.pool || operations[0].topics[0].toLowerCase() === SWAP_V4) return null;
  const flows = new Map();
  for (const log of receipt.logs) {
    const token = address(log.address);
    if (log.removed || !token || token === ZERO || log.topics?.length !== 3 || log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC) continue;
    const from = topicAddress(log.topics[1]), to = topicAddress(log.topics[2]);
    const amount = words(log.data, 1)?.[0];
    if (!from || !to || !amount || from === to) continue;
    const delta = to === V4_MANAGER ? amount : from === V4_MANAGER ? -amount : 0n;
    if (delta) flows.set(token, (flows.get(token) ?? 0n) + delta);
  }
  const tokens = [...flows.keys()].sort((a, b) => a === USDC_NATIVE_LOG ? -1 : b === USDC_NATIVE_LOG ? 1 : a.localeCompare(b));
  if (tokens.length !== 2) return null;
  const [token0, token1] = tokens.map(token => token === USDC_NATIVE_LOG ? USDC : token);
  if (token0 === token1) return null;
  const [amount0, amount1] = tokens.map(token => flows.get(token));
  return { pair: { token0, token1, nativeUsdc: flows.has(USDC_NATIVE_LOG) }, amount0, amount1 };
}

const LOOKUP_WINDOW = 30_000;
const SINGLE_LOOKUP_LIMIT = new Error('单项查询额度不足');

function waitForQuota(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}

export function createPairCache({
  net, capacity = 500, lookupLimit = 8, now = Date.now, rpc = readRpc, bucket = getNetworkBucket(net.key),
  waitForBatch = waitForQuota,
}) {
  const cache = new Map(), pending = new Map();
  const verified = new Map();
  const lookups = [], decimalLookups = [], batches = [];
  const decimals = new Map(), decimalsPending = new Map();

  function expire(calls, at) {
    while (calls.length && at - calls[0] >= LOOKUP_WINDOW) calls.shift();
  }

  function reserve(cost, calls = lookups, limit = lookupLimit) {
    const at = now();
    expire(calls, at);
    if (calls.length + cost > limit) return false;
    for (let i = 0; i < cost; i++) calls.push(at);
    return true;
  }

  const batcher = createCallBatcher({ net, rpc, bucket, async acquireBatch(signal) {
    // 等额度时保留整批。若官方节点需要等待令牌，按领到令牌的时间更新本批记录。
    for (;;) {
      signal.throwIfAborted();
      const at = now();
      expire(batches, at);
      if (batches.length < 8) break;
      await waitForBatch(batches[0] + LOOKUP_WINDOW - at, signal);
    }
    batches.push(now());
    return () => { batches[batches.length - 1] = now(); };
  } });

  function singleQuota(cost, calls, limit) {
    let reserved = false;
    return () => {
      if (reserved) return;
      if (!reserve(cost, calls, limit)) throw SINGLE_LOOKUP_LIMIT;
      reserved = true;
    };
  }

  function get(pool) {
    if (verified.has(pool)) return verified.get(pool);
    const hit = cache.get(pool);
    if (!hit) return undefined;
    cache.delete(pool);
    cache.set(pool, hit);
    return hit.pair;
  }

  function remember(pool, version, pair) {
    cache.delete(pool);
    cache.set(pool, { version, pair });
    if (cache.size > capacity) cache.delete(cache.keys().next().value);
    return pair;
  }

  async function identify(event, signal) {
    const isV4 = event.version === 'v4';
    const options = { signal, beforeSingle: singleQuota(isV4 ? 1 : 2) };
    if (isV4) {
      // 池键缺失时沿用成交回执兜底。暂时失败且回执无有效币对时，留待下一轮重试。
      let lookupError;
      const data = await batcher.call(V4_POSITION_MANAGER, POOL_KEYS + event.pool.slice(2, 52).padEnd(64, '0'), options)
        .catch(error => {
          // 整批限流时逐池读回执会放大 RPC 请求，留待之后重试。
          if (signal?.aborted || error === SINGLE_LOOKUP_LIMIT || error instanceof MulticallBatchError) throw error;
          lookupError = error;
          return null;
        });
      const key = poolKeyPair(data);
      if (key) return key;
      const acquire = () => bucket.acquire('receipt', signal);
      const routing = { immutable: true };
      if (net.rpc === NETS.mainnet.rpc) routing.gate = acquire;
      else await acquire();
      signal?.throwIfAborted();
      const receipt = await rpc(net.rpc, 'eth_getTransactionReceipt', [event.ref.tx], undefined, undefined, undefined, signal,
        routing);
      const pair = receiptPair(receipt, event);
      if (!pair && lookupError) throw lookupError;
      return pair;
    }
    if (!address(event.pool) || event.pool === USDC_NATIVE_LOG) return null;
    const data = await batcher.callTogether(event.pool, ['0x0dfe1681', '0xd21220a7'], options);
    const [token0, token1] = data.map(topicAddress);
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
    addV4(pool, pair) { return remember(pool, 'v4', pair); },
    knownV3Pools: () => new Set([...verified.keys(), ...[...cache].filter(([, entry]) => entry.version === 'v3' && entry.pair).map(([pool]) => pool)]),
    getDecimals: token => decimals.get(token),
    async resolveDecimals(token, { signal } = {}) {
      signal?.throwIfAborted();
      if (!address(token) || token === USDC_NATIVE_LOG || token === ZERO) return null;
      if (decimals.has(token)) return decimals.get(token);
      const ongoing = decimalsPending.get(token);
      if (ongoing && !ongoing.signal?.aborted) return ongoing.task;
      const task = (async () => {
        try {
          const result = await batcher.call(token, '0x313ce567', { signal, beforeSingle: singleQuota(1, decimalLookups, 12) });
          signal?.throwIfAborted();
          const raw = words(result, 1)?.[0];
          const value = raw != null && raw <= 255n ? Number(raw) : null;
          decimals.set(token, value);
          return value;
        } catch (error) {
          signal?.throwIfAborted();
          // 限流或网络错误是暂时的：不缓存失败，留待下一轮额度重试；合约本身返回异常值时才记为 null。
          return undefined;
        }
      })().finally(() => {
        if (decimalsPending.get(token)?.task === task) decimalsPending.delete(token);
      });
      decimalsPending.set(token, { task, signal });
      return task;
    },
    async resolve(event, { signal } = {}) {
      const { pool } = event;
      signal?.throwIfAborted();
      const pair = get(pool);
      if (pair !== undefined) return pair;
      const outstanding = pending.get(pool);
      if (outstanding && !outstanding.signal?.aborted) return outstanding.task;
      const task = identify(event, signal).then(pair => {
        signal?.throwIfAborted();
        if (verified.has(pool)) return verified.get(pool);
        return remember(pool, event.version, get(pool) ?? pair);
      }).catch(() => {
        signal?.throwIfAborted();
        return get(pool);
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
