import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../chain/rpc.js';
import { latestCityQueryState } from '../city/query-state.js';
import { getNetworkBucket } from '../city/budget.js';
import { MAX_BLOCKS, USDC_NATIVE_LOG } from '../config.js';

const hex = block => '0x' + block.toString(16);
const validHead = head => Number.isSafeInteger(head) && head > 0;
const logOrder = (a, b) => Number(a.blockNumber) - Number(b.blockNumber) || Number(a.logIndex) - Number(b.logIndex);
const DEFAULT_MAX_BYTES = 36_000;

function logReader(net, bucket, rpc, maxBytes) {
  return async (filter, from, to, signal, metrics, limit = maxBytes, priority = 'venue') => {
    if ([filter.address].flat().some(address => address?.toLowerCase() === USDC_NATIVE_LOG)) {
      throw new TypeError('场所查询不能使用原生 USDC 日志地址');
    }
    await bucket.acquire(priority, signal);
    signal.throwIfAborted();
    if (metrics) metrics.requests++;
    const countBytes = metrics && (bytes => {
      metrics.bytes += bytes;
      metrics.maxRequestBytes = Math.max(metrics.maxRequestBytes, bytes);
    });
    let logs;
    try {
      logs = await rpc(net.rpc, 'eth_getLogs',
        [{ ...filter, fromBlock: hex(from), toBlock: hex(to) }], undefined, countBytes, limit, signal);
    } catch (cause) {
      if (cause.code === RPC_RESPONSE_LIMIT) countBytes?.(limit);
      throw cause;
    }
    signal.throwIfAborted();
    if (!Array.isArray(logs)) throw new TypeError('场所日志响应无效');
    return logs;
  };
}

