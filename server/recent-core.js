import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import { NETS } from '../src/config.js';
import { readBoundedBody, RPC_RESPONSE_LIMIT } from '../src/chain/bounded-body.js';
import { withDeadline } from '../src/chain/deadline.js';
import { countsRecentEvent, RECENT_BLOCKS, RECENT_CDN_STALE_SECONDS, RECENT_CDN_TTL_SECONDS, RECENT_DISPLAY_MAX_AGE,
  RECENT_LIMITS, RECENT_MAX_AGE, RECENT_MAX_MINUTES, RECENT_MINUTE_MS, RECENT_REFRESH_AGE_MS,
  RECENT_VENUES, RECENT_VERSION } from '../src/chain/recent-contract.js';
import { createCurve } from './recent-curve.js';
import { recentSources } from './recent-sources.js';

const FRESH_MS = RECENT_CDN_TTL_SECONDS * 1000;
const ALL_MAX_GZIP = 300_000;
const BLOCK_BYTES = 16_000;
const MAP_BACKGROUND_MS = 18_000;
const MAP_RETRY_MS = 5_000;
const CURVE_RETRY_SECONDS = 35;
const CURVE_BACKOFF_MS = [2000, 4000, 8000];
const ALCHEMY_HOUR_MS = 60 * RECENT_MINUTE_MS;
const ALCHEMY_HOURLY_LIMIT = 400;
const CURVE_LOG_BYTES = 256_000;
const hash = /^0x[\da-f]{64}$/i;
const hex = block => '0x' + block.toString(16);
const quantity = value => /^0x[\da-f]+$/i.test(value) ? Number(value) : NaN;
const fail = (status = 503) => Object.assign(new Error('近期快照暂不可用'), { status });

function reply(status, body, extra) {
  return { status, body, headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': status === 200 ? 'public, max-age=0, must-revalidate' : 'no-store',
    'Vercel-CDN-Cache-Control': status === 200
      ? `public, s-maxage=${RECENT_CDN_TTL_SECONDS}, stale-while-revalidate=${RECENT_CDN_STALE_SECONDS}` : 'no-store',
    ...extra,
  } };
}

function scopeOf(query) {
  const entries = [...query];
  if (entries.length !== 1) throw fail(400);
  const [[key, value]] = entries;
  if ((key === 'map' || key === 'curve') && value === '') return key;
  if (key === 'curve' && value === 'latest') return 'curve:latest';
  if (key !== 'venue' || !value) throw fail(400);
  if (value !== 'all' && !RECENT_VENUES.includes(value)) throw fail(404);
  return value;
}

function jsonEvents(events) {
  return JSON.parse(JSON.stringify(events, (_key, value) => typeof value === 'bigint' ? value.toString() : value));
}

function packVenues(venues) {
  const entries = { version: RECENT_VERSION, net: NETS.mainnet.key, scope: 'all', venues };
  while (Object.keys(venues).length) {
    entries.generatedAt = Math.min(...Object.values(venues).map(entry => entry.generatedAt));
    if (gzipSync(JSON.stringify(entries)).length <= ALL_MAX_GZIP) return entries;
    const candidates = Object.values(venues);
    const shrinkable = candidates.length > 1 ? candidates.filter(entry => entry.scope !== 'launchpad') : candidates;
    const largest = shrinkable.reduce((a, b) => a.events.length >= b.events.length ? a : b);
    // 同一个区块整体保留或整体移除，避免增量补读遗漏同区块的日志。
    const blocks = largest.events.map(event => event.block).sort((a, b) => a - b);
    const cutoff = blocks[Math.floor(blocks.length / 2)];
    const events = largest.events.filter(event => event.block > cutoff);
    const fromBlock = Math.min(...events.map(event => event.block));
    const fromMs = Math.min(...events.filter(event => event.block === fromBlock)
      .map(event => event.at ?? event.blockTime ?? event.seenAt).filter(Number.isFinite));
    if (!Number.isFinite(fromMs) || fromMs < largest.coverage.fromMs || fromMs > largest.coverage.toMs) {
      delete venues[largest.scope];
      continue;
    }
    largest.events = events;
    largest.coverage = { ...largest.coverage, fromBlock, fromMs, minutes: (largest.coverage.toMs - fromMs) / 60_000 };
  }
  throw fail();
}

