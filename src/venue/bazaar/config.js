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
  function attachPair(event, defer) {
    const { pool } = event;
    const pair = pairs.get(pool);
    const pairPending = pair === undefined && defer(pool, async signal => ({
      kind: 'pair', pool, pair: await pairs.resolve(event, { signal }),
    }));
    return { ...event, pair: pair ?? null, pairPending };
  }

  return {
    desktopSnapshot(events, { defer }) {
      const pending = new Set();
      return events.map(event => attachPair(event, (pool, resolve) => {
        if (pending.has(pool)) return true;
        if (pending.size >= 8) return false;
        pending.add(pool);
        defer(pool, resolve);
        return true;
      }));
    },
    rules: createBazaarRules(),
    period: { lengthMs: NIGHT_MS, refreshMs: 1000, snapshot: (bounds, state) => summarizeBazaar(state, bounds, { net, url }) },
    liveQuery: {
      filters: net.key === 'mainnet' ? BAZAAR_FILTERS : [],
      intervalMs: 12_000,
      blockTimestamps: true,
      deferredLimit: 8,
      parse(log, context) {
        const event = parseSwap(log, context);
        return event && attachPair(event, (pool, resolve) => context.defer(pool, () => resolve(context.signal)));
      },
    },
    mapSample: net.key === 'mainnet' ? bazaarMapSample : undefined,
    pairs,
  };
}
