// 渐进历史扫描：请求严格串行，所有等待和时钟均可注入。
import { rpcText } from './rpc.js';
import { isHistoricalRange } from './rpc-pool.js';
import { normalize, readHistoryLogs } from './history.js';
import { getRpcQueue } from './rpc-queue.js';
import { createAccumulator } from '../graph/accumulate.js';
import { NETS, USDC_NATIVE_LOG, TRANSFER_TOPIC, HISTORY_BLOCKS, SCAN_GAP_MS, SCAN_GAP_MAX_MS, SCAN_BACKOFF_MAX_MS,
  SCAN_FAIL_MAX, SCAN_BATCH_MB, SCAN_BATCH_MS, LOOKUP_MAX_TRANSFERS, SCAN_KEEP } from '../config.js';
const hex = n => '0x' + n.toString(16);
const STOP = Symbol('停止'), YIELD = Symbol('让出');
/**
 * 可重试的临时错误：限流（-32005）、公共 RPC 偶发的服务端内部错误（实测历史状态查询约 2.5% 返回 -32603/-32014）、
 * HTTP 5xx 和网络中断；超时只对状态探测重试（getLogs 超时交给 readHistoryLogs 二分区间）。
 */
export function retryable(error, method) {
  if ([-32005, -32603, -32014].includes(error?.code)) return true;
  const msg = String(error?.message ?? '');
  if (/^HTTP 5\d\d$/.test(msg) || error?.name === 'TypeError') return true;
  return method !== 'eth_getLogs' && /超时|timeout|timed out/i.test(msg);
}

