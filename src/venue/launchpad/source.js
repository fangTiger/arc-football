import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { latestCityQueryState } from '../../city/query-state.js';
import { HOUR_MS } from '../hourly.js';
import { blockTimeAt } from '../session.js';
import { HANDOFF_TOPICS, LAUNCH_FILTER, parseHandoff, parseLaunch, quantity } from './filters.js';
import { launchpadInitial, launchpadSummary, localMidnight, reduceLaunchpad } from './rules.js';

export const LAUNCH_BUDGET = { maxRequests: 20, maxBytes: 200_000 };
export const TRANSFER_BUDGET = { maxRequests: Infinity, maxBytes: 300_000 };
export const PAGE_BLOCKS = 9000;
const interval = 15_000;
const addressBatch = 24;
const transferWindow = 160;
const hex = block => '0x' + block.toString(16);

function pause(ms, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    function abort() { clearTimeout(timer); reject(signal.reason); }
    signal.addEventListener('abort', abort, { once: true });
  });
}

export function createBudgetReader({ net, signal, limits, rpc = readRpc, bucket = getNetworkBucket(net.key),
  priority = 'backfill', gapMs = 180 }) {
  const usage = { requests: 0, bytes: 0 };
  let nextAt = 0;
  return {
    usage,
    get available() { return usage.bytes < limits.maxBytes && usage.requests < limits.maxRequests; },
    async read(method, params, maxResponse = Infinity) {
      signal.throwIfAborted();
      if (!this.available) throw new RangeError('发射台读取达到预算上限');
      const wait = nextAt - performance.now();
      if (wait > 0) await pause(wait, signal);
      await bucket.acquire(priority, signal);
      signal.throwIfAborted();
      // 并发详情读取也须在预留请求额度后才能发送。
      if (!this.available) throw new RangeError('发射台读取达到预算上限');
      const limit = Math.min(maxResponse, limits.maxBytes - usage.bytes);
      nextAt = performance.now() + gapMs;
      usage.requests++;
      try {
        const result = await rpc(net.rpc, method, params, undefined, bytes => { usage.bytes += Math.min(bytes, limit); },
          limit, signal, { singleAttempt: true });
        signal.throwIfAborted();
        return result;
      } catch (error) {
        if (error.code === RPC_RESPONSE_LIMIT) usage.bytes += limit;
        throw error;
      }
    },
  };
}

const blockRate = seconds => Number.isFinite(seconds) && seconds > 0 ? seconds : .49;
const blockBefore = (head, duration, seconds) => Math.max(0, head - Math.ceil(duration / (seconds * 1000)));
async function logs(reader, filter, from, to, maxResponse) {
  const entries = await reader.read('eth_getLogs', [{ ...filter, fromBlock: hex(from), toBlock: hex(to) }], maxResponse);
  if (!Array.isArray(entries)) throw new TypeError('发射台日志响应无效');
  return entries;
}

