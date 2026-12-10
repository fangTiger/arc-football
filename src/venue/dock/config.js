import { getReceipt } from '../../chain/receipt.js';
import { backfill } from '../backfill.js';
import { getBazaarPairs, receiptLiquidity } from '../bazaar/pairs.js';
import { eventOrder, HOUR_MS } from '../hourly.js';
import { DOCK_FILTERS, dockMapSample, parseLiquidity } from './filters.js';
import { dockInitial, dockSummary, reduceDock } from './rules.js';

export const DOCK_BACKFILL_BUDGET = Object.freeze({
  minutes: 15, maxBytes: 60_000, maxRequests: 4, strictMaxBytes: true, pageBlocks: 600, keepPartialOnError: true,
});

export function createDockReceiptReader(read, now = Date.now) {
  const submitted = new Map();
  return function receipt(hash) {
    const at = now();
    for (const [key, entry] of submitted) {
      if (at - entry.at >= 30_000) submitted.delete(key);
    }
    if (submitted.has(hash)) return submitted.get(hash).task;
    if (submitted.size >= 6) return undefined;
    const task = Promise.resolve().then(() => read(hash)).catch(() => null);
    submitted.set(hash, { at, task });
    return task;
  };
}

const receiptReaders = new Map();

export function configureDock(net, { pairs = getBazaarPairs(net), receipt, fill = backfill } = {}) {
  const mainnet = net.key === 'mainnet';
  if (!receipt && mainnet) {
    if (!receiptReaders.has(net.key)) receiptReaders.set(net.key, createDockReceiptReader(hash => getReceipt(net, hash)));
    receipt = receiptReaders.get(net.key);
  }

  function parse(log, context) {
    const event = parseLiquidity(log, context);
    return event && { ...event, pair: pairs.get(event.pool) };
  }

  async function enrich(state, zones, signal) {
    const priorities = new Map(zones.filter(zone => zone.pool && zone.pool !== 'other')
      .map((zone, index) => [zone.pool, index]));
    const rank = event => priorities.get(event.pool) ?? zones.length;
    const events = [...state.unresolved.values()].sort((a, b) => rank(a) - rank(b) || eventOrder(b, a));
    return (await Promise.all(events.map(async event => {
      signal.throwIfAborted();
      let details;
      if (event.version === 'v4') {
        const task = receipt(event.ref.tx);
        if (task === undefined) return null;
        details = receiptLiquidity(await task, event);
        signal.throwIfAborted();
        if (details) pairs.addV4(event.pool, details.pair);
        else {
          // 回执推不出（比如调仓时两种代币进出抵消）就按池编号查池键；额度不足时留在队列里下一轮再查。
          if (!pairs.has(event.pool)) await pairs.resolve(event, { signal });
          signal.throwIfAborted();
          if (!pairs.has(event.pool)) return null;
          details = { pair: pairs.get(event.pool) };
        }
      } else {
        const pair = await pairs.resolve(event, { signal }) ?? pairs.get(event.pool);
        // 没写入缓存意味着额度不足，保留在队列里等下一轮。
        if (pair === undefined) return null;
        details = { pair };
      }
      return { kind: 'liquidityDetails', event, ...details };
    }))).filter(Boolean);
  }

  return {
    enrich: receipt ? enrich : undefined,
    snapshot: true,
    rules: { initialState: dockInitial, reduce: reduceDock },
    period: { lengthMs: HOUR_MS, refreshMs: 1000, snapshot: (_, state) => dockSummary(state) },
    liveQuery: { intervalMs: 12_000, filters: mainnet ? DOCK_FILTERS : [], parse },
    backfillBudget: DOCK_BACKFILL_BUDGET,
    backfill: mainnet ? async (_, _retained, options) => {
      const { logs, ...stats } = await fill({
        net, ...DOCK_FILTERS[0], ...DOCK_BACKFILL_BUDGET, ...options, topicsOnly: true,
      });
      // 部分 RPC 响应不附区块时间，按已有回填覆盖口径估算时段归属。
      const events = logs.map(log => parse(log, {
        ...options,
        now: options.now - (stats.head - Number(log.blockNumber)) * stats.blockSeconds * 1000,
      })).filter(Boolean);
      return { ...stats, events };
    } : undefined,
    mapSample: mainnet ? dockMapSample : undefined,
  };
}