/** rpc(url, method, params, onBytes) 应在读取响应文本后调用 onBytes(length)。 */
export function createScanner({ net = NETS.mainnet, rpc = rpcText, getHead = () => null, getBlockSeconds = () => null,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), now = Date.now, queue = getRpcQueue(net), abortable = false } = {}) {
  const cache = new Map();
  let active = null, requested = false;

  function view(e) {
    const remaining = e.bound == null || e.frontier == null ? null : Math.ceil(Math.max(0, e.frontier - e.bound) / HISTORY_BLOCKS);
    const seconds = getBlockSeconds();
    const blockMs = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : net.key === 'testnet' ? 710 : 500;
    const fromTime = e.frontier == null ? null : e.oldestTime ? e.oldestTime.time - (e.oldestTime.block - e.frontier) * blockMs
      : e.headTime - (e.head - e.frontier) * blockMs;
    const toTime = e.newestTime ? e.newestTime.time + (e.head - e.newestTime.block) * blockMs : e.headTime;
    return { status: e.status, addr: e.addr, head: e.head, frontier: e.frontier, bound: e.bound,
      fromTime, toTime, requests: e.requests, bytes: e.bytes, transfers: e.acc.stats().count,
      segments: e.segments, limited: e.limited, etaMs: remaining == null ? null : remaining * (e.scanMs / (e.segments || 1)),
      estimatedBytes: remaining == null ? null : remaining * (e.scanBytes / (e.segments || 1)),
      gapMs: e.gapMs, error: e.error ? { message: e.error.message, code: e.error.code ?? null } : null };
  }
  function emit(e) { e.onProgress?.(view(e)); }
  function wake(e) { const fn = e.wake; e.wake = null; fn?.(); }
  function phase(e, value) {
    e.phase = value;
    if (!['paused', 'error', 'stopped'].includes(e.status)) e.status = value;
    emit(e);
  }
  async function ready(e) {
    while (['paused', 'error'].includes(e.status) || (e.status === 'confirm' && !e.refresh && !e.refreshing)) await new Promise(resolve => { e.wake = resolve; });
    if (e.status === 'stopped') throw STOP;
  }
  async function checkpoint(e) {
    await ready(e);
    if (e.refresh && !e.refreshing) {
      await refresh(e);
      if (e.phase === 'confirm' && e.acc.stats().count >= LOOKUP_MAX_TRANSFERS) {
        e.limited = true; phase(e, 'done');
      }
    }
    await ready(e);
  }
  async function request(e, method, params, meter, routing) {
    let failures = 0, delay = 0;
    for (;;) {
      await checkpoint(e);
      try {
        // 等待不占用队列，邻居展开可以在限速或退避期间优先执行。
        const waitMs = delay || (requested ? e.gapMs : 0);
        if (waitMs) await sleep(waitMs);
        return await queue.run(async () => {
          if (['paused', 'error', 'stopped'].includes(e.status) || (e.status === 'confirm' && !e.refreshing) || (e.refresh && !e.refreshing)) throw YIELD;
          const started = now();
          requested = true; e.requests++;
          const controller = e.inflight = abortable ? new AbortController() : null;
          let result;
          try {
            result = await rpc(net.rpc, method, params, length => { e.bytes += length; if (meter) meter.bytes += length; },
              controller ? { ...routing, signal: controller.signal } : routing);
          } catch (error) {
            if (controller?.signal.aborted) throw YIELD;
            throw error;
          } finally {
            e.inflight = null;
            if (meter) meter.ms += waitMs + Math.max(0, now() - started);
          }
          if (++e.successes >= 20) { e.gapMs = Math.max(SCAN_GAP_MS, e.gapMs / 2); e.successes = 0; }
          return result;
        });
      } catch (error) {
        if (e.status === 'stopped') throw STOP;
        if (error === YIELD) continue;
        e.successes = 0;
        if (!retryable(error, method)) throw error;
        if (error.code === -32005) e.gapMs = Math.min(SCAN_GAP_MAX_MS, e.gapMs * 2);
        if (failures >= SCAN_FAIL_MAX) {
          e.error = Object.assign(new Error('RPC 繁忙，已暂停'), { code: error.code }); e.status = 'error'; emit(e);
          failures = 0; delay = 0;
        } else { delay = Math.min(SCAN_BACKOFF_MAX_MS, 2000 * 2 ** failures++); }
      }
    }
  }
  function addEvents(e, events, historical = false) {
    const accepted = events.filter(event => {
      if (event.from !== e.addr && event.to !== e.addr || e.seen.has(event.id)) return false;
      e.seen.add(event.id); return !e.accept || e.accept(event);
    });
    let remaining = historical ? LOOKUP_MAX_TRANSFERS - e.acc.stats().count : accepted.length;
    if (accepted.length <= remaining) { e.acc.add(accepted); return; }

    // 最后一段只累计剩余额度内最新的笔数，共享累计器去重后可接着收录。
    accepted.sort((a, b) => b.block - a.block || b.idx - a.idx);
    for (let offset = 0; remaining > 0 && offset < accepted.length;) {
      const end = offset + remaining;
      e.acc.add(accepted.slice(offset, end));
      remaining = LOOKUP_MAX_TRANSFERS - e.acc.stats().count;
      offset = end;
    }
  }
  async function segment(e, from, to) {
    const topic = '0x' + e.addr.slice(2).padStart(64, '0'), meter = { bytes: 0, ms: 0 };
    const read = topics => readHistoryLogs(filter => {
      const head = e.head;
      const routing = isHistoricalRange(Number(filter.fromBlock), Number(filter.toBlock), head) ? { immutable: true, head } : undefined;
      return request(e, 'eth_getLogs', [filter], meter, routing);
    }, now, topics, from, to, 0, { address: USDC_NATIVE_LOG, decimals: 18 });
    const sent = await read([TRANSFER_TOPIC, topic]);
    const received = await read([TRANSFER_TOPIC, null, topic]);
    const events = sent.concat(received).filter(event => event.from === e.addr || event.to === e.addr);
    for (const event of events) if (Number.isFinite(event.blockTime)) {
      const anchor = { block: event.block, time: event.blockTime };
      if (!e.oldestTime || event.block < e.oldestTime.block) e.oldestTime = anchor;
      if (!e.newestTime || event.block > e.newestTime.block) e.newestTime = anchor;
    }
    addEvents(e, events, !e.refreshing); e.segments++; e.scanMs += meter.ms; e.scanBytes += meter.bytes;
  }
  async function refresh(e) {
    e.refresh = false; e.refreshing = true;
    const { batch, bytes, scanMs } = e;
    try {
      let head = e.initialHead ?? await getHead();
      e.initialHead = null;
      if (!Number.isSafeInteger(head) || head <= 0) head = Number(await request(e, 'eth_blockNumber', []));
      if (!Number.isSafeInteger(head) || head < 0) throw new Error('无法取得区块高度');
      if (e.head == null) { e.head = head; e.headTime = now(); return; }
      // 新区块从旧最高点起连续补齐，每段成功后才推进最高点。
      while (head > e.head) {
        const to = Math.min(head, e.head + HISTORY_BLOCKS);
        await segment(e, e.head + 1, to); e.head = to; e.headTime = now(); emit(e);
      }
    } catch (error) {
      if (e.status !== 'stopped') e.refresh = true;
      throw error;
    } finally {
      // 补扫新区块不占用旧历史批次的额度。
      if (e.batch === batch) {
        batch.bytes += e.bytes - bytes; batch.ms += e.scanMs - scanMs;
      } else {
        e.batch = { bytes: e.bytes, ms: e.scanMs };
      }
      e.refreshing = false;
    }
  }
  async function activity(e, block) {
    const nonce = await request(e, 'eth_getTransactionCount', [e.addr, hex(block)]);
    const balance = await request(e, 'eth_getBalance', [e.addr, hex(block)]);
    return BigInt(nonce) > 0n || BigInt(balance) > 0n;
  }
  async function findBound(e) {
    const end = e.first.from - 1;
    if (end < 0) return 0;
    if (!await activity(e, end)) return e.first.from;
    let lo = 0, hi = Math.floor(end / HISTORY_BLOCKS);
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2), block = Math.min(end, (mid + 1) * HISTORY_BLOCKS - 1);
      if (await activity(e, block)) hi = mid; else lo = mid + 1;
    }
    return lo * HISTORY_BLOCKS;
  }
  async function drive(e) {
    while (e.status !== 'stopped') {
      try {
        await checkpoint(e);
        if (e.acc.stats().count >= LOOKUP_MAX_TRANSFERS) e.limited = true;
        if (e.limited || (e.bound != null && e.frontier <= e.bound)) {
          phase(e, 'done');
          if (e.phase === 'done' && !e.refresh) return;
          continue;
        }
        if (!e.first) {
          const to = e.startFrom ?? e.head, from = Math.max(0, to - HISTORY_BLOCKS + 1);
          await segment(e, from, to);
          e.first = { from, to }; e.frontier = from; phase(e, 'bound');
          continue;
        }
        if (e.bound == null) {
          const bound = await findBound(e);
          e.bound = e.genesis ? 0 : bound;
          continue;
        }
        if (e.bytes - e.batch.bytes > SCAN_BATCH_MB * 1e6 || e.scanMs - e.batch.ms > SCAN_BATCH_MS) {
          phase(e, 'confirm');
          continue;
        }
        if (e.phase !== 'scanning') phase(e, 'scanning');
        const to = e.frontier - 1, from = Math.max(e.bound, to - HISTORY_BLOCKS + 1);
        await segment(e, from, to); e.frontier = from; emit(e);
      } catch (error) {
        if (error === STOP || e.status === 'stopped') return;
        e.error = error; e.status = 'error'; emit(e); await ready(e);
      }
    }
  }
  function run(e) {
    if (e.worker || e.status === 'stopped') return;
    e.worker = true;
    Promise.resolve().then(() => drive(e)).catch(error => {
      if (error !== STOP) { e.error = error; e.status = 'error'; emit(e); }
    }).finally(() => {
      e.worker = false;
      if (!['done', 'error', 'stopped', 'paused', 'confirm'].includes(e.status) || e.refresh) run(e);
    });
  }
  function start(address, { onProgress, resume = true, startFrom, accumulator, accept, initialHead } = {}) {
    if (startFrom !== undefined && (!Number.isSafeInteger(startFrom) || startFrom < 0)) throw new Error('起始区块不正确');
    const addr = normalize(address), key = `${net.key}:${net.rpc}:${addr}`;
    if (active && active.addr !== addr && ['first', 'bound', 'scanning', 'confirm'].includes(active.status)) active.handle.pause();
    let e = cache.get(key);
    if (!e) {
      e = { addr, accept, startFrom, initialHead, acc: accumulator ?? createAccumulator(addr), seen: new Set(), head: null, headTime: null, frontier: null, bound: null, first: null,
        phase: 'first', status: 'first', requests: 0, bytes: 0, segments: 0, scanMs: 0, scanBytes: 0, batch: { bytes: 0, ms: 0 }, limited: false,
        gapMs: SCAN_GAP_MS, successes: 0, error: null, worker: false };
      e.handle = {
        pause(cancel = false) {
          if (cancel) e.inflight?.abort();
          if (!['paused', 'stopped', 'done'].includes(e.status) && !(cancel && e.status === 'error')) {
            e.status = 'paused'; emit(e);
          }
        },
        resume() {
          if (!['paused', 'error'].includes(e.status)) return;
          e.error = null; e.status = e.phase; emit(e); wake(e); run(e);
        },
        stop() { e.status = 'stopped'; e.refresh = false; emit(e); wake(e); },
        confirm() {
          if (e.phase !== 'confirm' || e.status === 'stopped') return;
          e.batch = { bytes: e.bytes, ms: e.scanMs };
          phase(e, 'scanning'); wake(e); run(e);
        },
        toGenesis() {
          if (e.status === 'stopped' || e.limited) return;
          e.genesis = true;
          if (e.first) e.bound = 0;
          if (e.phase === 'confirm') { e.handle.confirm(); return; }
          if (e.phase === 'done') {
            e.batch = { bytes: e.bytes, ms: e.scanMs };
            phase(e, 'scanning');
          }
          wake(e); run(e);
        },
        append(events) { if (e.status !== 'stopped') { addEvents(e, events); emit(e); } },
        state: () => view(e), snapshot: () => e.acc.snapshot(), ledger: query => e.acc.ledger(query), ledgerStats: () => e.acc.ledgerStats(), orderedRows: () => e.acc.orderedRows(),
      };
    }
    e.onProgress = onProgress; e.refresh = true; active = e;
    cache.delete(key); cache.set(key, e);
    while (cache.size > SCAN_KEEP) { const oldest = cache.keys().next().value; cache.get(oldest).handle.stop(); cache.delete(oldest); }
    // 只查看手动暂停的地址时也刷新 LRU，但不唤醒扫描。
    if (!resume) { emit(e); return e.handle; }
    if (['stopped', 'done'].includes(e.status)) e.status = e.phase = e.first ? (e.bound == null ? 'bound' : 'scanning') : 'first';
    if (e.status === 'paused' || e.status === 'error') e.handle.resume(); else { emit(e); wake(e); run(e); }
    return e.handle;
  }
  return { start, queue, runExclusive: fn => queue.run(fn, 1) };
}
