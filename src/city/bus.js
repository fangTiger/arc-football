import { setCityQueryState } from './query-state.js';
export { latestCityQueryState } from './query-state.js';
import { bus } from '../bus.js';
import '../world/rewind-source.js';
import { startBeatCache } from '../minigames/beat/session-cache.js';
import { BlockClock, parseLog, pickTop, RollingStats } from '../chain/parse.js';
import { rpc as readRpc } from '../chain/rpc.js';
import { CITY_BASELINE, MAX_BLOCKS, PICK, POLL_MS, RPC_TIMEOUT_MS, STATS_WINDOW_MS, TRANSFER_TOPIC, USDC } from '../config.js';
// 跨链查询从第二轮起，固定约每 12 秒一次，不随主轮询提速而加密。
const BRIDGE_EVERY = Math.max(1, Math.round(12000 / POLL_MS));
import { assemble } from './assemble.js';
import { createBackoff, getNetworkBucket } from './budget.js';
import { classify } from './classify.js';
import { updateHeat } from './heat.js';
import { buildBridgeFilter, buildL0Filter, REGISTRY } from './registry.js';

// 场所读取最近观察到的块号和降级等级。


const BRIDGE_MAX_BLOCKS = 60, MAX_PENDING_SUPPLY = 500;
const hexBlock = block => '0x' + block.toString(16);
const emptyEvents = () => ({ raw: [], compound: [] });
const copySettle = settle => settle && { ...settle, tradeIds: [...settle.tradeIds] };

function isPitchLog(log) {
  const address = log?.address, topic = log?.topics?.[0];
  return typeof address === 'string' && address.toLowerCase() === USDC
    && typeof topic === 'string' && topic.toLowerCase() === TRANSFER_TOPIC;
}

/** 按调用方提供的日志与时间推进两个独立的事件通路。 */
export function createCityCore(net, { registry = REGISTRY[net.key] } = {}) {
  const pitchSeen = new Set(), citySeen = new Set();
  const counts = Object.fromEntries(Object.keys(CITY_BASELINE).map(kind => [kind, 0]));
  let pending = [];
  const dropped = { unknown: 0, invalid: 0, zero: 0, messagesOnly: 0, nonUsdc: 0 };
  let heatState = null, heat = {}, lastSettle = null;

  function ingest(logs, now, bridgeCursor) {
    const batch = Array.isArray(logs) ? logs : [];
    const evs = batch.filter(isPitchLog)
      .map(l => parseLog(l, now))
      .filter(e => e && !pitchSeen.has(e.id));
    for (const e of evs) pitchSeen.add(e.id);
    if (pitchSeen.size > 5000) {
      const recent = [...pitchSeen].slice(-2000);
      pitchSeen.clear();
      for (const id of recent) pitchSeen.add(id);
    }
    const picked = pickTop(evs, PICK), pickedIds = new Set(picked.map(e => e.id));
    const transfers = evs.map(e => ({ ...e, onPitch: pickedIds.has(e.id) }));

    const raw = [];
    for (const log of batch) {
      const event = classify(log, registry, dropped);
      if (!event || citySeen.has(event.id)) continue;
      citySeen.add(event.id);
      raw.push(event);
    }
    const assembled = assemble(raw, lastSettle, { pending, dropped });
    const compound = assembled.events;
    if (assembled.lastSettle !== lastSettle) lastSettle = copySettle(assembled.lastSettle);
    if (bridgeCursor !== undefined) {
      const previous = pending;
      const waiting = [];
      for (const event of previous) {
        const resolved = assembled.resolved.get(event.id);
        if (resolved || event.block <= bridgeCursor) {
          const { hash, idx } = event;
          compound.push({ kind: 'supply.reason', block: event.block, ref: { tx: hash, logIndex: idx },
            ...(resolved ?? { reason: 'other', evidence: [] }) });
        } else waiting.push(event);
      }
      for (const event of compound) {
        if (event.payload?.reason !== 'pending') continue;
        if (bridgeCursor === null || event.block <= bridgeCursor) {
          event.payload.reason = 'other';
        } else waiting.push(event);
      }
      pending = waiting.sort((a, b) => a.block - b.block || a.idx - b.idx).slice(-MAX_PENDING_SUPPLY);
    }
    // 缺少区块时间时，回放沿用原轮询的观测时刻。
    for (const event of compound) event.seenAt = now;
    const events = [...raw, ...compound.filter(event => event.kind !== 'supply.reason')];
    for (const { kind } of events) counts[kind] = (counts[kind] ?? 0) + 1;
    ({ state: heatState, heat } = updateHeat(heatState, events, now));
    return { transfers, picked, cityEvents: { raw, compound }, heat };
  }

  return {
    ingest,
    get state() { return { counts: { ...counts }, dropped: { ...dropped }, heat, lastSettle: copySettle(lastSettle) }; },
  };
}

