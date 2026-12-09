// 索引优先读取：方向独立分页，暂停保留游标，降级共用累计器。
import { createScanner } from './scan.js';
import { createRpcQueue } from './rpc-queue.js';
import { normalize, readHistoryLogs } from './history.js';
import { createAccumulator } from '../graph/accumulate.js';
import { rpcText } from './rpc.js';
import { NETS, SCAN_KEEP, USDC_NATIVE_LOG, TRANSFER_TOPIC, LOOKUP_FIRST_BATCH_PAGES, LOOKUP_BATCH_PAGES, LOOKUP_MAX_PAGES, LOOKUP_MAX_TRANSFERS } from '../config.js';
// 金额统一成 6 位精度整数；跨来源标识绝不使用日志 id。
export const xkey = event => `${event.hash.toLowerCase()}|${event.from.toLowerCase()}|${event.to.toLowerCase()}|${BigInt(event.amountRaw ?? Math.round(event.amount * 1e6))}`;
const increment = (bag, key) => bag.set(key, (bag.get(key) ?? 0) + 1);
function consume(bag, key) {
  const count = bag.get(key) ?? 0;
  if (!count) return false;
  if (count === 1) bag.delete(key); else bag.set(key, count - 1);
  return true;
}
async function fetchIndexPage(query, signal) {
  const url = new URL('/api/transfers', location.origin);
  for (const [key, value] of Object.entries(query)) if (value != null) url.searchParams.set(key, value);
  const response = await fetch(url, { signal });
  if (!response.ok) throw Object.assign(new Error('索引不可用'), { status: response.status });
  const body = await response.json();
  const quota = Number(response.headers.get('x-index-quota'));
  return { ...body, remaining: response.headers.has('x-index-quota') && Number.isFinite(quota) ? quota : null };
}
export function createIndexSource({ fetchPage = fetchIndexPage, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  now = Date.now, getHead = () => null, getBlockSeconds = () => null, net = NETS.mainnet,
  rpc = rpcText, fallback = createScanner({ net, sleep, now, getHead, getBlockSeconds }) } = {}) {
  const cache = new Map(), queue = fallback.queue ?? createRpcQueue(), skip = Symbol('暂停');
  let active = null, requested = false;
  function start(address, { onProgress, resume = true } = {}) {
    const addr = normalize(address);
    if (active && active.addr !== addr) active.handle.pause();
    let e = cache.get(addr);
    if (e) {
      e.onProgress = onProgress; active = e; cache.delete(addr); cache.set(addr, e);
      if (resume) {
        if (e.rpc) {
          e.status = 'scanning';
          e.rpc = fallback.start(addr, { accumulator: e.acc, onProgress: () => emit(e) });
        } else {
          // 新一轮先从两方向首页补新，遇到各方向旧首页首笔后接回旧游标。
          e.generation++; e.wake?.(); e.wake = null;
          e.directions = e.directions.map(d => d.original || d.started ? { dir: d.dir, original: d.original ?? d,
            originalEdge: d.original ? d.originalEdge : e.edge[d.dir],
            originalBoundary: new Map(d.original ? d.originalBoundary : e.boundary[d.dir]) } : { dir: d.dir });
          // 刷新未接回旧首页之前，只能把本轮确实读到的新区间视为覆盖。
          e.edge = { out: null, in: null }; e.boundary = { out: new Map(), in: new Map() };
          e.status = e.phase = 'first'; e.refreshNext = 0; e.pages = 0; e.anchor = now();
          run(e);
        }
      }
      emit(e); return e.handle;
    }
    const base = createAccumulator(addr), seen = new Map();
    const accumulator = { ...base, add(events) { ingest(e, events); } };
    e = { addr, base, acc: accumulator, indexSeen: seen, sequence: 0, recent: new Map(), livePending: new Map(),
      edge: { out: null, in: null }, boundary: { out: new Map(), in: new Map() },
      onProgress, head: null, initialHead: null, highest: null, anchor: now(), status: resume ? 'first' : 'paused', phase: 'first',
      pages: 0, requests: 0, bytes: 0, quota: null, directions: [{ dir: 'out' }, { dir: 'in' }], next: 0, refreshNext: 0, historyPages: 0, batchEnd: LOOKUP_FIRST_BATCH_PAGES, limited: false,
      generation: 0, rpc: null, fallbackReason: null, wake: null, gap: null };
    const wake = () => { const fn = e.wake; e.wake = null; fn?.(); };
    e.handle = {
      pause(cancel = false) {
        if (cancel) e.inflight?.abort();
        if (e.rpc) { e.rpc.pause(cancel); return; }
        if (!['done', 'stopped', 'paused'].includes(e.status)) { e.status = 'paused'; emit(e); }
      },
      resume() { if (e.rpc) { e.rpc.resume(); return; } if (e.status === 'paused') { e.status = e.phase; wake(); emit(e); } },
      stop() { e.status = 'stopped'; e.rpc?.stop(); wake(); emit(e); },
      confirm() { if (e.status === 'stopped') return; if (e.rpc) { e.rpc.confirm(); return; } if (e.phase === 'confirm') { e.batchEnd += LOOKUP_BATCH_PAGES; e.phase = 'scanning'; if (e.status !== 'paused') e.status = e.phase; wake(); emit(e); } },
      toGenesis() { if (e.rpc) e.rpc.toGenesis(); else e.handle.confirm(); },
      append(events) {
        if (e.status === 'stopped') return [];
        const accepted = [], covered = new Map([...e.recent].map(([key, value]) => [key, value.count])), ids = new Set();
        for (const event of events) {
          if (!related(e, event) || (event.id != null && ids.has(event.id))) continue;
          if (event.id != null) ids.add(event.id);
          if (consume(covered, xkey(event))) continue;
          accepted.push(event); increment(e.livePending, xkey(event));
          ingest(e, [event], true);
        }
        emit(e); return accepted;
      },
      fillGap: (from, to) => fillGap(e, from, to),
      state: () => view(e), snapshot: () => e.acc.snapshot(), ledger: query => e.acc.ledger(query), ledgerStats: () => e.acc.ledgerStats(), orderedRows: () => e.acc.orderedRows(),
    };
    active = e; cache.set(addr, e);
    while (cache.size > SCAN_KEEP) { const key = cache.keys().next().value; cache.get(key).handle.stop(); cache.delete(key); }
    run(e);
    return e.handle;
  }
  async function read(e, request) {
    const controller = e.inflight = new AbortController();
    try {
      const result = await request(controller.signal);
      return controller.signal.aborted ? skip : result;
    }
    catch (error) {
      if (controller.signal.aborted) return skip;
      throw error;
    } finally { e.inflight = null; }
  }
  function view(e) {
    const range = e.acc.snapshot().range;
    const rpc = e.rpc?.state();
    return { status: e.status, addr: e.addr, head: e.head, frontier: range.fromBlock, bound: e.status === 'done' ? range.fromBlock : null,
      fromTime: range.fromTime, toTime: range.toTime, requests: e.requests, bytes: e.bytes, segments: e.pages,
      etaMs: null, estimatedBytes: null, gapMs: 200, error: null, ...rpc,
      segments: (e.pages >= 2 || rpc ? e.pages : 0) + (rpc?.segments ?? 0),
      requests: e.requests + (rpc?.requests ?? 0), bytes: e.bytes + (rpc?.bytes ?? 0),
      transfers: e.acc.stats().count, source: e.rpc || e.fallingBack ? 'rpc' : 'index', quota: e.quota, pages: e.pages,
      limited: rpc ? Boolean(rpc.limited) : e.limited, fallbackReason: e.fallbackReason, timeEstimated: true, highestBlock: e.highest, edge: { ...e.edge } };
  }
  function emit(e) { e.onProgress?.(view(e)); }
  async function ready(e, generation = e.generation) {
    while (generation === e.generation && (e.status === 'paused' || e.status === 'confirm')) await new Promise(resolve => { e.wake = resolve; });
    return e.status !== 'stopped' && generation === e.generation;
  }
  const related = (e, event) => event.from.toLowerCase() === e.addr || event.to.toLowerCase() === e.addr;
  function remember(e, event) {
    if (event.block < (e.initialHead ?? e.head ?? event.block) - 200 && !e.livePending.has(xkey(event))) return;
    const key = xkey(event), previous = e.recent.get(key);
    e.recent.set(key, { count: (previous?.count ?? 0) + 1, block: event.block });
    if (e.recent.size > 5000) {
      // 按区块淘汰，避免历史分页挤掉较新的追加记录。
      const oldest = [...e.recent].sort((a, b) => a[1].block - b[1].block)[0][0];
      e.recent.delete(oldest); e.livePending.delete(oldest);
    }
  }
  function ingest(e, events, live = false, historical = false) {
    const seconds = getBlockSeconds(), blockMs = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 500;
    const accepted = [];
    for (const event of events) {
      if (!related(e, event)) continue;
      e.highest = Math.max(e.highest ?? e.head ?? 0, event.block);
      if (!live && consume(e.livePending, xkey(event))) continue;
      remember(e, event);
      accepted.push({ ...event, id: `lookup:${++e.sequence}`, from: event.from.toLowerCase(), to: event.to.toLowerCase(),
        amountRaw: BigInt(event.amountRaw ?? Math.round(event.amount * 1e6)), amount: Number(event.amountRaw ?? Math.round(event.amount * 1e6)) / 1e6,
        idx: event.idx ?? (Number(event.id?.split(':').at(-1)) || 0), seenAt: now(),
        blockTime: event.blockTime ?? e.anchor - ((e.head ?? event.block) - event.block) * blockMs });
    }
    const remaining = historical ? LOOKUP_MAX_TRANSFERS - e.base.stats().count : accepted.length;
    if (accepted.length > remaining) {
      accepted.sort((a, b) => b.block - a.block || b.idx - a.idx);
      accepted.length = Math.max(0, remaining);
    }
    e.base.add(accepted);
  }
  function addPage(e, page, direction, historical) {
    const dir = direction.dir;
    for (const event of page.items) {
      if (e.edge[dir] == null || event.block < e.edge[dir]) { e.edge[dir] = event.block; e.boundary[dir].clear(); }
      if (event.block === e.edge[dir]) increment(e.boundary[dir], xkey(event));
    }
    if (!page.cursor) e.edge[dir] = 'done';
    const fresh = page.items.filter(event => {
      if (e.indexSeen.has(event.id)) return false;
      e.indexSeen.set(event.id, xkey(event));
      return true;
    });
    ingest(e, fresh, false, historical);
  }
  async function fillGap(e, from, to) {
    if (e.gap) return e.gap;
    if (['paused', 'stopped'].includes(e.handle.state().status)) return;
    const generation = e.generation;
    e.gap = queue.run(async () => {
      if (generation !== e.generation || ['paused', 'stopped'].includes(e.handle.state().status)) return;
      const topic = '0x' + e.addr.slice(2).padStart(64, '0');
      return read(e, async signal => {
        const request = async filter => {
          signal.throwIfAborted();
          if (['paused', 'stopped'].includes(e.handle.state().status)) return [];
          if (requested) await sleep(200);
          if (['paused', 'stopped'].includes(e.handle.state().status)) return [];
          signal.throwIfAborted();
          requested = true; e.requests++;
          return rpc(net.rpc, 'eth_getLogs', [filter], undefined, { signal });
        };
        const read = topics => readHistoryLogs(request, now, topics, from, to, 0, { address: USDC_NATIVE_LOG, decimals: 18 });
        const sent = await read([TRANSFER_TOPIC, topic]), received = await read([TRANSFER_TOPIC, null, topic]);
        if (generation !== e.generation || signal.aborted) return;
        const ids = new Set(), covered = new Map([...e.recent].map(([key, value]) => [key, value.count]));
        const fresh = sent.concat(received).filter(event => {
          if (ids.has(event.id)) return false; ids.add(event.id);
          return !consume(covered, xkey(event));
        });
        for (const event of fresh) increment(e.livePending, xkey(event));
        ingest(e, fresh, true); e.highest = Math.max(e.highest ?? 0, to); emit(e);
      });
    }).finally(() => { e.gap = null; });
    return e.gap;
  }
  async function degrade(e, generation, reason) {
    if (!await ready(e, generation) || generation !== e.generation) return;
    e.fallbackReason = reason;
    const hasData = e.base.stats().count > 0;
    const unfinished = ['out', 'in'].filter(dir => e.edge[dir] !== 'done');
    const knowsHead = Number.isSafeInteger(e.head) && e.head > 0;
    const startFrom = hasData && unfinished.length > 0 && unfinished.every(dir => e.edge[dir] != null || knowsHead)
      ? Math.max(...unfinished.map(dir => e.edge[dir] ?? e.head)) : undefined;
    const boundary = Object.fromEntries(['out', 'in'].map(dir => [dir, new Map(e.boundary[dir])]));
    const indexed = new Map(), head = Math.max(e.head ?? 0, e.highest ?? 0);
    for (const key of e.indexSeen.values()) increment(indexed, key);
    const accept = event => {
      if (!hasData || event.block > head) return true;
      const key = xkey(event), coverage = [];
      for (const dir of ['out', 'in']) {
        if ((dir === 'out' ? event.from : event.to) !== e.addr) continue;
        const edge = e.edge[dir];
        coverage.push(edge === 'done' || (edge != null && (event.block > edge || (event.block === edge && consume(boundary[dir], key)))));
      }
      // 自转账或缓存刷新可能已在另一方向/旧轮次累计，跨来源仍按次数抵消。
      const alreadyCounted = consume(indexed, key);
      return coverage.some(value => !value) && !alreadyCounted;
    };
    e.fallingBack = true;
    e.rpc = fallback.start(e.addr, { startFrom, initialHead: e.head, accept, accumulator: e.acc, onProgress: () => emit(e) });
    e.fallingBack = false; emit(e);
  }
  function run(e) {
    const generation = e.generation;
    Promise.resolve().then(() => drive(e, generation));
  }
  async function drive(e, generation) {
    try {
      let head = await getHead();
      // 深链打开时比赛轮询可能还没拿到链头；索引结果没有区块时间，必须有链头才能估算日期，补读一次 eth_blockNumber
      if (!(Number.isSafeInteger(head) && head > 0)) {
        while (await ready(e, generation)) {
          const block = await queue.run(async () => {
            if (generation !== e.generation || ['paused', 'stopped'].includes(e.status)) return skip;
            try { return await read(e, signal => rpc(net.rpc, 'eth_blockNumber', [], undefined, { signal })); } catch { return null; }
          });
          if (block === skip) continue;
          head = parseInt(block, 16); e.anchor = now();
          break;
        }
      }
      if (generation !== e.generation) return;
      e.head = Number.isSafeInteger(head) && head > 0 ? head : null; e.initialHead ??= e.head; e.highest = Math.max(e.highest ?? 0, head ?? 0);
      while (await ready(e, generation)) {
        if (net.key !== 'mainnet') { await degrade(e, generation, 'network'); return; }
        const pendingRefresh = e.directions.filter(d => d.original);
        const refreshing = pendingRefresh.length > 0;
        const available = refreshing ? pendingRefresh : e.directions.filter(d => !d.done);
        const pageLimit = e.pages >= LOOKUP_MAX_PAGES;
        if (pageLimit || (!refreshing && (e.historyPages >= LOOKUP_MAX_PAGES || e.acc.stats().count >= LOOKUP_MAX_TRANSFERS))) e.limited = true;
        if (pageLimit || (!refreshing && (e.limited || !available.length))) {
          e.status = e.phase = 'done'; emit(e); return;
        }
        if (!refreshing && e.historyPages >= e.batchEnd) {
          e.status = e.phase = 'confirm'; emit(e); continue;
        }
        const preferred = e.directions[refreshing ? e.refreshNext : e.next];
        const direction = available.includes(preferred) ? preferred : available[0];
        const page = await queue.run(async () => {
          if (requested) await sleep(200);
          if (generation !== e.generation || ['paused', 'confirm', 'stopped'].includes(e.status)) return skip;
          requested = true; e.requests++;
          return read(e, signal => fetchPage({ addr: e.addr, dir: direction.dir,
            ...(direction.cursor ? { cursor: direction.cursor } : { limit: '500' }), net: net.key }, signal));
        });
        if (page === skip) continue;
        if (e.status === 'stopped' || generation !== e.generation) return;
        if (!Array.isArray(page.items)) throw new Error('索引响应无效');
        addPage(e, page, direction, !refreshing); e.bytes += JSON.stringify(page).length; e.pages++;
        const next = direction.dir === 'out' ? 1 : 0;
        if (refreshing) e.refreshNext = next;
        else { e.historyPages++; e.next = next; }
        direction.newestId ??= page.items[0]?.id;
        direction.started = true; direction.cursor = page.cursor; direction.done = !page.cursor;
        if (direction.original && (!page.cursor || page.items.some(item => item.id === direction.original.newestId))) {
          const original = direction.original;
          e.edge[direction.dir] = direction.originalEdge; e.boundary[direction.dir] = direction.originalBoundary;
          e.directions[e.directions.indexOf(direction)] = { ...original, newestId: direction.newestId, original: undefined };
        }
        e.quota = page.remaining ?? (page.quota?.limit > 0 ? Math.max(0, Math.floor((page.quota.limit - page.quota.used) * 100 / page.quota.limit)) : null);
        e.phase = 'scanning'; if (e.status !== 'paused') e.status = e.phase;
        emit(e);
      }
    } catch {
      if (e.status === 'stopped' || generation !== e.generation) return;
      if (e.limited) { e.status = e.phase = 'done'; emit(e); return; }
      await degrade(e, generation, 'unavailable');
    }
  }
  return { start, queue, runExclusive: fn => fallback.runExclusive(fn) };
}
