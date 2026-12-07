import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { latestCityQueryState } from '../../city/query-state.js';
import { createBackfill } from '../../venue/backfill.js';
import { createLiveQuery } from '../../venue/live-query.js';
import { readVenueRecent } from '../../venue/session.js';
import { POST_BACKFILL_BUDGET } from '../../venue/post/config.js';
import { POST_FILTER } from '../../venue/post/filters.js';
import { letterScale } from '../../venue/post/letter.js';
import { MAILBAGS, parsePost } from '../../venue/post/rules.js';
import { intervalMs } from './rules.js';

const LIVE_MS = 12_000;
const WINDOW_MS = POST_BACKFILL_BUDGET.minutes * 60_000;
const REPLAY_MIN = 30;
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
  let sinceMs = null, untilMs = null;
  for (const { at } of letters) {
    sinceMs = Math.min(sinceMs ?? at, at);
    untilMs = Math.max(untilMs ?? at, at);
  }
  return { real: letters.length, sinceMs, untilMs, looped };
}

export function scheduleReplay(letters, spacing = intervalMs({ combo: 0 })) {
  const ordered = [...letters].sort((a, b) => a.at - b.at);
  const repeats = ordered.length ? Math.ceil(REPLAY_MIN / ordered.length) : 0;
  // 只排完整轮次，让每袋在整个回放样本中的占比保持一致。
  const entries = Array.from({ length: ordered.length * repeats }, (_, index) => ({
    atMs: index * spacing, letter: ordered[index % ordered.length],
  }));
  return { entries, summary: dataSummary(ordered, repeats > 1) };
}

export function createLetterQueue(entries, looped = false) {
  let index = 0;
  const priority = [];
  const next = () => entries[looped ? index % entries.length : index]?.letter;
  return {
    addLive: batch => { for (const letter of batch) priority.push(letter); },
    peek: () => priority[0] ?? next(),
    take() {
      if (priority.length) return priority.shift();
      const letter = next();
      if (letter) index++;
      return letter;
    },
  };
}

export function createSorterFeed({ net, signal, budget }, {
  rpc = readRpc, backfill, liveQuery = createLiveQuery, now = Date.now,
  readCache = key => readVenueRecent(key, 'post'), queryState = latestCityQueryState,
  setTimeout: setTimer = globalThis.setTimeout, clearTimeout: clearTimer = globalThis.clearTimeout,
} = {}) {
  const mainnet = net?.key === 'mainnet';
  let query, timer, started = false, cursor, requests = 0, bytes = 0;
  let looped = false;
  const letters = [];
  const seen = new Set();
  const bucket = budget ?? (mainnet && getNetworkBucket(net.key));

  async function trackedRpc(url, method, params, timeout, count, limit, activeSignal) {
    activeSignal.throwIfAborted();
    requests++;
    try {
      return await rpc(url, method, params, timeout, n => { bytes += n; count?.(n); }, limit, activeSignal);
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
    letters.push(letter);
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
    const complete = cache?.sinceMs <= begin && Number.isSafeInteger(cache.cursor)
      && (cache.cursor >= head || cache.untilMs >= end - LIVE_MS)
      && (recent.length < 45 || Math.min(...recent.map(event => event.at)) <= begin);
    for (const event of recent) accept(event, false, begin, end);
    if (complete) {
      // 用最近一次成功读取的游标接续实时查询，补上开局时尚未查到的链尾。
      cursor = cache.cursor;
    } else {
      const read = backfill ?? createBackfill({ rpc: trackedRpc, bucket: () => bucket });
      try {
        const result = await read({ net, ...POST_FILTER, ...POST_BACKFILL_BUDGET,
          signal, now: end, head, blockSeconds, includeHead: true });
        signal.throwIfAborted();
        cursor = result.endBlock ?? result.head ?? cursor;
        for (const log of result.logs) accept(parsePost(log, end), false, begin, end);
      } catch {
        // 回填失败时仍可使用本会话已读取的信件，并在局中继续尝试实时读取。
        signal.throwIfAborted();
      }
    }
    const replay = scheduleReplay(letters);
    looped = replay.summary.looped;
    return replay;
  }

  function stop() {
    clearTimer(timer);
    query?.stop();
    query = undefined;
    signal.removeEventListener('abort', stop);
  }

  function start(onLetters) {
    if (!mainnet || started || signal.aborted) return;
    started = true;
    query = liveQuery({
      net, now, rpc: trackedRpc, bucket, setTimeout: setTimer, clearTimeout: clearTimer,
      head: () => queryState(net.key)?.head, level: () => queryState(net.key)?.level,
      query: {
        filters: [POST_FILTER], intervalMs: LIVE_MS, maxBytesPerRequest: 36_000, foregroundOnly: true,
        parse: (log, { now: at }) => parsePost(log, at),
      },
      apply(events, at) {
        if (signal.aborted) return;
        const batch = events.map(event => accept(event, true, at - WINDOW_MS, at)).filter(Boolean);
        if (batch.length) onLetters(batch);
      },
    });
    signal.addEventListener('abort', stop, { once: true });
    timer = setTimer(() => query?.start({ cursor }), LIVE_MS);
  }

  return { load, start, stop, summary: () => dataSummary(letters, looped), stats: () => ({ requests, bytes }) };
}
