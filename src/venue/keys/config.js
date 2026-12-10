import { getBazaarPairs } from '../bazaar/pairs.js';
import { parseApproval } from './approval.js';
import { KEYS_FILTERS, keysMapSample } from './filters.js';
import { summarizeKeys } from './report.js';
import { createKeysRules, publishKeyHints, SHIFT_MS } from './rules.js';

export { V4_MANAGER } from '../bazaar/filters.js';
export { parseApproval } from './approval.js';
export { createKeysRules, describeKey, keyTeeth, publishKeyHints, SHIFT_MS } from './rules.js';
export { summarizeKeys } from './report.js';

export { keysMapSample };

export function configureKeys(net, { pairs = getBazaarPairs(net), url = globalThis.location?.href } = {}) {
  return {
    desktopSnapshot: true,
    rules: { ...createKeysRules({ net }), context: () => ({ knownPools: pairs.knownV3Pools() }), publish: publishKeyHints },
    period: { lengthMs: SHIFT_MS, refreshMs: 1000, snapshot: (bounds, state) => summarizeKeys(state, bounds, { net, url }) },
    liveQuery: { filters: net.key === 'mainnet' ? KEYS_FILTERS : [], intervalMs: 12_000, blockTimestamps: true, parse: parseApproval },
    mapSample: net.key === 'mainnet' ? keysMapSample : undefined,
  };
}
