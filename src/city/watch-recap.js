import { USDC_NATIVE_LOG, HISTORY_BLOCKS, TRANSFER_TOPIC } from '../config.js';
import { readHistoryLogs } from '../chain/history.js';
import { HASH_RE } from '../chain/parse.js';
import { readBoundedBody } from '../chain/bounded-body.js';
import { withDeadline } from '../chain/deadline.js';
import { rpc as readRpc } from '../chain/rpc.js';
import { getRpcQueue } from '../chain/rpc-queue.js';
import { distinctTransfers, newestFirst, summarizeWatch, WATCH_EVENT_LIMIT } from './watch-activity.js';

const day = 86_400_000;
const maxDays = 7;
const callBlockLimit = 12;
const responseLimit = 1_500_000;
const timeout = 5000;
const addressPattern = /^0x[\da-f]{40}$/i;
const hex = n => '0x' + n.toString(16);
const uint = n => Number.isSafeInteger(n) && n >= 0;
const pauseBetween = () => new Promise(resolve => setTimeout(resolve, 200));
const oldest = events => events.reduce((block, event) => Math.min(block, event.block), Infinity);

function validTransfer(event) {
  return typeof event?.id === 'string' && event.id.length <= 600 && HASH_RE.test(event.hash)
    && addressPattern.test(event.from) && addressPattern.test(event.to) && uint(event.block)
    && typeof event.amountRaw === 'string' && /^\d{1,78}$/.test(event.amountRaw) && BigInt(event.amountRaw) > 0n;
}

async function blockAt(read, at, head) {
  let lo = 0, hi = head + 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const header = await read('eth_getBlockByNumber', [hex(mid), false]);
    const stamp = Number(header?.timestamp) * 1000;
    if (!uint(stamp)) throw new TypeError('区块时间无效');
    if (stamp < at) lo = mid + 1; else hi = mid;
  }
  return lo;
}

function indexPage(get, addr, dir, from, to) {
  const query = new URLSearchParams({ addr, dir, net: 'mainnet', limit: String(WATCH_EVENT_LIMIT), fromBlock: String(from), toBlock: String(to) });
  return get('/api/transfers?' + query);
}

async function readIndex(get, address, from, head) {
  let floor = from;
  const events = [];
  for (const dir of ['out', 'in']) {
    const page = await indexPage(get, address, dir, from, head);
    if (!Array.isArray(page.items) || page.items.length > WATCH_EVENT_LIMIT || !page.items.every(validTransfer)) {
      throw new TypeError('索引记录无效');
    }
    const rows = page.items.map(item => ({ ...item, from: item.from.toLowerCase(), to: item.to.toLowerCase(),
      hash: item.hash.toLowerCase(), idx: Number(item.id.slice(item.id.lastIndexOf(':') + 1)) || 0 }));
    if (page.cursor && !rows.length) throw new TypeError('索引分页无效');
    if (page.cursor) floor = Math.max(floor, oldest(rows));
    events.push(...rows.filter(event => event.block >= from && event.block <= head));
  }
  return { events, floor };
}

async function readLogs(read, address, from, head, signal) {
  const floor = Math.max(from, head - HISTORY_BLOCKS + 1);
  const topic = '0x' + address.slice(2).padStart(64, '0');
  async function request(filter) {
    signal?.throwIfAborted();
    const result = await read('eth_getLogs', [filter]);
    if (!Array.isArray(result)) throw new TypeError('转账日志无效');
    return result.filter(event => !event?.removed);
  }
  // 地址查询使用同时覆盖代币和原生转账的系统日志，避免重复读同一笔。
  const logs = topics => readHistoryLogs(request, Date.now, topics, floor, head, 0, { address: USDC_NATIVE_LOG, decimals: 18 });
  const sent = await logs([TRANSFER_TOPIC, topic]);
  const received = await logs([TRANSFER_TOPIC, null, topic]);
  return { events: sent.concat(received), floor };
}

async function readCalls(get, read, readRecentCalls, net, address, from, head) {
  const code = await read('eth_getCode', [address, hex(head)]);
  if (code === '0x' || code === '0x0') return { events: [], floor: from };
  if (typeof code !== 'string' || !/^0x[\da-f]+$/i.test(code)) throw new TypeError('合约代码无效');
  if (net.key === 'mainnet') {
    try {
      const { items, cursor } = await indexPage(get, address, 'call', from, head);
      if (!Array.isArray(items) || items.length > WATCH_EVENT_LIMIT || (cursor && !items.length) || !items.every(tx =>
        HASH_RE.test(tx?.hash) && addressPattern.test(tx?.from) && tx.to === address && uint(tx.block) && tx.block >= from && tx.block <= head)) {
        throw new TypeError('合约交易无效');
      }
      // 索引页按新到旧返回，同区块内保留上游顺序。
      return { events: items.map((tx, i) => ({ ...tx, idx: items.length - i })), floor: cursor ? oldest(items) : from };
    } catch { /* 索引不可用时读取近期区块里的直接调用。 */ }
  }
  const recent = await readRecentCalls();
  return { ...recent, events: recent.events.filter(tx => tx.to === address), local: true };
}

