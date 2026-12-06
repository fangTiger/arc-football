import { BAZAAR_FILTERS, bazaarMapSample } from './filters.js';
import { getBazaarPairs } from './pairs.js';
import { summarizeBazaar } from './report.js';
import { createBazaarRules, NIGHT_MS } from './rules.js';
import { parseSwap } from './swap.js';

export { parseSwap, describeSwap } from './swap.js';
export { createBazaarRules, NIGHT_MS } from './rules.js';
export { createPairCache } from './pairs.js';
export { summarizeBazaar } from './report.js';

export { bazaarMapSample };

export function configureBazaar(net, { pairs = getBazaarPairs(net), url = globalThis.location?.href } = {}) {
  return {
    rules: createBazaarRules(),
    period: { lengthMs: NIGHT_MS, refreshMs: 1000, snapshot: (bounds, state) => summarizeBazaar(state, bounds, { net, url }) },
    liveQuery: {
      filters: net.key === 'mainnet' ? BAZAAR_FILTERS : [],
      intervalMs: 12_000,
      blockTimestamps: true,
      deferredLimit: 8,
      parse(log, context) {
        const event = parseSwap(log, context);
        if (!event) return null;
        const { pool } = event;
        const pair = pairs.get(pool);
        const pairPending = pair === undefined && context.defer(pool, async () => ({
          kind: 'pair', pool, pair: await pairs.resolve(event, context),
        }));
        return { ...event, pair: pair ?? null, pairPending };
      },
    },
    mapSample: net.key === 'mainnet' ? bazaarMapSample : undefined,
    pairs,
  };
}
