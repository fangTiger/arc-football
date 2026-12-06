import { rpc as readRpc } from '../chain/rpc.js';
import { latestCityQueryState } from '../city/bus.js';
import { getNetworkBucket } from '../city/budget.js';
import { MAX_BLOCKS, USDC_NATIVE_LOG } from '../config.js';

const hex = block => '0x' + block.toString(16);
const validHead = head => Number.isSafeInteger(head) && head > 0;
const logOrder = (a, b) => Number(a.blockNumber) - Number(b.blockNumber) || Number(a.logIndex) - Number(b.logIndex);

function logReader(net, bucket, rpc) {
  return async (filter, from, to, signal, metrics) => {
    if ([filter.address].flat().some(address => address?.toLowerCase() === USDC_NATIVE_LOG)) {
      throw new TypeError('场所查询不能使用原生 USDC 日志地址');
    }
    await bucket.acquire('venue');
    signal.throwIfAborted();
    if (metrics) metrics.requests++;
    const logs = await rpc(net.rpc, 'eth_getLogs',
      [{ ...filter, fromBlock: hex(from), toBlock: hex(to) }], undefined, metrics && (bytes => { metrics.bytes += bytes; }), undefined, signal);
    signal.throwIfAborted();
    if (!Array.isArray(logs)) throw new TypeError('场所日志响应无效');
    return logs;
  };
}

export function createLiveQuery({
  net, query, apply, now = Date.now,
  head = () => latestCityQueryState(net.key)?.head,
  level = () => latestCityQueryState(net.key)?.level,
  rpc = readRpc, bucket = getNetworkBucket(net.key),
  setTimeout: setTimer = globalThis.setTimeout, clearTimeout: clearTimer = globalThis.clearTimeout,
}) {
  const read = logReader(net, bucket, rpc);
  let controller, timer, cursor, pending, error;
  const metrics = { rounds: 0, requests: 0, bytes: 0 };

  async function poll(active) {
    try {
      const to = head();
      if (!validHead(to) || !query.filters.length) return;
      const from = cursor == null ? Math.max(0, to - MAX_BLOCKS + 1) : cursor + 1;
      if (from > to) return;
      const end = Math.min(to, from + MAX_BLOCKS - 1);
      metrics.rounds++;
      const logs = [];
      for (const filter of query.filters) logs.push(...await read(filter, from, end, active.signal, metrics));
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
        const event = await query.parse(log, context);
        if (event) events.push(event);
      }
      active.signal.throwIfAborted();
      apply(events, now());
      cursor = end;
      error = undefined;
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
      if (!active.signal.aborted) error = cause.message;
    } finally {
      if (controller === active) timer = setTimer(() => run(active), query.intervalMs * (level() >= 1 ? 2 : 1));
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

  return {
    start() {
      if (!controller) return run(controller = new AbortController());
    },
    stop() {
      controller?.abort();
      controller = undefined;
      clearTimer(timer);
    },
    status: () => ({ running: Boolean(controller), cursor, error, ...metrics }),
  };
}

export function createMapSampler({
  net, venues, publish, head, document = globalThis.document, now = Date.now,
  rpc = readRpc, bucket = getNetworkBucket(net.key),
  setTimeout: setTimer = globalThis.setTimeout, clearTimeout: clearTimer = globalThis.clearTimeout,
}) {
  const read = logReader(net, bucket, rpc);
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