/** 回顾读取独立限时，保持逐个地址串行，离开地图时可直接取消。 */
export async function loadWatchRecap({ net, addresses, visit, head, blockSeconds, signal,
  fetch = globalThis.fetch, rpc = readRpc, pause = pauseBetween, onRow }) {
  let started = false;
  async function spaced(work) {
    if (started) await pause();
    started = true;
    signal?.throwIfAborted();
    return withDeadline(timeout, work, signal);
  }
  const get = url => spaced(async active => {
    const response = await fetch(url, { signal: active });
    if (!response.ok) throw new Error('历史记录暂不可用');
    return JSON.parse((await readBoundedBody(response, responseLimit)).text);
  });
  const queue = getRpcQueue(net);
  const read = (method, params) => spaced(active => queue.run(() => {
    active.throwIfAborted();
    return rpc(net.rpc, method, params, timeout, undefined, responseLimit, active);
  }));
  async function available(work) {
    try { return await work(); }
    catch { signal?.throwIfAborted(); return null; }
  }
  const capped = visit.returnedAt - visit.at > maxDays * day;
  head = uint(head) ? head : await available(async () => {
    const value = Number(await read('eth_blockNumber', []));
    if (!uint(value)) throw new TypeError('区块高度无效');
    return value;
  });
  const recentAnchor = visit.returnedAt - visit.at < maxDays * day - 15_000 && uint(visit.block) && visit.block <= head;
  const from = !uint(head) ? null : recentAnchor ? visit.block + 1
    : await available(() => blockAt(read, Math.max(visit.at, visit.returnedAt - maxDays * day), head));
  let recentCalls;
  const blockMs = Number.isFinite(blockSeconds) && blockSeconds > 0 ? blockSeconds * 1000 : 500;
  const days = floor => Math.min(maxDays, Math.max(1, Math.ceil((head - floor + 1) * blockMs / day)));
  const targets = new Set(addresses.map(entry => entry.address));
  function readRecentCalls() {
    return recentCalls ??= (async () => {
      const floor = Math.max(from, head - callBlockLimit + 1);
      const events = [];
      for (let height = head; height >= floor; height--) {
        const block = await read('eth_getBlockByNumber', [hex(height), true]);
        if (!Array.isArray(block?.transactions)) throw new TypeError('区块交易无效');
        block.transactions.forEach((tx, idx) => {
          const to = typeof tx?.to === 'string' && tx.to.toLowerCase();
          if (targets.has(to) && HASH_RE.test(tx.hash) && addressPattern.test(tx.from)) {
            events.push({ to, from: tx.from.toLowerCase(), hash: tx.hash.toLowerCase(), block: height, idx });
          }
        });
      }
      return { events: events.sort(newestFirst), floor };
    })();
  }
  const rows = [];
  for (const entry of addresses) {
    let transfers = null, calls = null, floor = from;
    if (from != null && from <= head) {
      transfers = net.key === 'mainnet' ? await available(() => readIndex(get, entry.address, from, head)) : null;
      transfers ??= await available(() => readLogs(read, entry.address, from, head, signal));
      calls = await available(() => readCalls(get, read, readRecentCalls, net, entry.address, from, head));
      if (transfers) {
        transfers.events = distinctTransfers(transfers.events).sort(newestFirst);
        if (transfers.events.length > WATCH_EVENT_LIMIT) floor = Math.max(floor, transfers.events[WATCH_EVENT_LIMIT].block);
        transfers.events.length = Math.min(transfers.events.length, WATCH_EVENT_LIMIT);
      }
      floor = Math.max(floor, transfers?.floor ?? from, calls && !calls.local ? calls.floor : from);
    } else if (from > head) {
      transfers = calls = { events: [] };
    }
    const row = summarizeWatch(entry, net, transfers?.events, calls?.events?.slice(0, WATCH_EVENT_LIMIT), floor, head);
    row.days = floor > from ? days(floor) : capped ? maxDays : null;
    row.callsDays = calls?.local && calls.floor > floor ? days(calls.floor) : null;
    rows.push(row);
    onRow?.(row);
  }
  return { ...visit, head, rows };
}
