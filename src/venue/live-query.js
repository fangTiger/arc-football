import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../chain/rpc.js';
import { latestCityQueryState } from '../city/bus.js';
import { getNetworkBucket } from '../city/budget.js';
import { MAX_BLOCKS, USDC_NATIVE_LOG } from '../config.js';

const hex = block => '0x' + block.toString(16);
const validHead = head => Number.isSafeInteger(head) && head > 0;
const logOrder = (a, b) => Number(a.blockNumber) - Number(b.blockNumber) || Number(a.logIndex) - Number(b.logIndex);
const DEFAULT_MAX_BYTES = 36_000;

function logReader(net, bucket, rpc, maxBytes) {
  return async (filter, from, to, signal, metrics) => {
    if ([filter.address].flat().some(address => address?.toLowerCase() === USDC_NATIVE_LOG)) {
      throw new TypeError('场所查询不能使用原生 USDC 日志地址');
    }
    await bucket.acquire('venue');
    signal.throwIfAborted();
    if (metrics) metrics.requests++;
    const countBytes = metrics && (bytes => {
      metrics.bytes += bytes;
      metrics.maxRequestBytes = Math.max(metrics.maxRequestBytes, bytes);
    });
    let logs;
    try {
      logs = await rpc(net.rpc, 'eth_getLogs',
        [{ ...filter, fromBlock: hex(from), toBlock: hex(to) }], undefined, countBytes, maxBytes, signal);
    } catch (cause) {
      if (cause.code === RPC_RESPONSE_LIMIT) countBytes?.(maxBytes);
      throw cause;
    }
    signal.throwIfAborted();
    if (!Array.isArray(logs)) throw new TypeError('场所日志响应无效');
    return logs;
  };
}

export function createLiveQuery({
  net, query, apply, onSkip, now = Date.now,
  head = () => latestCityQueryState(net.key)?.head,
  level = () => latestCityQueryState(net.key)?.level,
  rpc = readRpc, bucket = getNetworkBucket(net.key), document = globalThis.document,
  setTimeout: setTimer = globalThis.setTimeout, clearTimeout: clearTimer = globalThis.clearTimeout,
}) {
  const maxBytes = query.maxBytesPerRequest ?? DEFAULT_MAX_BYTES;
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) throw new RangeError('场所查询字节上限必须为正整数');
  const read = logReader(net, bucket, rpc, maxBytes);
  const initialWindow = Math.min(MAX_BLOCKS, Math.max(1, Math.floor(query.intervalMs / 500)));
  const timestamps = new Map();
  let controller, timer, cursor, pending, error, started = false;
  const interval = () => query.intervalMs * (level() >= 1 ? 2 : 1);

  async function timestamped(log, signal) {
    if (!query.blockTimestamps || log.removed || /^0x[\da-f]+$/i.test(log.blockTimestamp)
      || !/^0x[\da-f]+$/i.test(log.blockNumber)) return log;
    const block = hex(Number(log.blockNumber));
    if (!timestamps.has(block)) {
      await bucket.acquire('venue');
      signal.throwIfAborted();
      metrics.requests++;
      const header = await rpc(net.rpc, 'eth_getBlockByNumber', [block, false], undefined, bytes => {
        metrics.bytes += bytes;
        metrics.maxRequestBytes = Math.max(metrics.maxRequestBytes, bytes);
      }, maxBytes, signal);
      if (!/^0x[\da-f]+$/i.test(header?.timestamp)) throw new TypeError('场所区块时间无效');
      if (timestamps.size >= 256) timestamps.delete(timestamps.keys().next().value);
      timestamps.set(block, header.timestamp);
    }
    return { ...log, blockTimestamp: timestamps.get(block) };
  }
  let windowBlocks = MAX_BLOCKS, cleanRounds = 0;
  const metrics = { rounds: 0, requests: 0, bytes: 0, maxRequestBytes: 0, skippedBlocks: 0, busyRounds: 0 };

  async function poll(active) {
    let wait;
    try {
      const to = head();
      if (!query.filters.length) return;
      if (!validHead(to)) {
        if (query.foregroundOnly) wait = 1000;
        return;
      }
      const window = query.sampleBlocks ?? (cursor == null ? initialWindow : windowBlocks);
      const from = query.sampleBlocks || cursor == null ? Math.max(0, to - window + 1) : cursor + 1;
      if (from > to) return;
      const end = Math.min(to, from + window - 1);
      metrics.rounds++;
      const logs = [];
      try {
        for (const filter of query.filters) logs.push(...await read(filter, from, end, active.signal, metrics));
      } catch (cause) {
        if (cause.code !== RPC_RESPONSE_LIMIT || active.signal.aborted) throw cause;
        // 超限时整轮丢弃，游标跨过这段区块，避免再读同一批日志。
        const skipped = end - from + 1;
        cursor = end;
        error = undefined;
        metrics.skippedBlocks += skipped;
        metrics.busyRounds++;
        windowBlocks = Math.max(4, Math.floor(skipped / 2));
        cleanRounds = 0;
        onSkip?.(skipped, now(), { from, to: end });
        return;
      }
      const deferred = new Map();
      const context = {
        now: now(), signal: active.signal,
        defer(key, resolve) {
          if (deferred.has(key)) return true;
          if (deferred.size >= (query.deferredLimit ?? Infinity)) return false;
          deferred.set(key, resolve);
          return true;
        },
      };
      const events = [];
      for (const log of logs.sort(logOrder)) {
        active.signal.throwIfAborted();
        const event = await query.parse(await timestamped(log, active.signal), context);
        if (event) events.push(event);
      }
      active.signal.throwIfAborted();
      apply(events, now(), { from, to: end });
      cursor = end;
      error = undefined;
      if (windowBlocks < MAX_BLOCKS && ++cleanRounds === 3) {
        windowBlocks = Math.min(MAX_BLOCKS, windowBlocks * 2);
        cleanRounds = 0;
      }
      // 成交先进入状态，后续补充独立提交，也随当前场所会话中止。
      for (const resolve of deferred.values()) {
        void Promise.resolve().then(() => {
          active.signal.throwIfAborted();
          return resolve();
        }).then(event => {
          if (event && !active.signal.aborted) apply([event], now());
        }).catch(cause => {
          if (!active.signal.aborted) console.warn('场所专属查询补充数据失败：', cause);
        });
      }
    } catch (cause) {
      if (!active.signal.aborted) {
        error = cause.message;
        cleanRounds = 0;
      }
    } finally {
      if (controller === active) timer = setTimer(() => run(active), wait ?? interval());
    }
  }

  function run(active) {
    const previous = pending;
    const task = pending = (async () => {
      if (previous) await previous;
      if (!active.signal.aborted) await poll(active);
    })();
    void task.then(() => { if (pending === task) pending = undefined; });
    return task;
  }

  function pause() {
    controller?.abort();
    controller = undefined;
    clearTimer(timer);
  }

  function resume() {
    if (controller || (query.foregroundOnly && document?.hidden)) return;
    const active = controller = new AbortController();
    if (query.foregroundOnly && metrics.rounds) timer = setTimer(() => run(active), interval());
    else return run(active);
  }

  function visibilityChanged() {
    if (document.hidden) pause();
    else resume();
  }

  return {
    start() {
      if (started) return;
      started = true;
      if (query.foregroundOnly) document?.addEventListener('visibilitychange', visibilityChanged);
      return resume();
    },
    stop() {
      started = false;
      if (query.foregroundOnly) document?.removeEventListener('visibilitychange', visibilityChanged);
      pause();
    },
    status: () => ({ running: Boolean(controller), cursor, error, ...metrics }),
  };
}

