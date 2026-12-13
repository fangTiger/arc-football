import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../../chain/rpc.js';
import { MAX_BLOCKS } from '../../config.js';
import { getNetworkBucket } from '../../city/budget.js';
import { latestCityQueryState } from '../../city/query-state.js';
import { createBackfill } from '../../venue/backfill.js';
import { createLiveQuery } from '../../venue/live-query.js';
import { POST_BACKFILL_BUDGET } from '../../venue/post/config.js';
import { POST_FILTER } from '../../venue/post/filters.js';
import { letterScale } from '../../venue/post/letter.js';
import { MAILBAGS, parsePost } from '../../venue/post/rules.js';

const LIVE_MS = 12_000;
const WINDOW_MS = POST_BACKFILL_BUDGET.minutes * 60_000;
const CACHE_MAX_AGE_MS = 180_000;
const categories = new Set(['pos', 'epos', 'atm', 'bank', 'push', 'ramp', 'other']);
const tiers = new Map([0n, 20n, 200n].map((amount, i) => [letterScale(amount * 10n ** 18n), ['small', 'medium', 'large'][i]]));

function project(event, live) {
  if (!event || (event.kind !== 'in' && event.kind !== 'out') || !Number.isFinite(event.at)) return;
  return {
    bag: MAILBAGS.includes(event.bag) ? event.bag : 'other',
    category: categories.has(event.category) ? event.category : 'other',
    kind: event.kind, tier: tiers.get(letterScale(event.amount ?? 0n)), at: event.at, live,
  };
}

function dataSummary(letters, looped = false) {
  let real = 0, sinceMs = null, untilMs = null;
  for (const { at } of letters) {
    real++;
    sinceMs = Math.min(sinceMs ?? at, at);
    untilMs = Math.max(untilMs ?? at, at);
  }
  return { real, sinceMs, untilMs, looped };
}

export function scheduleReplay(letters, spacing = 1400) {
  const ordered = [...letters].sort((a, b) => a.at - b.at);
  const entries = ordered.map((letter, index) => ({ atMs: index * spacing, letter }));
  return { entries, summary: dataSummary(ordered) };
}

export function createLetterQueue(entries) {
  let index = 0;
  const priority = [];
  const used = new Set();
  // 每次走完整轮，实时来信插队时不改变回放顺序。
  const next = () => entries.length ? entries[index % entries.length].letter : undefined;
  return {
    summary: () => ({ ...dataSummary(used, index > entries.length), replayCount: entries.length }),
    addLive: batch => { for (const letter of batch) priority.push(letter); },
    peek: () => priority[0] ?? next(),
    take() {
      const live = priority.length > 0;
      const letter = live ? priority.shift() : next();
      if (letter) {
        if (!live) index++;
        used.add(letter);
      }
      return letter;
    },
  };
}