export function configureLaunchpad(net) {
  return {
    snapshot: true,
    rules: { initialState: launchpadInitial, reduce: reduceLaunchpad },
    period: { lengthMs: HOUR_MS, refreshMs: 15_000, paintOnRefresh: true,
      snapshot: (bounds, state) => launchpadSummary(state, bounds.end).today },
    liveQuery: {
      filters: [LAUNCH_FILTER], intervalMs: interval, fixedInterval: true, maxWindowBlocks: 120,
      retryOversized: true, catchUpOnBackfillError: false, blockTimestamps: true, parse: parseLaunch,
    },
    async backfill(_, _retained, { now, fromBlock, progress, signal, head, blockSeconds, previous }) {
      const reader = createBudgetReader({ net, signal, limits: LAUNCH_BUDGET });
      const seconds = blockRate(blockSeconds), midnight = localMidnight(now);
      const times = new Map();
      const events = [];
      let oldest, since, target, endBlock, error, complete = false, estimated = false, crossedMidnight = false;
      const status = stage => ({ ...reader.usage, events: events.splice(0), head, endBlock, blockSeconds: seconds,
        coveredFromBlock: oldest, historyFromBlock: oldest, midnight, since, stage, estimated, error, truncated: stage === 'partial' });
      const estimate = block => Math.round(blockTimeAt(block, head, now, seconds));
      async function timestamp(block) {
        if (!times.has(block)) {
          const header = await reader.read('eth_getBlockByNumber', [hex(block), false]);
          const at = quantity(header?.timestamp) * 1000;
          if (!Number.isSafeInteger(at)) throw new TypeError('发射台区块时间无效');
          times.set(block, at);
        }
        return times.get(block);
      }
      async function page(from, to) {
        const entries = await logs(reader, LAUNCH_FILTER, from, to);
        for (const log of entries) {
          const block = quantity(log?.blockNumber);
          if (block < from || block > to) continue;
          const event = parseLaunch(log, { now: estimate(block), animate: false });
          if (!event) continue;
          if (log.blockTimestamp == null) {
            try { event.at = await timestamp(block); }
            catch (failure) {
              signal.throwIfAborted();
              if (failure.code !== RPC_RESPONSE_LIMIT && reader.available) throw failure;
              estimated = true;
              event.timeEstimated = true;
            }
          } else times.set(block, event.at);
          if (!event.timeEstimated && event.at <= midnight) crossedMidnight = true;
          events.push(event);
        }
        oldest = from;
        since = times.get(from) ?? estimate(from);
      }

      try {
        if (head == null) head = quantity(await reader.read('eth_blockNumber', []));
        if (!Number.isSafeInteger(head) || head < 0) throw new TypeError('发射台区块高度无效');
        endBlock = head;
        const hour = blockBefore(head, HOUR_MS, seconds);
        const known = previous?.midnight === midnight && !previous.estimated && previous.historyFromBlock != null && fromBlock != null;
        const recent = known ? Math.max(hour, fromBlock) : hour;
        for (let to = head; to >= recent;) {
          await page(Math.max(recent, to - PAGE_BLOCKS + 1), to);
          to = oldest - 1;
          if (to >= recent) progress(status('reading'));
        }
        if (known && fromBlock >= hour) {
          oldest = previous.historyFromBlock;
          since = previous.since;
          estimated ||= previous.estimated;
          complete = previous.stage === 'complete';
        }
        progress(status('reading'));

        // 先按平均块时定位午夜，再用最老的区块时间核实覆盖。
        target = blockBefore(head, now - midnight, seconds);
        while (reader.available && !complete && oldest != null) {
          if (oldest === 0 || crossedMidnight) { complete = true; break; }
          if (oldest <= target || since <= midnight) {
            const at = await timestamp(oldest);
            if (at <= midnight) { complete = true; break; }
            target = Math.min(oldest - 1, blockBefore(oldest, at - midnight, seconds));
          }
          await page(Math.max(0, target, oldest - PAGE_BLOCKS), oldest - 1);
          if (oldest > target) progress(status('reading'));
        }
      } catch (failure) {
        signal.throwIfAborted();
        if (failure.code !== RPC_RESPONSE_LIMIT && reader.available) error = failure.message;
      }
      complete ||= oldest === 0 || crossedMidnight;
      if (complete) since = midnight;
      return status(complete && !estimated ? 'complete' : 'partial');
    },
  };
}

