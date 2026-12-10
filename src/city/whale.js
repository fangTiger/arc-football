import { CITY_WHALE_THRESHOLDS, EURC_FALLBACK_RATE } from '../config.js';

const SCALE = 1_000_000n;
const tiers = Object.entries(CITY_WHALE_THRESHOLDS).reverse()
  .map(([tier, threshold]) => [tier, BigInt(threshold) * SCALE * SCALE]);

export function whale(event, lastSettle) {
  const eurc = event.kind === 'eurc.transfer';
  const knownRate = lastSettle?.rate;
  const estimated = eurc && !(Number.isFinite(knownRate) && knownRate > 0);
  const rate = eurc ? (estimated ? EURC_FALLBACK_RATE : knownRate) : 1;
  const usdRaw = event.payload.amountRaw * BigInt(Math.round(rate * Number(SCALE)));
  const tier = tiers.find(([, threshold]) => usdRaw >= threshold)?.[0];
  if (!tier) return null;
  const { id, hash, block, idx, address } = event;
  const payload = { ...event.payload, tier, amountUsd: Number(usdRaw) / Number(SCALE * SCALE), estimated };
  const large = { kind: 'whale', id: id + ':whale', hash, block, idx, address, payload };
  if (event.blockTime != null) large.blockTime = event.blockTime;
  return large;
}
