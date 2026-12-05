import { pickNet } from '../config.js';
import { defineVenue } from './define.js';
import { startVenueTransition } from './transition.js';

const CONSTRUCTION_SIGNS = {
  lighthouse: { dataKey: 'venueDataLighthouse', phase: 5 },
  vending: { dataKey: 'venueDataVending', phase: 5 },
  fx: { dataKey: 'venueDataFx', phase: 6 },
};

const loadMint = () => import('./mint/index.js');
const loadBridge = () => import('./bridge/index.js');
const plain = value => JSON.parse(JSON.stringify(value, (_, item) => typeof item === 'bigint' ? String(item) : item));

export async function loadVenue(id) {
  let venue;
  if (id === 'mint') {
    const { configureMint } = await loadMint();
    const { createInterior, rules, period, backfill, hud, animationStats } = configureMint(pickNet(location.search));
    venue = await defineVenue({ id: 'mint', load: async () => ({ createInterior }), rules, period, backfill, hud })();
    const debug = (window.__debug ??= {});
    const otherVenue = debug.venue;
    debug.venue = name => {
      if (name !== 'mint') return otherVenue?.(name);
      const { state, period: current, history, backfill } = venue.stats();
      const { totals, shift, recentActions } = state;
      return {
        shift: plain({ ...current, ...shift, history }), totals: plain(totals),
        actions: recentActions.length, reasons: recentActions.reduce((counts, { supplyReason }) => {
          counts[supplyReason] = (counts[supplyReason] ?? 0) + 1;
          return counts;
        }, {}), backfill, animation: animationStats(), render: debug.place?.().render,
      };
    };
  } else if (id === 'bridge') {
    const { configureBridge } = await loadBridge();
    const { createInterior, rules, period, backfill, hud, vehicleStats } = configureBridge(pickNet(location.search));
    venue = await defineVenue({ id, load: async () => ({ createInterior }), rules, period, backfill, hud })();
    const debug = (window.__debug ??= {});
    const otherVenue = debug.venue;
    debug.venue = name => {
      if (name !== id) return otherVenue?.(name);
      const { state, period, history, backfill } = venue.stats();
      return {
        period: { ...period, history: history.map(({ start, end, empty }) => ({ start, end, empty })) },
        totals: plain(state.totals), lanes: state.lanes, vehicles: vehicleStats(), backfill,
        render: debug.place?.().render,
      };
    };
  } else {
    if (!Object.hasOwn(CONSTRUCTION_SIGNS, id)) return null;
    venue = await defineVenue({ id, sign: CONSTRUCTION_SIGNS[id], load: () => import('./construction.js') })();
  }
  venue.transition = (engine, city, entering, interrupted) => startVenueTransition(engine, city, venue, entering, interrupted);
  return venue;
}
