import { createCallBatcher } from '../../chain/multicall.js';
import { rpc as readRpc } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { backfill } from '../backfill.js';
import { HOUR_MS } from '../hourly.js';
import { decodeMarketParams, decodeMarketState, decodeOraclePrice, LENDING_CONTRACT, LENDING_FILTERS, MARKET_PARAMS, MARKET_STATE, ORACLE_PRICE, parseLending } from './filters.js';
import { lendingInitial, lendingSummary, reduceLending } from './rules.js';

const history = {
  minutes: 120, maxBytes: 80_000, maxRequests: 4, strictMaxBytes: true, strictMaxRequests: true,
  pageBlocks: 7000, maxPageBlocks: 7000, keepPartialOnError: true, keepEmptyOnError: true, fitWindow: true, includeHead: true,
};

export function configureLending(net, fill = backfill) {
  return {
    desktopSnapshot: true,
    rules: { initialState: lendingInitial, reduce: reduceLending },
    period: { lengthMs: HOUR_MS, snapshot: (_, state) => lendingSummary(state) },
    liveQuery: {
      filters: LENDING_FILTERS, intervalMs: 15_000, maxWindowBlocks: 120, fixedInterval: true, retryOversized: true,
      animateCatchUp: false, catchUpOnBackfillError: false, blockTimestamps: true, backfillBudget: history, parse: parseLending,
    },
    async backfill(_, _retained, options) {
      const { logs, ...coverage } = await fill({
        net, ...LENDING_FILTERS[0], ...history, ...options, blockSeconds: options.blockSeconds ?? .49,
      });
      const events = logs.map(log => parseLending(log, {
        now: options.now - (coverage.head - Number(log.blockNumber)) * coverage.blockSeconds * 1000, animate: false,
      })).filter(Boolean);
      return { ...coverage, events };
    },
  };
}

export function createMarketReader(net, publish, {
  rpc = readRpc, bucket = getNetworkBucket(net.key), intervalMs = 60_000,
} = {}) {
  const params = new Map();
  const pending = new Set(), attempted = new Set();
  let controller, timer, ids = [], priced = [], loaded = 0, batches = 0;

  async function read(refresh) {
    if (!controller) return;
    const { signal } = controller;
    const targets = ids.filter(id => !pending.has(id) && (refresh || !attempted.has(id)));
    if (!targets.length) return;
    batches++;
    const batcher = createCallBatcher({ net, rpc, bucket });
    const call = (target, data) => batcher.call(target, data, {
      signal,
      // 批量读取不可用时保留原读数，避免一次刷新拆成多条单项请求。
      beforeSingle() { throw new Error('市场状态批量读取不可用'); },
    });
    const results = await Promise.all(targets.map(async id => {
      pending.add(id);
      attempted.add(id);
      try {
        const known = params.get(id);
        const [paramsData, stateData, priceData] = await Promise.all([
          known ? null : call(LENDING_CONTRACT, MARKET_PARAMS + id.slice(2)),
          call(LENDING_CONTRACT, MARKET_STATE + id.slice(2)),
          known ? call(known.oracle, ORACLE_PRICE) : null,
        ]);
        signal.throwIfAborted();
        const decoded = decodeMarketParams(paramsData);
        if (decoded) params.set(id, decoded);
        const status = decodeMarketState(stateData);
        if (status) loaded++;
        return { kind: 'lendingMarketState', market: id, params: params.get(id), status,
          priceRaw: decodeOraclePrice(priceData), failed: !status || !params.has(id) };
      } catch {
        return { kind: 'lendingMarketState', market: id, failed: true };
      } finally {
        if (!signal.aborted) pending.delete(id);
      }
    }));
    if (!signal.aborted) publish(results);
  }

  return {
    observe(markets) {
      ids = [...markets.keys()];
      priced = ids.filter(id => markets.get(id).priceBase != null);
      void read(false);
    },
    resume() {
      if (priced.length) publish(priced.map(market => ({ kind: 'lendingMarketState', market, resetPriceBase: true })));
      controller = new AbortController();
      timer = setInterval(() => void read(true), intervalMs);
      void read(true);
    },
    suspend() {
      controller?.abort();
      controller = undefined;
      clearInterval(timer);
      pending.clear();
      attempted.clear();
    },
    stats: () => ({ running: !!controller, pending: pending.size, tracked: ids.length, batches, loaded }),
  };
}
