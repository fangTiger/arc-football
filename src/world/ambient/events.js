import { CITY_WHALE_THRESHOLDS } from '../../config.js';

const cooldown = 18_000;
const threshold = CITY_WHALE_THRESHOLDS.blue;

export function createCutGate(placeForKind) {
  let last = -Infinity;
  return (events, now) => {
    if (now - last < cooldown) return null;
    let selected = null, score = -Infinity;
    for (const { kind, payload } of events) {
      if (!payload || !['whale', 'mint', 'burn', 'bridge', 'fx.settle'].includes(kind)) continue;
      const whale = kind === 'whale';
      const amount = kind === 'fx.settle' ? payload.usdcOut : payload.amount;
      const weight = whale ? payload.amountUsd : amount;
      if (!(Number.isFinite(amount) && amount > 0 && Number.isFinite(weight) && weight >= threshold)) continue;
      const followsWhale = selected?.kind === 'whale';
      if ((followsWhale && !whale) || (selected && followsWhale === whale && weight <= score)) continue;
      const place = whale ? payload.landing?.place : placeForKind(kind);
      if (!place) continue;
      selected = { kind, place, amount, symbol: payload.symbol === 'EURC' ? 'EURC' : 'USDC' };
      if (whale) selected.position = payload.landing.position;
      score = weight;
    }
    if (selected) last = now;
    return selected;
  };
}
