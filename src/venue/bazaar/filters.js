export const V4_MANAGER = '0x8366a39cc670b4001a1121b8f6a443a643e40951';
export const SWAP_V4 = '0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f';
export const SWAP_V3 = '0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67';

export const BAZAAR_FILTERS = [{ topics: [[SWAP_V4, SWAP_V3]] }];

export function matchesSwap(log) {
  const topic = log?.topics?.[0]?.toLowerCase();
  return topic === SWAP_V3 || topic === SWAP_V4 && log.address?.toLowerCase() === V4_MANAGER;
}

export const bazaarMapSample = { filters: BAZAAR_FILTERS, everyMs: 120_000, blocks: 20, matches: matchesSwap };
