import { rpc } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { backfill } from '../backfill.js';
import { getBazaarPairs } from '../bazaar/pairs.js';
import { GOLD_PAIR, GOLD_POOLS } from '../gold/filters.js';
import { eventOrder, HOUR_MS } from '../hourly.js';
import { words } from '../log-fields.js';
import { TOKENS, USYC } from '../venue-tokens.js';
import { EXCHANGE_FILTERS, exchangeMapSample, parseExchange } from './filters.js';
import { exchangeInitial, exchangeQuote, exchangeSummary, rankQuotes, reduceExchange } from './rules.js';

export const EXCHANGE_BACKFILL_BUDGET = Object.freeze({
  minutes: 5, maxBytes: 150_000, maxRequests: 6, strictMaxBytes: true, pageBlocks: 130, keepPartialOnError: true, fitWindow: true,
});
export const EXCHANGE_ASSETS = [USYC, ...['cirBTC', 'WETH', 'EURC'].map(symbol =>
  Object.keys(TOKENS).find(id => TOKENS[id].symbol === symbol))];

export function configureExchange(net, {
  pairs = getBazaarPairs(net), fill = backfill, read = async (to, data, signal) => {
    await getNetworkBucket(net.key).acquire('venue', signal);
    signal?.throwIfAborted();
    return rpc(net.rpc, 'eth_call', [{ to, data }, 'latest'], undefined, undefined, 2048, signal, { immutable: true });
  },
} = {}) {
  const mainnet = net.key === 'mainnet';

  const lookupPair = pool => GOLD_POOLS.includes(pool) ? GOLD_PAIR : pairs.get(pool);
  function baseToken(pair) {
    const quote = exchangeQuote(pair);
    if (quote && pair.token0 !== pair.token1) return pair.token0 === quote ? pair.token1 : pair.token0;
  }
  function knownDecimals(pair) {
    const base = baseToken(pair);
    return base && (TOKENS[base]?.decimals ?? pairs.getDecimals?.(base));
  }

  function attachPair(event, animate) {
    if (!event) return null;
    if (event.kind === 'listing') {
      pairs.addV4?.(event.pool, event.pair);
      return event;
    }
    const pair = lookupPair(event.pool);
    return { ...event, pair, decimals: knownDecimals(pair), animate };
  }

  async function identifyPools(state, signal, apply) {
    const queue = new Map();
    for (const trade of state.pending.values()) {
      if (trade.pair) continue;
      const entry = queue.get(trade.pool) ?? { trade, count: 0 };
      entry.count++;
      queue.set(trade.pool, entry);
    }
    await Promise.all([...queue.values()].sort((a, b) => b.count - a.count).map(async ({ trade }) => {
      signal.throwIfAborted();
      const { pool } = trade;
      const cached = lookupPair(pool);
      if (!cached && pairs.has?.(pool)) return;
      const pair = cached ?? await pairs.resolve(trade, { signal });
      if (pair && !signal.aborted) apply([{ kind: 'details', pool, pair, decimals: knownDecimals(pair), events: [] }]);
    }));
  }

  async function identifyDecimals(state, signal, apply) {
    const queue = new Map();
    for (const row of rankQuotes(state)) {
      const { base } = row.latest;
      if (TOKENS[base]?.decimals === undefined && !queue.has(base)) queue.set(base, []);
    }
    // 上一时段的回填成交也可能提供本次进场的涨跌基准，排在本时段成交之后。
    for (const trade of state.pending.values()) {
      if (!trade.base) continue;
      if (!queue.has(trade.base)) queue.set(trade.base, []);
      queue.get(trade.base).push(trade);
    }
    await Promise.all([...queue].map(async ([token, trades]) => {
      if (!trades.length) return;
      signal.throwIfAborted();
      const decimals = await pairs.resolveDecimals(token, { signal });
      if (decimals !== undefined && !signal.aborted) {
        apply([{ kind: 'details', events: trades.map(trade => ({ ...trade, decimals })) }]);
      }
    }));
  }

  return {
    snapshot: events => events.map(event => attachPair(event, false)),
    rules: { initialState: exchangeInitial, reduce: reduceExchange },
    period: { lengthMs: HOUR_MS, snapshot: (_, state) => exchangeSummary(state) },
    liveQuery: {
      filters: mainnet ? EXCHANGE_FILTERS : [], intervalMs: 12_000, retryOversized: true,
      animateCatchUp: false, backfillBudget: EXCHANGE_BACKFILL_BUDGET, parse: (log, context) => attachPair(parseExchange(log, context), context.animate),
    },
    backfill: mainnet ? async (_, _retained, options) => {
      const [primary, companion] = EXCHANGE_FILTERS;
      const { logs, ...coverage } = await fill({
        net, ...primary, ...EXCHANGE_BACKFILL_BUDGET, ...options, companion, topicsOnly: true, includeHead: true,
      });
      // 按链上顺序处理历史日志，先登记的池键可以直接用于此后的成交。
      const events = logs.sort((a, b) => eventOrder(
        { block: Number(a.blockNumber), ref: { logIndex: Number(a.logIndex) } },
        { block: Number(b.blockNumber), ref: { logIndex: Number(b.logIndex) } },
      )).map(log => attachPair(parseExchange(log, {
        now: options.now - (coverage.head - Number(log.blockNumber)) * coverage.blockSeconds * 1000,
      }), false)).filter(Boolean);
      return { ...coverage, events };
    } : undefined,
    // 回填入账后按优先级同时提交两种补查，同一窗口的请求可共用一批。
    enrich: mainnet ? (state, signal, apply) => Promise.all([
      identifyPools(state, signal, apply), identifyDecimals(state, signal, apply),
    ]) : undefined,
    supplies: mainnet ? async signal => Object.fromEntries(await Promise.all(EXCHANGE_ASSETS.map(async token => {
      try {
        const result = await read(token, '0x18160ddd', signal);
        return [token, words(result, 1)?.[0]];
      } catch (error) {
        signal?.throwIfAborted();
        return [token, undefined];
      }
    }))) : undefined,
    mapSample: mainnet ? exchangeMapSample : undefined,
  };
}