export function createMapSampler({
  net, venues, publish, head, document = globalThis.document, now = Date.now,
  rpc = readRpc, bucket = getNetworkBucket(net.key),
  setTimeout: setTimer = globalThis.setTimeout, clearTimeout: clearTimer = globalThis.clearTimeout,
}) {
  const read = logReader(net, bucket, rpc, DEFAULT_MAX_BYTES);
  const entries = venues.filter(venue => venue.mapSample?.filters.length).map(venue => ({ ...venue, filterIndex: 0 }));
  let index = 0, running = false, timer, controller;
  const ready = () => running && !document?.hidden && entries.length > 0;
  function schedule() {
    if (ready()) timer = setTimer(sample, entries[index].mapSample.everyMs);
  }
  async function sample() {
    if (!ready()) return;
    const active = controller = new AbortController();
    const entry = entries[index];
    const { filters, blocks, matches } = entry.mapSample;
    try {
      const to = head();
      if (!validHead(to)) return;
      const from = Math.max(0, to - blocks + 1);
      // 每轮只提交一个过滤器，轮到同一场所时换用下一个。
      const logs = await read(filters[entry.filterIndex], from, to, active.signal);
      active.signal.throwIfAborted();
      publish(entry.id, { count: matches ? logs.filter(matches).length : logs.length, blocks: to - from + 1, from, to, at: now(), sampled: true });
    } catch {
      // 抽样失败时保留最近一次可用的地图读数。
    } finally {
      if (controller === active) {
        controller = undefined;
        if (ready()) {
          entry.filterIndex = (entry.filterIndex + 1) % filters.length;
          index = (index + 1) % entries.length;
          schedule();
        }
      }
    }
  }
  function pause() {
    clearTimer(timer);
    controller?.abort();
    controller = undefined;
  }
  function visibilityChanged() {
    pause();
    schedule();
  }
  return {
    start() {
      if (running) return;
      running = true;
      document?.addEventListener('visibilitychange', visibilityChanged);
      schedule();
    },
    stop() {
      running = false;
      pause();
      document?.removeEventListener('visibilitychange', visibilityChanged);
    },
  };
}
