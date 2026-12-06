import { HOUR_MS } from '../hourly.js';
import { getBazaarPairs } from '../bazaar/pairs.js';
import { GOLD_FILTERS, GOLD_PAIR, GOLD_POOLS, goldMapSample } from './filters.js';
import { goldInitial, goldSummary, parseGold, reduceGold } from './rules.js';

export function configureGold(net, pairs = getBazaarPairs(net)) {
  const mainnet = net.key === 'mainnet';
  if (mainnet) for (const pool of GOLD_POOLS) pairs.addVerifiedV3(pool, GOLD_PAIR);
  return {
    rules: { initialState: goldInitial, reduce: reduceGold },
    period: { lengthMs: HOUR_MS, refreshMs: 1000, snapshot: (_, state) => goldSummary(state) },
    liveQuery: { intervalMs: 12_000, filters: mainnet ? GOLD_FILTERS : [],
      parse: (log, { now }) => parseGold(log, { now, pair: pool => pairs.get(pool) ?? GOLD_PAIR }) },
    mapSample: mainnet ? goldMapSample : undefined,
  };
}