export function createTransferReader(net, apply, changed, readerOptions) {
  let visit;
  const cursors = new Map(), timestamps = new Map();
  let metrics = { requests: 0, bytes: 0, partial: false };

  async function blockTimestamp(reader, block) {
    if (timestamps.has(block)) return timestamps.get(block);
    const header = await reader.read('eth_getBlockByNumber', [hex(block), false], 24_000);
    const at = quantity(header?.timestamp) * 1000;
    if (!Number.isSafeInteger(at)) throw new TypeError('转手区块时间无效');
    if (timestamps.size >= 1024) timestamps.delete(timestamps.keys().next().value);
    timestamps.set(block, at);
    return at;
  }

  async function hourStart(active, head, now, seconds, from) {
    try {
      const cutoff = now - HOUR_MS;
      const headTime = await blockTimestamp(active.history, head);
      if (headTime < cutoff) return head + 1;
      let block = blockBefore(head, headTime - cutoff, seconds);
      // 用确切区块时间校正左边界，筛选时再用每笔日志的区块时间。
      for (let i = 0; block > 0 && i < 3; i++) {
        const at = await blockTimestamp(active.history, block);
        const measured = (headTime - at) / (head - block) / 1000;
        if (at <= cutoff && (cutoff - at < 30_000 || i === 2)) return block;
        const rate = measured > 0 ? measured : seconds;
        const next = blockBefore(head, headTime - cutoff + 1000, rate);
        block = at > cutoff ? Math.min(block - 1, next) : next;
      }
      if (block === 0) return block;
    } catch {
      active.signal.throwIfAborted();
    }
    active.estimated = true;
    return from;
  }

  async function poll(active) {
    if (active.signal.aborted) return;
    try {
      const chain = latestCityQueryState(net.key);
      const now = Date.now(), midnight = localMidnight(now), seconds = blockRate(chain?.blockSeconds);
      const tokens = [...active.launches.values()].filter(row => row.at >= midnight);
      let head = chain?.head;
      // 直接进场时，城市总线可能还未开始轮询。
      if (tokens.length && !Number.isSafeInteger(head) && active.history.available) {
        head = quantity(await active.history.read('eth_blockNumber', [], 1000));
      }
      if (!Number.isSafeInteger(head)) return;
      const today = new Set(tokens.map(row => row.address));
      for (const addresses of [cursors, active.cursors, active.gaps, active.coverage, active.liveAddresses]) {
        for (const address of addresses.keys()) if (!today.has(address)) addresses.delete(address);
      }
      let hour = blockBefore(head, HOUR_MS, seconds);
      const launchedThisHour = row => !row.timeEstimated && row.at >= now - HOUR_MS;
      // 最近上线的代币已有确切的起始区块，可以立即读其转手。
      if (tokens.some(row => !launchedThisHour(row) && !active.cursors.has(row.address)
          && !active.liveAddresses.has(row.address) && (cursors.get(row.address) ?? -1) < head)) {
        hour = await hourStart(active, head, now, seconds, hour);
      }
      const history = [], live = [];
      for (const row of tokens) {
        const cursor = active.cursors.get(row.address) ?? cursors.get(row.address) ?? -1;
        const from = Math.max(launchedThisHour(row) ? row.block : hour, row.block, cursor + 1);
        if (from > head) continue;
        const entry = { address: row.address, from };
        (active.cursors.has(row.address) || active.liveAddresses.has(row.address) ? live : history).push(entry);
      }

      const at = block => Math.round(blockTimeAt(block, head, now, seconds));
      async function readGroups(group, reader, backfilling) {
        const groups = [];
        for (let i = 0; i < group.length; i += addressBatch) {
          const starts = new Map(group.slice(i, i + addressBatch).map(({ address, from }) => [address, from]));
          groups.push({ starts, first: Math.min(...starts.values()), to: head,
            width: backfilling ? transferWindow : PAGE_BLOCKS, estimated: false });
        }

        // 各地址组轮流从链头往后读，避免一组用尽预算后其它组连首窗都没读到。
        for (let queue = groups; queue.length;) {
          const next = [];
          for (const batch of queue) {
            const { starts, to } = batch;
            const from = Math.max(batch.first, to - batch.width + 1);
            let entries;
            try {
              entries = await logs(reader, { address: [...starts.keys()], topics: HANDOFF_TOPICS }, from, to,
                backfilling ? undefined : 60_000);
            } catch (error) {
              active.signal.throwIfAborted();
              if (!backfilling && error.code === RPC_RESPONSE_LIMIT && to > from) {
                batch.width = Math.max(1, Math.floor((to - from + 1) / 2));
                next.push(batch);
                continue;
              }
              const exhausted = !reader.available || error.code === RPC_RESPONSE_LIMIT;
              for (const address of starts.keys()) {
                if (to < head) active.coverage.set(address, at(to + 1));
                if (exhausted) {
                  if (backfilling) active.limited = true;
                  active.gaps.add(address);
                  active.cursors.set(address, head);
                  cursors.delete(address);
                }
              }
              continue;
            }
            const rows = [];
            for (const log of entries) {
              const block = quantity(log?.blockNumber);
              if (block < from || block > to) continue;
              const row = parseHandoff(log, { now: at(block) });
              if (!row || !(row.block >= starts.get(row.address))) continue;
              if (log.blockTimestamp == null) {
                try { row.at = await blockTimestamp(reader, row.block); }
                catch {
                  active.signal.throwIfAborted();
                  batch.estimated = active.estimated = true;
                }
              }
              rows.push(row);
            }
            batch.to = from - 1;
            if (from > batch.first) {
              next.push(batch);
              if (backfilling) for (const address of starts.keys()) active.coverage.set(address, at(from));
            } else for (const [address, start] of starts) {
              if (batch.estimated) active.gaps.add(address);
              active.cursors.set(address, head);
              if (!active.gaps.has(address)) {
                cursors.set(address, head);
                active.coverage.set(address, -Infinity);
              } else if (!active.coverage.has(address)) active.coverage.set(address, at(start));
            }
            apply(rows);
          }
          if (backfilling) changed();
          queue = next;
        }
      }
      await readGroups(live, active.live, false);
      active.reading = history.length > 0;
      await readGroups(history, active.history, true);
    } finally {
      if (!active.signal.aborted) {
        active.reading = false;
        metrics = { ...active.history.usage, tracked: active.cursors.size, live: { ...active.live.usage } };
        changed();
      }
    }
  }
  function tick(active) {
    return poll(active).catch(() => { /* 离场中止当前批次。 */ }).finally(() => {
      if (!active.signal.aborted) active.timer = setTimeout(() => tick(active), interval);
    });
  }
  return {
    start(signal) {
      const active = visit = { signal, launches: new Map(), cursors: new Map(), gaps: new Set(), coverage: new Map(), liveAddresses: new Set(),
        history: createBudgetReader({ ...readerOptions, net, signal, limits: TRANSFER_BUDGET }),
        live: createBudgetReader({ ...readerOptions, net, signal, limits: { maxBytes: Infinity, maxRequests: Infinity }, priority: 'venue' }) };
      metrics = { requests: 0, bytes: 0, partial: false };
      signal.addEventListener('abort', () => { clearTimeout(active.timer); }, { once: true });
    },
    update(launches, actions) {
      if (!visit || visit.signal.aborted) return;
      visit.launches = launches;
      for (const action of actions) visit.liveAddresses.add(action.address);
      if (launches.size && !visit.started) { visit.started = true; return tick(visit); }
    },
    stats() {
      if (!visit) return metrics;
      const now = Date.now(), midnight = localMidnight(now);
      const tokens = [...visit.launches.values()].filter(row => row.at >= midnight);
      const pending = tokens.some(row => !visit.coverage.has(row.address) && !cursors.has(row.address));
      const boundary = Math.max(-Infinity, ...tokens.map(row => visit.coverage.get(row.address) ?? -Infinity));
      const coverSince = boundary > now - HOUR_MS ? boundary : undefined;
      return { ...metrics, ...visit.history.usage, pending, coverSince, reading: !!visit.reading, limited: !!visit.limited,
        partial: pending || coverSince != null || !!visit.estimated };
    },
  };
}