export function createLiveQuery({
  net, query, apply, onSkip, onReady, onError, now = Date.now,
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
  let controller, timer, cursor, pending, error, catchUpEnd, maxCatchUpBlocks;
  let catchUp = false, silentCatchUp = false, started = false;
  const interval = () => query.intervalMs * (!query.fixedInterval && level() >= 1 ? 2 : 1);

  async function timestamped(log, signal, reserve) {
    if (!query.blockTimestamps || log.removed || /^0x[\da-f]+$/i.test(log.blockTimestamp)
      || !/^0x[\da-f]+$/i.test(log.blockNumber)) return log;
    const block = hex(Number(log.blockNumber));
    if (!timestamps.has(block)) {
      const limit = reserve?.() ?? maxBytes;
      await bucket.acquire(reserve ? 'backfill' : 'venue', signal);
      signal.throwIfAborted();
      metrics.requests++;
      const header = await rpc(net.rpc, 'eth_getBlockByNumber', [block, false], undefined, bytes => {
        metrics.bytes += bytes;
        metrics.maxRequestBytes = Math.max(metrics.maxRequestBytes, bytes);
      }, limit, signal);
      if (!/^0x[\da-f]+$/i.test(header?.timestamp)) throw new TypeError('场所区块时间无效');
      if (timestamps.size >= 256) timestamps.delete(timestamps.keys().next().value);
      timestamps.set(block, header.timestamp);
    }
    return { ...log, blockTimestamp: timestamps.get(block) };
  }
  const maxWindowBlocks = query.maxWindowBlocks ?? MAX_BLOCKS;
  let windowBlocks = maxWindowBlocks, cleanRounds = 0;
  const metrics = { rounds: 0, requests: 0, bytes: 0, maxRequestBytes: 0, skippedBlocks: 0, busyRounds: 0 };

  async function poll(active) {
    let wait;
    try {
      const to = head();
      if (!query.filters.length) return;
      if (!validHead(to)) {
        if (query.foregroundOnly || catchUp) wait = 1000;
        return;
      }
      const filling = catchUp;
      const forward = filling && silentCatchUp;
      const window = query.sampleBlocks ?? (cursor == null ? initialWindow : windowBlocks);
      let first = query.sampleBlocks || cursor == null ? Math.max(0, to - window + 1) : cursor + 1;
      if (first > to) { catchUp = false; onReady?.(); return; }
      const end = forward ? (catchUpEnd ??= to) : filling ? to : Math.min(to, first + window - 1);
      if (forward && maxCatchUpBlocks && end - first + 1 > maxCatchUpBlocks) {
        const next = end - maxCatchUpBlocks + 1, skipped = next - first;
        metrics.skippedBlocks += skipped;
        onSkip?.(skipped, now(), { from: first, to: next - 1 });
        first = next;
        cursor = next - 1;
      }
      metrics.rounds++;
      const initialBytes = metrics.bytes, initialRequests = metrics.requests;
      const budget = query.backfillBudget ?? { maxBytes: 120_000, maxRequests: 12 };
      function reserve() {
        const remaining = budget.maxBytes - (metrics.bytes - initialBytes);
        if (remaining > 0 && metrics.requests - initialRequests < budget.maxRequests) return Math.min(maxBytes, remaining);
        throw Object.assign(new RangeError('场所补读达到预算上限'), { code: RPC_RESPONSE_LIMIT });
      }
      const deferred = new Map();
      const context = {
        now: now(), signal: active.signal, animate: !filling || !silentCatchUp && query.animateCatchUp !== false,
        defer(key, resolve) {
          if (deferred.has(key)) return true;
          if (deferred.size >= (query.deferredLimit ?? Infinity)) return false;
          deferred.set(key, resolve);
          return true;
        },
      };
      let coveredFrom = end + 1;
      let events = [];
      let coveredTo = first - 1;
      for (let edge = forward ? first : end; edge >= first && edge <= end; edge += forward ? window : -window) {
        const from = forward ? edge : Math.max(first, edge - window + 1);
        const pageEnd = forward ? Math.min(end, edge + window - 1) : edge;
        const logs = [], page = [], previousKeys = new Set(deferred.keys());
        try {
          for (const filter of query.filters) {
            logs.push(...await read(filter, from, pageEnd, active.signal, metrics, filling ? reserve() : maxBytes,
              filling ? 'backfill' : 'venue'));
          }
          for (const log of logs.sort(logOrder)) {
            active.signal.throwIfAborted();
            const event = await query.parse(await timestamped(log, active.signal, filling ? reserve : undefined), context);
            if (event) page.push(event);
          }
        } catch (cause) {
          if (cause.code !== RPC_RESPONSE_LIMIT || active.signal.aborted) throw cause;
          for (const key of deferred.keys()) if (!previousKeys.has(key)) deferred.delete(key);
          if (forward) {
            if (coveredTo >= first) break;
            if (pageEnd > from) {
              windowBlocks = Math.max(1, Math.floor((pageEnd - from + 1) / 2));
              cleanRounds = 0;
              wait = 0;
              return;
            }
            // 单块也读不下时记录断档，下一轮立即续读。
            metrics.skippedBlocks++;
            metrics.busyRounds++;
            onSkip?.(1, now(), { from, to: pageEnd });
            cursor = pageEnd;
            wait = 0;
            return;
          }
          if (!filling && query.retryOversized && pageEnd > from) {
            windowBlocks = Math.floor((pageEnd - from + 1) / 2);
            cleanRounds = 0;
            return;
          }
          const skipped = pageEnd - first + 1;
          metrics.skippedBlocks += skipped;
          metrics.busyRounds++;
          windowBlocks = Math.max(4, Math.floor((pageEnd - from + 1) / 2));
          cleanRounds = 0;
          onSkip?.(skipped, now(), { from: first, to: pageEnd });
          break;
        }
        if (forward) {
          coveredTo = pageEnd;
          events = events.concat(page);
        } else {
          coveredFrom = from;
          events = page.concat(events);
        }
      }
      active.signal.throwIfAborted();
      const range = forward ? { from: first, to: coveredTo } : { from: coveredFrom, to: end };
      if (range.from <= range.to) {
        apply(events, now(), range, context.animate);
        if (range.from === first && range.to === end && windowBlocks < maxWindowBlocks && ++cleanRounds === 3) {
          windowBlocks = Math.min(maxWindowBlocks, windowBlocks * 2);
          cleanRounds = 0;
        }
      }
      cursor = forward ? coveredTo : end;
      catchUp = forward && cursor < end;
      if (catchUp) wait = 0;
      error = undefined;
      // 成交先进入状态，后续补充独立提交，也随当前场所会话中止。
      for (const resolve of deferred.values()) {
        void Promise.resolve().then(() => {
          active.signal.throwIfAborted();
          return resolve();
        }).then(event => {
          if (event && !active.signal.aborted) apply([event], now(), undefined, context.animate);
        }).catch(cause => {
          if (!active.signal.aborted) console.warn('场所专属查询补充数据失败：', cause);
        });
      }
    } catch (cause) {
      if (!active.signal.aborted) {
        error = cause.message;
        onError?.(cause);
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
    if (query.foregroundOnly && metrics.rounds && !catchUp) timer = setTimer(() => run(active), interval());
    else return run(active);
  }

  function visibilityChanged() {
    if (document.hidden) pause();
    else resume();
  }

  return {
    start(options) {
      if (started) return;
      if (options) {
        cursor = options.cursor;
        catchUp = !!options.catchUp;
        silentCatchUp = !!options.silentCatchUp;
        maxCatchUpBlocks = options.maxCatchUpBlocks;
        catchUpEnd = undefined;
      }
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
  net, venues, publish, head, baseline, document = globalThis.document, now = Date.now,
  rpc = readRpc, bucket = getNetworkBucket(net.key),
  setTimeout: setTimer = globalThis.setTimeout, clearTimeout: clearTimer = globalThis.clearTimeout,
}) {
  const read = logReader(net, bucket, rpc, DEFAULT_MAX_BYTES);
  const entries = venues.filter(venue => venue.mapSample?.filters.length).map(venue => ({ ...venue, filterIndex: 0, sampledTo: [] }));
  let index = 0, running = false, timer, controller, pendingId, samplingId;
  const ready = () => running && !document?.hidden && entries.length > 0;
  function schedule() {
    if (ready()) timer = setTimer(sample, entries[index].mapSample.everyMs);
  }
  async function sample() {
    if (!ready()) return;
    const prioritized = pendingId != null;
    const entry = prioritized ? entries.find(({ id }) => id === pendingId) : entries[index];
    pendingId = undefined;
    const active = controller = new AbortController();
    samplingId = entry.id;
    const { filters, blocks, matches, arrivalKey } = entry.mapSample;
    try {
      const to = head();
      if (!validHead(to)) return;
      const from = Math.max(0, to - blocks + 1);
      // 每轮只提交一个过滤器，轮到同一场所时换用下一个。
      const logs = await read(filters[entry.filterIndex], from, to, active.signal);
      active.signal.throwIfAborted();
      const matched = matches ? logs.filter(matches) : logs;
      const since = entry.sampledTo[entry.filterIndex] ?? baseline?.();
      // 过滤器轮换时各自维护覆盖上界。重叠窗口只统计首次覆盖的日志。
      const fresh = since == null ? [] : matched.filter(log => {
        const block = Number(log.blockNumber);
        return !log.removed && Number.isSafeInteger(block) && block > since && block >= from && block <= to;
      });
      entry.sampledTo[entry.filterIndex] = Math.max(since ?? 0, to);
      publish(entry.id, { count: matched.length, delta: fresh.length, arrivals: arrivalKey ? new Set(fresh.map(arrivalKey).filter(Boolean)).size : 0,
        blocks: to - from + 1, from, to, at: now(), sampled: true }, fresh, matched);
    } catch {
      // 抽样失败时保留最近一次可用的地图读数。
    } finally {
      if (controller === active) {
        controller = samplingId = undefined;
        if (ready()) {
          entry.filterIndex = (entry.filterIndex + 1) % filters.length;
          if (!prioritized || entry === entries[index]) index = (index + 1) % entries.length;
          if (pendingId) void sample();
          else schedule();
        }
      }
    }
  }
  function pause() {
    clearTimer(timer);
    controller?.abort();
    controller = samplingId = pendingId = undefined;
  }
  function visibilityChanged() {
    pause();
    schedule();
  }
  return {
    prioritize(id) {
      if (!ready() || !validHead(head()) || samplingId === id || !entries.some(entry => entry.id === id)) return;
      pendingId = id;
      if (!controller) {
        clearTimer(timer);
        void sample();
      }
    },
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