const logOrder = (a, b) => Number(a?.blockNumber) - Number(b?.blockNumber) || Number(a?.logIndex) - Number(b?.logIndex);

/** 串行读取区块和日志，同一网络的主轮询与收据共用预算。 */
export function createCityBus(net, {
  rpc = readRpc,
  now = Date.now,
  random = Math.random,
  setTimeout: setTimer = globalThis.setTimeout,
  clearTimeout: clearTimer = globalThis.clearTimeout,
  document = globalThis.document,
  emit = bus.emit,
  registry = REGISTRY[net.key],
  bucket = getNetworkBucket(net.key, { now, wait: ms => new Promise(resolve => setTimer(resolve, ms)) }),
} = {}) {
  const st = { lastBlock: 0, head: 0, rpcOk: true, inFlight: false, skipped: 0, lastPollCount: 0, totalRead: 0, totalShown: 0, error: '' };
  const stats = new RollingStats(STATS_WINDOW_MS), clock = new BlockClock();
  const core = createCityCore(net, { registry });
  const filters = buildL0Filter(net, registry);
  const bridgeFilter = buildBridgeFilter(net, registry);
  const bridge = { polls: 0, bytes: 0, logs: 0 };
  let bridgeCursor = null, skippedBridgeBlocks = 0;
  const backoff = createBackoff({ now, random });
  let timer, running = false, resumePending = false;
  let interval = backoff.interval(document?.hidden), skippedBlocks = 0;
  const eventWindow = [];
  let lastPoll = { logs: 0, bytes: 0, ms: 0 }, totalBytes = 0, totalLogs = 0, rounds = 0;

  function status() {
    return { ...st, net, blockTime: clock.seconds(), window: stats.snapshot(now()) };
  }

  function cityStatus() {
    const { counts, dropped, heat, lastSettle } = core.state;
    return {
      level: backoff.level, interval, lastPoll: { ...lastPoll }, avgBytes: rounds ? totalBytes / rounds : 0,
      // 每条日志平均字节：链上忙时每轮字节会随日志数上升，用它判断是否多读了无关数据。
      bytesPerLog: totalLogs ? totalBytes / totalLogs : 0,
      counts, dropped, heat, skippedBlocks, lastSettle, bridge: { ...bridge }, skippedBridgeBlocks,
      windowEvents: eventWindow.reduce((sum, entry) => sum + entry.count, 0),
    };
  }

  function cancelTimer() {
    if (timer === undefined) return;
    clearTimer(timer);
    timer = undefined;
  }

  function schedule() {
    cancelTimer();
    timer = setTimer(poll, interval);
  }

  function visibilityChanged() {
    interval = backoff.interval(document.hidden);
    cancelTimer();
    resumePending = !document.hidden && st.inFlight;
    if (st.inFlight) return;
    if (document.hidden) schedule();
    else void poll();
  }

  async function poll() {
    if (st.inFlight) { st.skipped++; return; }
    cancelTimer();
    st.inFlight = true;
    const startedAt = now();
    let bytes = 0;
    const logs = [];
    const request = (method, params) => rpc(net.rpc, method, params, RPC_TIMEOUT_MS, n => { bytes += n; });
    let cityEvents = emptyEvents(), heat, reading = false;
    const ranges = {};
    try {
      await bucket.acquire('L0');
      reading = true;
      const quantity = await request('eth_blockNumber', []);
      const head = typeof quantity === 'string' && /^0x[0-9a-f]+$/i.test(quantity) ? Number(quantity) : NaN;
      if (!Number.isSafeInteger(head)) throw new TypeError('主轮询区块高度无效');
      clock.observe(head, now());
      st.head = head;
      setCityQueryState(net.key, { head, level: backoff.level, blockSeconds: clock.seconds() });
      const nextBlock = st.lastBlock ? st.lastBlock + 1 : Math.max(0, head - 10);
      if (bridgeFilter && bridgeCursor === null) bridgeCursor = nextBlock - 1;
      const from = Math.max(nextBlock, head - MAX_BLOCKS + 1);
      if (head >= from) {
        const fromBlock = hexBlock(from), toBlock = hexBlock(head);
        for (const filter of filters) {
          const part = await request('eth_getLogs', [{ ...filter, fromBlock, toBlock }]);
          if (Array.isArray(part)) for (const log of part) logs.push(log);
        }
      }
      let bridgeLogs = [], bridgeError, bridgeAdvanced = false;
      if (bridgeFilter && rounds % BRIDGE_EVERY === 1 % BRIDGE_EVERY && head > bridgeCursor) {
        const bridgeFrom = Math.max(bridgeCursor + 1, head - BRIDGE_MAX_BLOCKS + 1);
        try {
          await bucket.acquire('L0');
          bridge.polls++;
          const part = await rpc(net.rpc, 'eth_getLogs', [{
            ...bridgeFilter, fromBlock: hexBlock(bridgeFrom), toBlock: hexBlock(head),
          }], RPC_TIMEOUT_MS, n => { bridge.bytes += n; });
          if (!Array.isArray(part)) throw new TypeError('跨链日志响应无效');
          bridgeLogs = part;
          bridge.logs += part.length;
          skippedBridgeBlocks += bridgeFrom - bridgeCursor - 1;
          bridgeCursor = head;
          ranges.bridge = { from: bridgeFrom, to: head };
          bridgeAdvanced = true;
        } catch (error) {
          bridgeError = error;
        }
      }
      backoff.record(bridgeError);
      reading = false;
      // 先提交已成功的首批日志，跨链失败只保留跨链游标。
      if (head >= from || bridgeAdvanced) {
        const batch = logs.concat(bridgeLogs);
        if (filters.length > 1 || bridgeLogs.length) batch.sort(logOrder);
        const round = core.ingest(batch, now(), bridgeCursor);
        ({ cityEvents, heat } = round);
        if (head >= from) {
          const { transfers, picked } = round;
          st.lastPollCount = transfers.length;
          st.totalRead += transfers.length;
          stats.add(transfers.map(({ amount, seenAt }) => ({ amount, seenAt })));
          st.totalShown += picked.length;
          emit('transfers', transfers);
          if (picked.length) emit('picked', picked);
          st.lastBlock = head;
          ranges.primary = { from, to: head };
          skippedBlocks += from - nextBlock;
        }
      }
      if (bridgeError) throw bridgeError;
      st.rpcOk = true;
      st.error = '';
    } catch (error) {
      st.rpcOk = false;
      st.error = error.message;
      if (reading) backoff.record(error);
      console.warn('读取链上数据失败：', error.message);
    } finally {
      const finishedAt = now();
      heat ??= core.ingest([], finishedAt).heat;
      lastPoll = { logs: logs.length, bytes, ms: finishedAt - startedAt };
      totalBytes += bytes;
      totalLogs += logs.length;
      rounds++;
      interval = backoff.interval(document?.hidden);
      if (st.head) setCityQueryState(net.key, { head: st.head, level: backoff.level, blockSeconds: clock.seconds() });
      st.inFlight = false;
      while (eventWindow.length && finishedAt - eventWindow[0].at >= STATS_WINDOW_MS) eventWindow.shift();
      const count = cityEvents.raw.length;
      if (count) eventWindow.push({ at: finishedAt, count });
      emit('feed:status', status());
      // city:events 为 { raw: 原始事件数组, compound: 复合事件数组 }。
      // supply.reason 含原事件区块、引用和更新原因，其他复合事件带链上出处和载荷。
      // city:heat 按 kind 给出 { rate, baseline, ratio, lastAt }，时间为毫秒。
      // city:status 使用 D8 的状态快照，interval 为毫秒，bytes 为已解码响应的 UTF-8 字节数。
      emit('city:events', { ...cityEvents, ranges });
      emit('city:heat', heat);
      emit('city:status', cityStatus());
      if (running) {
        if (resumePending) {
          resumePending = false;
          void poll();
        } else if (!st.inFlight) {
          schedule();
        }
      }
    }
  }

  return {
    start() {
      if (running) return;
      // 订阅必须早于首轮轮询，测试注入的私有总线无需更新页面缓存。
      if (emit === bus.emit && net.key === 'mainnet') startBeatCache();
      running = true;
      document?.addEventListener('visibilitychange', visibilityChanged);
      return poll();
    },
    stop() {
      running = false;
      resumePending = false;
      cancelTimer();
      document?.removeEventListener('visibilitychange', visibilityChanged);
    },
    poll, status, state: st, cityStatus,
  };
}
