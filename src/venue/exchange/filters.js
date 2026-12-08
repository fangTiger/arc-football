import { USDC, ZERO } from '../../config.js';
import { bazaarMapSample, SWAP_V3, SWAP_V4, V4_MANAGER } from '../bazaar/filters.js';
import { parseSwap } from '../bazaar/swap.js';
import { address, logFields, topicAddress, words } from '../log-fields.js';
import { isTxHash } from '../rules.js';

export const INITIALIZE_V4 = '0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438';
export const EXCHANGE_FILTERS = [{ address: V4_MANAGER, topics: [[SWAP_V4, INITIALIZE_V4]] }, { topics: [SWAP_V3] }];

export function parseInitialize(log, { now = Date.now() } = {}) {
  const topics = log?.topics;
  if (topics?.[0]?.toLowerCase?.() !== INITIALIZE_V4 || address(log.address) !== V4_MANAGER ||
      topics.length !== 4 || !isTxHash(topics[1])) return null;
  const base = logFields(log, now);
  const currency0 = topicAddress(topics[2]), currency1 = topicAddress(topics[3]);
  const data = words(log.data, 5);
  if (!base || !currency0 || !currency1 || currency0 === currency1 || !data) return null;
  const [fee, spacing, hooks, sqrt, tick] = data;
  const int24 = word => BigInt.asUintN(256, BigInt.asIntN(24, word)) === word;
  if (fee >> 24n || !int24(spacing) || hooks >> 160n || !sqrt || sqrt >> 160n || !int24(tick)) return null;
  const token0 = currency0 === ZERO ? USDC : currency0, token1 = currency1 === ZERO ? USDC : currency1;
  return { ...base, kind: 'listing', version: 'v4', pool: topics[1].toLowerCase(), sender: V4_MANAGER,
    pair: { token0, token1, nativeUsdc: currency0 === ZERO || currency1 === ZERO } };
}

export function parseExchange(log, context) {
  return parseInitialize(log, context) ?? parseSwap(log, context);
}

export const exchangeMapSample = { ...bazaarMapSample };
