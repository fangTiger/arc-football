// 地址历史查询：只读日志，串行排队、退避、分段和限时缓存。
import { rpc as realRpc } from './rpc.js';
import { parseLog } from './parse.js';
import { getRpcQueue } from './rpc-queue.js';
import { NETS, ZERO, USDC, TRANSFER_TOPIC, HISTORY_BLOCKS,
  HISTORY_GAP_MS, HISTORY_BACKOFF_MS, HISTORY_CACHE_TTL_MS, HISTORY_CACHE_MAX } from '../config.js';

export function normalize(addr) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) throw new Error('地址格式不正确');
  const a = addr.toLowerCase();
  if (a === ZERO) throw new Error('零地址代表铸造和销毁');
  return a;
}
const hex = (n) => '0x' + n.toString(16);
const latest = (events) => [...new Map(events.map((e) => [e.id, e])).values()]
  .sort((a, b) => b.block - a.block || b.idx - a.idx);

/** 共用日志解析与最多两层二分；调用方决定排队、限速和计量。 */
export async function readHistoryLogs(request, now, topics, from, to, depth = 0, { address = USDC, decimals = 6 } = {}) {
  try {
    const logs = await request({ address, topics, fromBlock: hex(from), toBlock: hex(to) });
    return (Array.isArray(logs) ? logs : []).map((l) => {
      if (l?.topics?.[0]?.toLowerCase() !== TRANSFER_TOPIC) return null;
      if (l.address && l.address.toLowerCase() !== address) return null;
      return parseLog(l, now(), decimals);
    }).filter((e) => e && e.block >= from && e.block <= to);
  } catch (e) {
    const timeout = e.name === 'AbortError' || e.name === 'TimeoutError' || /超时|timeout|timed out/i.test(e.message);
    if (depth >= 2 || from >= to || (e.code !== -32012 && !timeout)) throw e;
    const mid = Math.floor((from + to) / 2);
    const left = await readHistoryLogs(request, now, topics, from, mid, depth + 1, { address, decimals });
    return left.concat(await readHistoryLogs(request, now, topics, mid + 1, to, depth + 1, { address, decimals }));
  }
}

/** 创建独立的查询器；可注入 RPC、等待函数和时钟进行离线测试 */
export function createHistory({ net = NETS.mainnet, rpc = realRpc, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), now = Date.now, queue = getRpcQueue(net) } = {}) {
  const cache = new Map();
  let requested = false;

  const enqueue = work => queue.run(work, 1);

  async function request(filter, signal, retry = false) {
    signal?.throwIfAborted();
    if (retry) await sleep(HISTORY_BACKOFF_MS);
    else if (requested) await sleep(HISTORY_GAP_MS);
    signal?.throwIfAborted();
    requested = true;
    try { return await rpc(net.rpc, 'eth_getLogs', [filter], undefined, undefined, undefined, signal); }
    catch (e) {
      if (e.code !== -32005) throw e;
      if (!retry) return request(filter, signal, true);
      throw Object.assign(new Error('RPC 繁忙，稍后再试'), { code: e.code });
    }
  }

  async function segment(addr, from, to, signal) {
    signal?.throwIfAborted();
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || to < from || to - from >= HISTORY_BLOCKS) {
      throw new Error('区块范围不正确，每段最多 10000 个区块');
    }
    const key = `${net.key}:${net.rpc}:${addr}:${from}:${to}`, cached = cache.get(key);
    if (cached && now() - cached.time < HISTORY_CACHE_TTL_MS) {
      cache.delete(key); cache.set(key, cached);
      return structuredClone(cached.result);
    }
    cache.delete(key);
    const topic = '0x' + addr.slice(2).padStart(64, '0');
    const read = filter => request(filter, signal);
    const sent = await readHistoryLogs(read, now, [TRANSFER_TOPIC, topic], from, to);
    const received = await readHistoryLogs(read, now, [TRANSFER_TOPIC, null, topic], from, to);
    const events = latest(sent.concat(received).filter((e) => e.from === addr || e.to === addr));
    const result = { addr, from, to, transfers: events };
    cache.set(key, { time: now(), result });
    while (cache.size > HISTORY_CACHE_MAX) cache.delete(cache.keys().next().value);
    return structuredClone(result);
  }

  return {
    fetchSegment: (addr, from, to, signal) => enqueue(() => segment(normalize(addr), from, to, signal)),
  };
}

const histories = new Map();
/** 便捷查询入口；相同网络复用队列和缓存 */
export function fetchSegment(net, addr, from, to) {
  const key = `${net.key}:${net.rpc}`;
  if (!histories.has(key)) histories.set(key, createHistory({ net }));
  return histories.get(key).fetchSegment(addr, from, to);
}
