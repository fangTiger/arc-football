import { watchPlace } from '../../city/footprint.js';
import { CITY_WHALE_THRESHOLDS, ZERO } from '../../config.js';
import { lighthouseLanding, lighthouseSeaPosition, lighthousePlacePosition } from '../../venue/lighthouse/rules.js';
import { isTxHash } from '../../venue/rules.js';

const deerByTier = { blue: 4, white: 6, gold: 8 };

export function sleighParties(kind, payload) {
  const address = value => typeof value === 'string' ? value : value?.address ?? value?.raw;
  return {
    from: address(payload.from ?? payload.payer ?? payload.sender ?? payload.depositor ?? (kind === 'mint' ? ZERO : null)),
    to: address(payload.to ?? payload.payee ?? payload.recipient ?? payload.destinationRecipient ?? (kind === 'burn' ? ZERO : null)),
  };
}

export function sleighFlight(show, date, net) {
  const { entry, hash, idx, block, mediumEligible } = show ?? {};
  if (!entry?.payload || !isTxHash(hash) || !Number.isSafeInteger(idx) || idx < 0) return null;
  const { kind, payload } = entry;
  const whale = kind === 'whale';
  const evening = date.getMonth() === 11 && date.getDate() === 24 && date.getHours() >= 18;
  if (!whale && (!evening || mediumEligible === false)) return null;
  const { amount: measured, amountUsd } = payload;
  const { from, to } = sleighParties(kind, payload);
  const amount = measured ?? (kind === 'fx.settle' ? payload.usdcOut :
    kind === 'vault' && payload.usdc ? Number(payload.value) / 1e6 : undefined);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const ref = { tx: hash.toLowerCase(), logIndex: idx };
  const tier = whale ? Object.keys(CITY_WHALE_THRESHOLDS).findLast(key => amountUsd >= CITY_WHALE_THRESHOLDS[key]) : null;
  if (whale && !tier) return null;
  const source = from?.toLowerCase(), target = to?.toLowerCase();
  const sender = source && source !== ZERO ? watchPlace(source, undefined, net) : 'stadium';
  const sea = lighthouseSeaPosition(ref.tx);
  const origin = sender === 'stadium' ? { place: 'sea', position: [sea[0] + 140, 0, sea[2] - 240] }
    : lighthousePlacePosition(sender);
  const landing = whale ? lighthouseLanding({ from: source, to: target, ref }, net)
    : lighthousePlacePosition(entry.place);
  return { origin, landing, ref, block, amount, payload, kind, place: entry.place, tier, deer: whale ? deerByTier[tier] : 1 };
}
