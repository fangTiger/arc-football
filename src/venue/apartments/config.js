import { HOUR_MS } from '../hourly.js';
import { backfill } from '../backfill.js';
import { APARTMENT_FILTERS, ENTRY_POINT, apartmentMapSample } from './filters.js';
import { apartmentInitial, apartmentSummary, parseApartment, reduceApartments } from './rules.js';

export const APARTMENT_BACKFILL_BUDGET = Object.freeze({
  minutes: 10, maxBytes: 60_000, maxRequests: 4, strictMaxBytes: true, pageBlocks: 400,
});

export function configureApartments(net) {
  const mainnet = net.key === 'mainnet';
  const backfillBudget = { ...APARTMENT_BACKFILL_BUDGET };
  return {
    desktopSnapshot: true,
    rules: { initialState: apartmentInitial, reduce: reduceApartments },
    period: { lengthMs: HOUR_MS, refreshMs: 1000, snapshot: (_, state) => apartmentSummary(state) },
    liveQuery: { intervalMs: 12_000, filters: mainnet ? APARTMENT_FILTERS : [], parse: parseApartment },
    backfillBudget,
    backfill: mainnet ? async (_, _retained, options) => {
      const { logs, ...stats } = await backfill({ net, address: ENTRY_POINT, ...backfillBudget, keepPartialOnError: true, ...options });
      return { ...stats, events: logs.map(log => parseApartment(log, { now: options.now })).filter(Boolean) };
    } : undefined,
    mapSample: mainnet ? apartmentMapSample : undefined,
  };
}
