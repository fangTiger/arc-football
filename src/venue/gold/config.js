import { HOUR_MS } from '../hourly.js';
import { backfill } from '../backfill.js';
import { SWAP_V3 } from '../bazaar/filters.js';
import { getBazaarPairs } from '../bazaar/pairs.js';
import { GOLD_FILTERS, GOLD_PAIR, GOLD_POOLS, goldMapSample } from './filters.js';
import { goldInitial, goldSummary, parseGold, reduceGold } from './rules.js';

export const GOLD_BACKFILL_BUDGET = Object.freeze({
  minutes: 10, maxBytes: 80_000, maxRequests: 4, strictMaxBytes: true, pageBlocks: 400,
});

export function configureGold(net, pairs = getBazaarPairs(net)) {
  const mainnet = net.key === 'mainnet';
  if (mainnet) for (const pool of GOLD_POOLS) pairs.addVerifiedV3(pool, GOLD_PAIR);
  const backfillBudget = { ...GOLD_BACKFILL_BUDGET };
  const parse = (log, { now }) => parseGold(log, { now, pair: pool => pairs.get(pool) ?? GOLD_PAIR });
  return {
    desktopSnapshot: true,
    rules: { initialState: goldInitial, reduce: reduceGold },
    period: { lengthMs: HOUR_MS, refreshMs: 1000, snapshot: (_, state) => goldSummary(state) },
    liveQuery: { intervalMs: 12_000, filters: mainnet ? GOLD_FILTERS : [], parse },
    backfillBudget,
    backfill: mainnet ? async (_, _retained, options) => {
      const { logs, ...stats } = await backfill({ net, address: GOLD_POOLS, topics: [SWAP_V3],
        ...backfillBudget, keepPartialOnError: true, ...options });
      return { ...stats, events: logs.map(log => parse(log, options)).filter(Boolean) };
    } : undefined,
    mapSample: mainnet ? goldMapSample : undefined,
  };
}
