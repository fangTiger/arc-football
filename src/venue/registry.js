import { defineVenue } from './define.js';
import { startVenueTransition } from './transition.js';

const CONSTRUCTION_SIGNS = {
  mint: { dataKey: 'venueDataMint', phase: 3 },
  bridge: { dataKey: 'venueDataBridge', phase: 4 },
  lighthouse: { dataKey: 'venueDataLighthouse', phase: 5 },
  vending: { dataKey: 'venueDataVending', phase: 5 },
  fx: { dataKey: 'venueDataFx', phase: 6 },
};

export async function loadVenue(id) {
  if (!Object.hasOwn(CONSTRUCTION_SIGNS, id)) return null;
  const venue = await defineVenue({ id, sign: CONSTRUCTION_SIGNS[id], load: () => import('./construction.js') })();
  venue.transition = (engine, city, entering, interrupted) => startVenueTransition(engine, city, venue, entering, interrupted);
  return venue;
}
