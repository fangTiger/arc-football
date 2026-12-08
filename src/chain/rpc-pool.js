import { NETS } from '../config.js';

export const MAINNET_RPC_URLS = Object.freeze([
  NETS.mainnet.rpc,
  'https://rpc.drpc.mainnet.arc.io',
  'https://rpc.blockdaemon.mainnet.arc.io',
  'https://rpc.quicknode.mainnet.arc.io',
]);

const WINDOW_MS = 30_000;
const REQUEST_LIMIT = 6;
const COOLDOWN_MS = 60_000;
const LONG_COOLDOWN_MS = 300_000;
const quantity = value => typeof value === 'string' && /^0x[0-9a-f]+$/i.test(value) ? Number(value) : NaN;

export function isHistoricalRange(from, to, head) {
  return [from, to, head].every(Number.isSafeInteger) && from >= 0 && from <= to && head - to >= 20;
}

function isHistoricalRpc(method, [filter], head) {
  if (method === 'eth_getLogs') {
    return filter?.blockHash == null && isHistoricalRange(quantity(filter?.fromBlock), quantity(filter?.toBlock), head);
  }
  if (method !== 'eth_getBlockByNumber') return false;
  const block = quantity(filter);
  return isHistoricalRange(block, block, head);
}

export function isImmutableRpc(method, params, head) {
  if (method === 'eth_call' || method === 'eth_getCode') return true;
  if (method === 'eth_getTransactionReceipt') return /^0x[0-9a-f]{64}$/i.test(params[0]);
  return isHistoricalRpc(method, params, head);
}

function shouldCool(error) {
  return error?.status === 429 || (error?.status >= 500 && error.status <= 599) ||
    error?.code === -32005 || error?.name === 'TypeError' || error?.name === 'TimeoutError';
}

// dRPC 免费档的 eth_getLogs 只接受 100 块以内的范围（12-09 实测返回 HTTP 400、code 35），日志查询不发给它。
const NO_LOGS = new Set(['https://rpc.drpc.mainnet.arc.io']);
const createNode = url => ({ url, logs: !NO_LOGS.has(url), requests: 0, failures: 0, cooldownUntil: 0, streak: 0, recent: [], lastError: undefined });

export function createRpcPool(now = Date.now) {
  const mainnet = MAINNET_RPC_URLS.map(createNode);
  const [official, ...alternates] = mainnet;
  const testnet = createNode(NETS.testnet.rpc);
  let next = 0;

  function takeAlternate(method) {
    const at = now();
    for (let offset = 0; offset < alternates.length; offset++) {
      const index = (next + offset) % alternates.length;
      const node = alternates[index];
      if (node.cooldownUntil > at || (method === 'eth_getLogs' && !node.logs)) continue;
      while (node.recent.length && at - node.recent[0] >= WINDOW_MS) node.recent.shift();
      if (node.recent.length >= REQUEST_LIMIT) continue;
      node.recent.push(at);
      next = (index + 1) % alternates.length;
      return node;
    }
  }

  async function send(node, read, signal) {
    signal?.throwIfAborted();
    node.requests++;
    try {
      const result = await read(node.url);
      node.streak = 0;
      return result;
    } catch (error) {
      if (!signal?.aborted) {
        node.failures++;
        if (shouldCool(error)) {
          node.lastError = error;
          const duration = ++node.streak >= 3 ? LONG_COOLDOWN_MS : COOLDOWN_MS;
          node.cooldownUntil = Math.max(node.cooldownUntil, now() + duration);
        } else node.streak = 0;
      }
      throw error;
    }
  }

  return {
    async request(url, method, params, read, { immutable, head, signal, singleAttempt, gate } = {}) {
      const node = url === official.url ? official : url === testnet.url ? testnet : null;
      signal?.throwIfAborted();
      if (!node) return read(url);
      const preferAlternates = node === official && immutable && isImmutableRpc(method, params, head);
      const historical = node === official && isHistoricalRpc(method, params, head);
      // 硬请求预算按实际发送次数计量，单次调用仍可使用轮转节点。
      if (singleAttempt || !preferAlternates && !historical) {
        const first = singleAttempt && (preferAlternates || historical && official.cooldownUntil > now())
          ? takeAlternate(method) ?? official : node;
        if (first === official && gate) await gate();
        return send(first, read, signal);
      }
      let failure = official.lastError;
      if (!preferAlternates && official.cooldownUntil <= now()) {
        // 在节点错误处理之外领令牌，取消或领令牌失败时直接向上抛。
        if (gate) await gate();
        try {
          return await send(official, read, signal);
        } catch (error) {
          signal?.throwIfAborted();
          if (!shouldCool(error)) throw error;
          failure = error;
        }
      }
      for (let alternate; (alternate = takeAlternate(method));) {
        try {
          const result = await send(alternate, read, signal);
          // 备用节点可能落后于已观察到该交易的官方节点。
          if (method !== 'eth_getTransactionReceipt' || result != null) return result;
          break;
        } catch (error) {
          signal?.throwIfAborted();
          // 备用节点的 HTTP 层拒绝（如套餐限制）不代表请求本身有误，换下一个节点。
          if (!shouldCool(error) && !(error?.status >= 400)) throw error;
          failure = error;
        }
      }
      if (preferAlternates && official.cooldownUntil <= now()) {
        if (gate) await gate();
        return send(official, read, signal);
      }
      throw failure;
    },
    snapshot(url) {
      const nodes = url === testnet.url ? [testnet] : mainnet;
      return nodes.map(({ url, requests, failures, cooldownUntil }) => ({ url, requests, failures, cooldownUntil }));
    },
  };
}

export const rpcPool = createRpcPool();