function pageLogs(result, from, to) {
  if (!Array.isArray(result)) throw fail();
  const seen = new Set();
  return result.filter(log => {
    if (log?.removed) return false;
    const block = quantity(log?.blockNumber), index = quantity(log?.logIndex);
    if (!Number.isSafeInteger(block) || block < from || block > to || !Number.isSafeInteger(index)
        || !hash.test(log?.transactionHash) || !Array.isArray(log.topics)
        || log.topics.some(topic => typeof topic !== 'string') || typeof log.data !== 'string'
        || typeof log.address !== 'string') throw fail();
    const key = log.transactionHash.toLowerCase() + ':' + index;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => Number(a.blockNumber) - Number(b.blockNumber) || Number(a.logIndex) - Number(b.logIndex));
}

function rpcQueue(interval, available) {
  const waiting = [];
  let active = 0, sendAfter = 0, timer;

  function pump() {
    while (active < 2 && waiting.length) {
      const { run, signal, resolve, reject } = waiting[0];
      if (signal.aborted || !available()) {
        waiting.shift();
        reject(signal.reason ?? fail());
        continue;
      }
      const time = performance.now();
      if (time < sendAfter) {
        timer ??= setTimeout(() => { timer = undefined; pump(); }, Math.ceil(sendAfter - time));
        return;
      }
      waiting.shift();
      sendAfter = time + interval;
      active++;
      void run().then(resolve, reject).finally(() => { active--; pump(); });
    }
  }

  return (run, signal, priority) => new Promise((resolve, reject) => {
    const request = { run, signal, resolve, reject, priority };
    const next = priority ? waiting.findIndex(item => !item.priority) : -1;
    if (next < 0) waiting.push(request);
    else waiting.splice(next, 0, request);
    pump();
  });
}

/** 实例内共享扫描结果、链头及上游并发额度。 */
export function createRecent({ fetch = globalThis.fetch, now = Date.now, timeoutMs = 8000, mapDeadlineMs = 4000, minIntervalMs = 350, curveCache,
  curveIntervalMs = minIntervalMs ? 1050 : 0, curveDeadlineMs = 245_000, curveSleep = delay, exactVenues,
  alchemyKey, alchemyIntervalMs = minIntervalMs ? 250 : 0, alchemyHourlyLimit = ALCHEMY_HOURLY_LIMIT } = {}) {
  const latest = new Map(), mapLatest = new Map(), flights = new Map(), starts = new Map();
  let blockedUntil = 0, alchemyBlockedUntil = 0, id = 0;
  let cachedHead, mapRound, mapFinishedAt = -Infinity, curveAfter = 0;
  let publicCurveTail = Promise.resolve();
  const alchemyUrl = alchemyKey && 'https://arc-mainnet.g.alchemy.com/v2/' + encodeURIComponent(alchemyKey);
  const alchemySent = [];

  function alchemyAvailable() {
    if (!alchemyUrl || now() < alchemyBlockedUntil) return false;
    const cutoff = now() - ALCHEMY_HOUR_MS;
    while (alchemySent.length && alchemySent[0] <= cutoff) alchemySent.shift();
    return alchemySent.length < Math.min(alchemyHourlyLimit, ALCHEMY_HOURLY_LIMIT);
  }

  const publicQueue = rpcQueue(minIntervalMs, () => now() >= blockedUntil);
  const alchemyQueue = rpcQueue(alchemyIntervalMs, alchemyAvailable);

  function coolDown(value, alchemy) {
    const seconds = /^\d+$/.test(value) ? Number(value) : value ? (Date.parse(value) - now()) / 1000 : 45;
    const until = now() + 1000 * Math.min(60, Math.max(30, Number.isFinite(seconds) ? seconds : 45));
    if (alchemy) alchemyBlockedUntil = Math.max(alchemyBlockedUntil, until);
    else blockedUntil = Math.max(blockedUntil, until);
  }

  function rpc(method, params, limit, signal, { onBytes, priority = false, onStart, alchemy = false, curveLog = false } = {}) {
    const queue = alchemy ? alchemyQueue : publicQueue;
    return queue(() => withDeadline(timeoutMs, async requestSignal => {
      onStart?.();
      if (alchemy) alchemySent.push(now());
      const response = await fetch(alchemy ? alchemyUrl : NETS.mainnet.rpc, { method: 'POST', redirect: 'error',
        headers: { 'Content-Type': 'application/json' }, signal: requestSignal,
        body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
      requestSignal.throwIfAborted();
      if (response.status === 429) coolDown(response.headers.get('Retry-After'), alchemy);
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        if (curveLog && response.status === 413) throw Object.assign(fail(), { code: RPC_RESPONSE_LIMIT });
        throw fail();
      }
      let body;
      try { body = await readBoundedBody(response, limit); }
      catch (error) {
        if (error.code === RPC_RESPONSE_LIMIT) onBytes?.(limit);
        throw error;
      }
      onBytes?.(body.bytes);
      const data = JSON.parse(body.text);
      if (data.error?.code === -32005) coolDown(response.headers.get('Retry-After'), alchemy);
      if (data.error || !Object.hasOwn(data, 'result')) throw fail();
      return data.result;
    }, signal), signal, priority);
  }

  function single(key, work, deadline = timeoutMs) {
    if (!flights.has(key)) {
      const task = withDeadline(deadline, work).finally(() => flights.delete(key));
      flights.set(key, task);
    }
    return flights.get(key);
  }

  async function blockAt(tag, signal, alchemy = false) {
    let bytes;
    const result = await rpc('eth_getBlockByNumber', [tag, false], BLOCK_BYTES, signal, {
      onBytes: used => { bytes = used; }, priority: true, alchemy,
    });
    const block = quantity(result?.number), time = quantity(result?.timestamp) * 1000;
    if (!Number.isSafeInteger(block) || !Number.isSafeInteger(time) || time <= 0
        || (tag !== 'latest' && block !== Number(tag))) throw fail();
    if (tag === 'latest' && (now() - time > RECENT_MAX_AGE || time > now() + 10_000)) throw fail();
    return { block, time, bytes };
  }

  function headAt() {
    if (cachedHead && now() - cachedHead.readAt < 5000) return cachedHead;
    return single('head', async signal => {
      const head = await blockAt('latest', signal);
      return (cachedHead = { ...head, readAt: now() });
    });
  }

  function startAt(block, head) {
    if (block === head.block) return head;
    if (starts.has(block)) return starts.get(block);
    return single('block:' + block, async signal => {
      const start = await blockAt(hex(block), signal);
      if (starts.size >= 128) starts.delete(starts.keys().next().value);
      starts.set(block, start);
      return start;
    });
  }

  const curve = createCurve({
    now, exactVenues,
    headAt: (alchemy, signal) => alchemy ? blockAt('latest', signal, true) : headAt(),
    startAt: (block, head, alchemy, signal) => {
      if (block === head.block) return head;
      return alchemy ? blockAt(hex(block), signal, true) : startAt(block, head);
    },
    async readLogs(filter, from, to, signal, alchemy) {
      const wait = curveAfter - performance.now();
      if (!alchemy && wait > 0) await delay(Math.ceil(wait), undefined, { signal });
      const result = await rpc('eth_getLogs', [{ ...filter, fromBlock: hex(from), toBlock: hex(to) }], CURVE_LOG_BYTES, signal, {
        alchemy, curveLog: true,
        onStart: alchemy ? undefined : () => { curveAfter = performance.now() + curveIntervalMs; },
      });
      return pageLogs(result, from, to);
    },
  });

  async function retryCurveRead(read, signal, deadline, splittable) {
    let backoff = 0;
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      let wait = Math.max(backoff, blockedUntil - now());
      while (wait > 0) {
        if (performance.now() + wait + timeoutMs >= deadline) throw Object.assign(fail(), { code: 'CURVE_TIME_BUDGET' });
        await curveSleep(wait, undefined, { signal });
        signal.throwIfAborted();
        wait = blockedUntil - now();
      }
      try {
        const result = await read(false);
        signal.throwIfAborted();
        return result;
      } catch (error) {
        signal.throwIfAborted();
        if ((splittable && error.code === RPC_RESPONSE_LIMIT) || attempt >= CURVE_BACKOFF_MS.length) throw error;
        backoff = CURVE_BACKOFF_MS[attempt];
      }
    }
  }

  async function routeCurveRead(read, signal, deadline, cold, splittable) {
    async function tryAlchemy() {
      signal.throwIfAborted();
      if (!alchemyAvailable()) return;
      try {
        const result = await read(true);
        signal.throwIfAborted();
        return result;
      } catch (error) {
        // 密钥所在 URL、响应错误及 fetch 抛出的异常均不透传。
        signal.throwIfAborted();
        if (splittable && error.code === RPC_RESPONSE_LIMIT) throw Object.assign(fail(), { code: RPC_RESPONSE_LIMIT });
      }
    }

    if (cold) {
      const fast = await tryAlchemy();
      if (fast !== undefined) return fast;
    }
    // 冷扫描并行读取时，回退请求仍按公共节点原有顺序和节奏执行。
    const task = publicCurveTail.then(() => retryCurveRead(read, signal, deadline, splittable));
    publicCurveTail = task.catch(() => {});
    try { return await task; }
    catch (error) {
      if (!cold && !(splittable && error.code === RPC_RESPONSE_LIMIT)) {
        const fallback = await tryAlchemy();
        if (fallback !== undefined) return fallback;
      }
      throw error;
    }
  }

  const curveAvailable = body => Number.isSafeInteger(body?.toMs) && Number.isSafeInteger(body?.generatedAt)
    && now() - Math.min(body.toMs, body.generatedAt) <= RECENT_DISPLAY_MAX_AGE;
  async function getCurve(waitUntil) {
    const local = curve.cached;
    const shared = (!local || now() - local.generatedAt >= FRESH_MS) && curveCache
      ? await single('curve-cache', () => curveCache.get(), 400).catch(() => undefined) : undefined;
    const candidate = curveAvailable(shared) && shared.toMs > (local?.toMs ?? -1) ? shared : local;
    const previous = curveAvailable(candidate) ? candidate : undefined;
    if (previous && now() - previous.generatedAt < FRESH_MS) return previous;
    const task = single('curve', async signal => {
      const deadline = performance.now() + curveDeadlineMs;
      const cold = !local || now() - local.toMs >= RECENT_MAX_AGE;
      const body = await curve.refresh(signal, (read, splittable) => routeCurveRead(read, signal, deadline, cold, splittable),
        cold && alchemyAvailable());
      if (curveCache && (!previous || body.toMs >= previous.toMs)) {
        await withDeadline(400, () => curveCache.set(body), signal).catch(() => {});
      }
      return body;
    }, curveDeadlineMs).catch(() => undefined);
    waitUntil?.(task);
    if (!previous || previous === shared) return previous;
    // 命中旧 CDN 响应时，边缘仍可先交付旧数据，回源留一点时间完成短增量。
    const updated = waitUntil ? await withDeadline(4000, () => task).catch(() => undefined) : await task;
    return updated && updated.toMs >= previous.toMs ? updated : previous;
  }

  async function scan(scope, signal, { map = false, seed } = {}) {
    const source = recentSources[scope], limit = RECENT_LIMITS[scope];
    const head = seed?.head ?? await headAt();
    const target = Math.max(0, head.block - RECENT_BLOCKS + 1);
    const at = block => head.time - (head.block - block) * 500;
    // 每场所扣除共享链头的响应字节，同时为核实覆盖起点预留额度。
    const logBudget = limit.bytes - head.bytes - BLOCK_BYTES;
    const requestLimit = map ? source.mapRequests ?? source.filters.length : limit.requests;
    let width = map ? source.mapBlocks ?? source.blocks : source.blocks;
    let fromBlock = seed?.coverage.fromBlock ?? head.block + 1;
    let { bytes = 0, requests = 0, events = [] } = seed ?? {};
    let capped = false;
    while (fromBlock > target && events.length < limit.events
        && bytes < logBudget && requests + source.filters.length <= requestLimit) {
      const to = fromBlock - 1, from = Math.max(target, fromBlock - width);
      const logs = [];
      const before = bytes;
      let firstFilter = true;
      async function read(filter) {
        if (bytes >= logBudget) throw Object.assign(fail(), { code: RPC_RESPONSE_LIMIT });
        requests++;
        const finishPage = !firstFilter;
        firstFilter = false;
        const result = await rpc('eth_getLogs', [{ ...filter, fromBlock: hex(from), toBlock: hex(to) }],
          logBudget - bytes, signal, { onBytes: used => { bytes += used; }, priority: !map || finishPage });
        if (!Array.isArray(result)) throw fail();
        for (const log of result) logs.push(log);
      }
      try {
        for (const filter of source.filters) await read(filter);
        const extra = source.extraFilters?.(pageLogs(logs, from, to), at) ?? [];
        if (requests + extra.length > requestLimit) {
          // 只有授权与资金腿都读齐，售货机巷才能声称覆盖了这页。
          // 地图遇到多组付款人时留给明细重读，明细耗尽额度时保留上一完整页。
          break;
        }
        for (const filter of extra) await read(filter);
      } catch (error) {
        if (error.code !== RPC_RESPONSE_LIMIT) throw error;
        break;
      }
      const page = source.adapt(pageLogs(logs, from, to), at, from);
      if (page.length + events.length > limit.events) {
        const cutoff = page[page.length + events.length - limit.events - 1].block;
        events = page.filter(event => event.block > cutoff).concat(events);
        fromBlock = cutoff + 1;
        capped = true;
        break;
      }
      events = page.concat(events);
      fromBlock = from;
      // 只有低字节、低事件密度的完整明细页才扩大下一页。
      if (!map && !source.fixedBlocks && bytes - before < 16_000 && page.length < limit.events / 5) {
        const room = logBudget - bytes;
        const densityWidth = Math.floor((to - from + 1) * room / (2 * Math.max(1, bytes - before)));
        width = Math.min(RECENT_BLOCKS, Math.max(width, densityWidth));
      }
    }
    return finish(!map || fromBlock <= target || capped || events.length >= limit.events || bytes >= logBudget
      || requests + source.filters.length > limit.requests);

    async function finish(complete) {
      if (fromBlock > head.block) throw fail();
      let start = await startAt(fromBlock, head);
      const maxDuration = RECENT_MAX_MINUTES * RECENT_MINUTE_MS;
      if (head.time - start.time > maxDuration) {
        // 出块变慢时，按两端的真实时间估算起点。预留一分钟，减少边界复读。
        const keep = (maxDuration - RECENT_MINUTE_MS) / (head.time - start.time);
        start = await startAt(head.block - Math.floor((head.block - fromBlock) * keep), head);
        while (head.time - start.time > maxDuration) {
          signal.throwIfAborted();
          start = await startAt(start.block + Math.ceil((head.block - start.block) / 2), head);
        }
        fromBlock = start.block;
        events = events.filter(event => event.block >= fromBlock);
        complete = true;
      }
      signal.throwIfAborted();
      const duration = head.time - start.time;
      if (duration < 0) throw fail();
      const coverage = { fromBlock, toBlock: head.block, fromMs: start.time, toMs: head.time, minutes: duration / 60_000 };
      return { generatedAt: now(), coverage, events, count: events.filter(event => countsRecentEvent(scope, event)).length,
        complete, head, requests, bytes };
    }
  }

  function available(entry) {
    return entry && now() - entry.generatedAt <= RECENT_MAX_AGE
      && now() - entry.coverage.toMs <= RECENT_MAX_AGE;
  }

  const fresh = entry => available(entry) && now() - entry.generatedAt < FRESH_MS;

  function cachedForMap(scope) {
    const detail = latest.get(scope), sampled = mapLatest.get(scope);
    return detail && detail.generatedAt >= (sampled?.generatedAt ?? 0) ? detail : sampled;
  }

  function allVenues() {
    const venues = {};
    for (const scope of RECENT_VENUES) {
      const entry = cachedForMap(scope);
      if (!available(entry)) continue;
      const { generatedAt, coverage, events } = entry;
      venues[scope] = { version: RECENT_VERSION, net: NETS.mainnet.key, scope, generatedAt, coverage, events: jsonEvents(events) };
    }
    if (!venues.launchpad) throw fail();
    return packVenues(venues);
  }

  function getVenue(scope) {
    const previous = latest.get(scope);
    if (fresh(previous)) return previous;
    return single(scope, async signal => {
      const cached = mapLatest.get(scope);
      const sampled = fresh(cached) ? cached : await flights.get('map:' + scope)?.catch(() => undefined);
      signal.throwIfAborted();
      if (fresh(sampled) && sampled.complete) return sampled;
      if (now() < blockedUntil) throw fail();
      const entry = await scan(scope, signal, { seed: fresh(sampled) ? sampled : undefined });
      signal.throwIfAborted();
      latest.set(scope, entry);
      return entry;
    }).catch(error => {
      const cached = cachedForMap(scope);
      if (available(cached)) return cached;
      throw error;
    });
  }

  function getMapVenue(scope) {
    const previous = cachedForMap(scope);
    if (fresh(previous)) return previous;
    const task = flights.get(scope) ?? single('map:' + scope, async signal => {
      if (now() < blockedUntil) throw fail();
      const entry = await scan(scope, signal, { map: true });
      signal.throwIfAborted();
      mapLatest.set(scope, entry);
      return entry;
    }, MAP_BACKGROUND_MS);
    return task.catch(error => {
      if (available(previous)) return previous;
      throw error;
    });
  }

  async function aggregate(waitUntil, deadlineMs = mapDeadlineMs) {
    if (!mapRound) {
      const results = new Map();
      const errors = [];
      // 场所各自单飞，上游仍统一排队；地图截止后继续填充地图和明细可复用的缓存。
      const cooldown = now() - mapFinishedAt < MAP_RETRY_MS;
      const done = Promise.all(RECENT_VENUES.map(async scope => {
        try {
          const cached = cachedForMap(scope);
          const entry = cooldown ? cached : await getMapVenue(scope);
          if (entry) results.set(scope, entry);
        } catch (error) { errors.push(error); }
      })).finally(() => {
        if (!cooldown) mapFinishedAt = now();
        mapRound = undefined;
      });
      mapRound = { results, errors, done };
    }
    const { results, errors, done } = mapRound;
    waitUntil?.(done);
    try { await withDeadline(deadlineMs, () => done); }
    catch (error) {
      if (error.name !== 'TimeoutError') throw error;
    }
    const valid = [...results.values()].filter(available);
    if (!valid.length) throw errors[0] ?? fail();
    const venues = Object.fromEntries(RECENT_VENUES.map(scope => {
      const entry = results.get(scope);
      if (!available(entry)) return [scope, { status: 'unavailable' }];
      const { coverage, count } = entry;
      return [scope, { ...coverage, ...(coverage.minutes >= 1 && { count }) }];
    }));
    return { venues, generatedAt: Math.min(...valid.map(entry => entry.generatedAt)) };
  }

  return async ({ query = new URLSearchParams(), method = 'GET', waitUntil } = {}) => {
    if (method !== 'GET') return reply(405, { error: 'method' }, { Allow: 'GET' });
    try {
      const scope = scopeOf(query);
      if (scope === 'all') {
        // 合包仍共用地图扫描，但给 18 个场所的限速队列留出完整一轮。
        await aggregate(waitUntil, MAP_BACKGROUND_MS);
        return reply(200, allVenues());
      }
      if (scope === 'curve' || scope === 'curve:latest') {
        const body = await getCurve(waitUntil);
        // 复取使用固定的单独缓存键，避免旧曲线刚回源又被视为新鲜 60 秒。
        const display = body && (scope === 'curve' || now() - Math.min(body.generatedAt, body.toMs) <= RECENT_REFRESH_AGE_MS);
        const payload = display && { version: RECENT_VERSION, net: NETS.mainnet.key, scope: 'curve', ...body };
        if (payload && (!alchemyKey || !JSON.stringify(payload).includes(alchemyKey))) {
          return reply(200, payload);
        }
        return reply(503, { warming: true, progress: curve.progress }, { 'Retry-After': String(CURVE_RETRY_SECONDS) });
      }
      const { generatedAt, venues, coverage, events } = scope === 'map'
        ? await aggregate(waitUntil) : await getVenue(scope);
      const body = { version: RECENT_VERSION, net: NETS.mainnet.key, scope, generatedAt,
        ...(scope === 'map' ? { venues } : {
          coverage, events: jsonEvents(events),
        }) };
      return reply(200, body);
    } catch (error) {
      const status = error.status ?? (error.name === 'TimeoutError' ? 504 : 503);
      return reply(status, { error: status < 500 ? 'params' : 'upstream_unavailable' });
    }
  };
}
