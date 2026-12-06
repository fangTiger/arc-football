import { HOUR_MS } from '../hourly.js';
import { APARTMENT_FILTERS, apartmentMapSample } from './filters.js';
import { apartmentInitial, apartmentSummary, parseApartment, reduceApartments } from './rules.js';

export function configureApartments(net) {
  const mainnet = net.key === 'mainnet';
  return {
    rules: { initialState: apartmentInitial, reduce: reduceApartments },
    period: { lengthMs: HOUR_MS, refreshMs: 1000, snapshot: (_, state) => apartmentSummary(state) },
    liveQuery: { intervalMs: 12_000, filters: mainnet ? APARTMENT_FILTERS : [], parse: parseApartment },
    mapSample: mainnet ? apartmentMapSample : undefined,
  };
}