export function createSorterFeed({ net, signal, budget }, {
  rpc = readRpc, backfill, liveQuery = createLiveQuery, now = Date.now,
  readCache = () => undefined, queryState = latestCityQueryState,
  setTimeout: setTimer = globalThis.setTimeout, clearTimeout: clearTimer = globalThis.clearTimeout,
} = {}) {
  const mainnet = net?.key === 'mainnet';
  let query, timer, started = false, cursor, requests = 0, bytes = 0;
  let cached = false, standalone;
  const letters = [];
  const seen = new Set();
  const bucket = budget ?? (mainnet && getNetworkBucket(net.key));

  async function trackedRpc(url, method, params, timeout, count, limit, activeSignal, routing) {
    activeSignal.throwIfAborted();
    requests++;
    try {
      return await rpc(url, method, params, timeout, n => { bytes += n; count?.(n); }, limit, activeSignal, { ...routing, singleAttempt: true });
    } catch (error) {
      if (error.code === RPC_RESPONSE_LIMIT && limit != null) bytes += limit;
      throw error;
    }
  }

  function accept(event, live, begin, end) {
    const letter = project(event, live);
    if (!letter || letter.at < begin || letter.at > end) return;
    // 区块内的日志序号只在数据层去重，界面只拿到裁剪后的信件。
    const key = event.block != null && event.ref?.logIndex != null ? event.block + ':' + event.ref.logIndex : null;
    if (key != null && seen.has(key)) return;
    if (key != null) seen.add(key);
    if (!live) letters.push(letter);
    return letter;
  }

  async function load() {
    signal.throwIfAborted();
    if (!mainnet) return scheduleReplay([]);
    const end = now(), begin = end - WINDOW_MS;
    const cache = readCache(net.key);
    const { head, blockSeconds } = queryState(net.key) ?? {};
    cursor = head ?? cache?.cursor;
    const recent = cache?.letters ?? [];
    cached = Number.isFinite(cache?.sinceMs) && cache.sinceMs <= begin
      && Number.isSafeInteger(cache.cursor) && cache.untilMs >= end - CACHE_MAX_AGE_MS;
    for (const event of recent) accept(event, false, begin, end);
    if (cached) {
      // 用最近一次成功读取的游标接续实时查询，补上开局时尚未查到的链尾。
      cursor = cache.cursor;
    } else {
      const read = backfill ?? createBackfill({ rpc: trackedRpc, bucket: () => bucket });
      try {
        const result = await read({ net, ...POST_FILTER, ...POST_BACKFILL_BUDGET,
          signal, now: end, head, blockSeconds, includeHead: true, gateAllRequests: true, strictMaxRequests: true });
        signal.throwIfAborted();
        cursor = result.endBlock ?? result.head ?? cursor;
        for (const log of result.logs) accept(parsePost(log, end), false, begin, end);
      } catch {
        // 回填失败时仍可使用本会话已读取的信件，并在局中继续尝试实时读取。
        signal.throwIfAborted();
      }
    }
    return scheduleReplay(letters);
  }

  function stop() {
    clearTimer(timer);
    if (started) {
      // 已结算的局停止查询，重开沿用成功读取的最后区块与同一份开局样本。
      cursor = query?.status().cursor ?? cursor;
      cached = false;
      started = false;
    }
    standalone?.abort();
    standalone = undefined;
    query?.stop();
    query = undefined;
    signal.removeEventListener('abort', stop);
  }

  // 独立标签没有城市行情循环提供链头。读链头也占一个时隙，下一轮才读取日志。
  function startStandalone(apply) {
    const active = standalone = new AbortController();
    const read = (method, params) => trackedRpc(net.rpc, method, params, undefined, undefined, 36_000, active.signal);
    let head = cursor, width = MAX_BLOCKS;
    async function poll() {
      let end;
      try {
        if (globalThis.document?.hidden) return;
        await bucket.acquire('venue', active.signal);
        if (head == null || cursor == null || cursor >= head) {
          const next = Number(await read('eth_blockNumber', []));
          active.signal.throwIfAborted();
          if (!Number.isSafeInteger(next) || next <= 0) return;
          head = next;
          cursor ??= Math.max(0, head - MAX_BLOCKS);
        } else {
          end = Math.min(head, cursor + width);
          const hex = n => '0x' + n.toString(16);
          const logs = await read('eth_getLogs', [{ ...POST_FILTER, fromBlock: hex(cursor + 1), toBlock: hex(end) }]);
          active.signal.throwIfAborted();
          const at = now();
          apply(logs.map(log => parsePost(log, at)), at);
          cursor = end;
          width = Math.min(MAX_BLOCKS, width * 2);
        }
      } catch (error) {
        if (error.code === RPC_RESPONSE_LIMIT && end !== undefined) {
          if (end === cursor + 1) cursor = end;
          else width = Math.max(1, Math.floor((end - cursor) / 2));
        }
      } finally {
        if (!active.signal.aborted) timer = setTimer(poll, LIVE_MS);
      }
    }
    timer = setTimer(poll, LIVE_MS);
  }

  function start(onLetters) {
    if (!mainnet || started || signal.aborted) return;
    started = true;
    signal.addEventListener('abort', stop, { once: true });
    function apply(events, at) {
      if (signal.aborted) return;
      const batch = events.map(event => accept(event, true, at - WINDOW_MS, at)).filter(Boolean);
      if (batch.length) onLetters(batch);
    }
    if (queryState(net.key)?.head == null) return startStandalone(apply);
    query = liveQuery({
      net, now, rpc: trackedRpc, bucket, setTimeout: setTimer, clearTimeout: clearTimer,
      head: () => queryState(net.key)?.head, level: () => queryState(net.key)?.level,
      query: {
        filters: [POST_FILTER], intervalMs: LIVE_MS, maxBytesPerRequest: 36_000, foregroundOnly: true,
        retryOversized: true,
        parse: (log, { now: at }) => parsePost(log, at),
      },
      apply,
    });
    // 用单页实时查询接续缓存，多页空档按轮询间隔逐段追上。
    if (cached && (queryState(net.key)?.head ?? Infinity) > cursor) return query.start({ cursor });
    timer = setTimer(() => query?.start({ cursor }), LIVE_MS);
  }

  return { load, start, stop, stats: () => ({ requests, bytes }) };
}
