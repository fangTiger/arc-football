import { bus } from '../bus.js';
import { BlockClock, parseLog, pickTop, RollingStats } from '../chain/parse.js';
import { rpc as readRpc } from '../chain/rpc.js';
import { CITY_BASELINE, MAX_BLOCKS, PICK, RPC_TIMEOUT_MS, STATS_WINDOW_MS, TRANSFER_TOPIC, USDC } from '../config.js';
import { assemble } from './assemble.js';
import { createBackoff, getNetworkBucket } from './budget.js';
import { classify } from './classify.js';
import { updateHeat } from './heat.js';
import { buildL0Filter, REGISTRY } from './registry.js';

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
  const dropped = { unknown: 0, invalid: 0, zero: 0 };
  let heatState = null, heat = {}, lastSettle = null;

  function ingest(logs, now) {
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
    const assembled = assemble(raw, lastSettle);
    const compound = assembled.events;
    if (assembled.lastSettle !== lastSettle) lastSettle = copySettle(assembled.lastSettle);
    const events = [...raw, ...compound];
    for (const { kind } of events) counts[kind] += 1;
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
      counts, dropped, heat, skippedBlocks, lastSettle,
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
    try {
      await bucket.acquire('L0');
      reading = true;
      const head = parseInt(await request('eth_blockNumber', []), 16);
      clock.observe(head, now());
      st.head = head;
      const nextBlock = st.lastBlock ? st.lastBlock + 1 : head - 10;
      const from = Math.max(nextBlock, head - MAX_BLOCKS + 1);
      if (head >= from) {
        const fromBlock = '0x' + from.toString(16), toBlock = '0x' + head.toString(16);
        for (const filter of filters) {
          const part = await request('eth_getLogs', [{ ...filter, fromBlock, toBlock }]);
          if (Array.isArray(part)) for (const log of part) logs.push(log);
        }
      }
      reading = false;
      backoff.record();
      if (head >= from) {
        // 多条查询的结果按链上顺序拼回去，保持挑选和广播的顺序。
        if (filters.length > 1) logs.sort(logOrder);
        const round = core.ingest(logs, now());
        ({ cityEvents, heat } = round);
        const { transfers, picked } = round;
        st.lastPollCount = transfers.length;
        st.totalRead += transfers.length;
        stats.add(transfers.map(({ amount, seenAt }) => ({ amount, seenAt })));
        st.totalShown += picked.length;
        emit('transfers', transfers);
        if (picked.length) emit('picked', picked);
        st.lastBlock = head;
        skippedBlocks += from - nextBlock;
      }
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
      st.inFlight = false;
      while (eventWindow.length && finishedAt - eventWindow[0].at >= STATS_WINDOW_MS) eventWindow.shift();
      const count = cityEvents.raw.length + cityEvents.compound.length;
      if (count) eventWindow.push({ at: finishedAt, count });
      emit('feed:status', status());
      // city:events 为 { raw: 原始事件数组, compound: 复合事件数组 }。
      // 两种事件均为 { kind, id, hash, block, idx, address, payload }，金额原值与成交 ID 可含 BigInt。
      // city:heat 按 kind 给出 { rate, baseline, ratio, lastAt }，时间为毫秒。
      // city:status 使用 D8 的状态快照，interval 为毫秒，bytes 为已解码响应的 UTF-8 字节数。
      emit('city:events', cityEvents);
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
