import { REGISTRY } from '../../city/registry.js';

export const PERMIT2 = '0x000000000022d473030f116ddee9f6b43ac78ba3';
export const APPROVAL = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925';
export const PERMIT2_APPROVAL = '0xda9fa7c1b00402c17d0161b249b1ab8bbec047c5a52207b9c112deffd817036b';
const APPROVAL_TOKENS = Object.keys(REGISTRY.mainnet.contracts)
  .filter(address => ['USDC', 'EURC'].includes(REGISTRY.mainnet.contracts[address].symbol));
export const KEYS_FILTERS = [{ address: [...APPROVAL_TOKENS, PERMIT2], topics: [[APPROVAL, PERMIT2_APPROVAL]] }];

export function matchesApproval(log) {
  const topic = log?.topics?.[0]?.toLowerCase(), emitter = log?.address?.toLowerCase();
  return topic === APPROVAL && APPROVAL_TOKENS.includes(emitter) || topic === PERMIT2_APPROVAL && emitter === PERMIT2;
}

export const keysMapSample = { filters: KEYS_FILTERS, everyMs: 120_000, blocks: 20, matches: matchesApproval };
