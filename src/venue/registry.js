import { pickNet } from '../config.js';
import { defineVenue } from './define.js';
import { startVenueTransition } from './transition.js';

const CONSTRUCTION_SIGNS = {
  bridge: { dataKey: 'venueDataBridge', phase: 4 },
  lighthouse: { dataKey: 'venueDataLighthouse', phase: 5 },
  vending: { dataKey: 'venueDataVending', phase: 5 },
  fx: { dataKey: 'venueDataFx', phase: 6 },
};

const loadMint = () => import('./mint/index.js');

export async function loadVenue(id) {
  let venue;
  if (id === 'mint') {
    const { configureMint } = await loadMint();
    const { createInterior, rules, period, backfill, hud, reasonStats, animationStats } = configureMint(pickNet(location.search));
    venue = await defineVenue({ id: 'mint', load: async () => ({ createInterior }), rules, period, backfill, hud })();
    const debug = (window.__debug ??= {});
    const otherVenue = debug.venue;
    debug.venue = name => {
      if (name !== 'mint') return otherVenue?.(name);
      const { state, period: current, history, backfill } = venue.stats();
      const { totals, shift, recentActions } = state;
      const plain = value => JSON.parse(JSON.stringify(value, (_, item) => typeof item === 'bigint' ? String(item) : item));
      return {
        shift: plain({ ...current, ...shift, history }), totals: plain(totals),
        actions: recentActions.length, reasons: reasonStats(), backfill, animation: animationStats(), render: debug.place?.().render,
      };
    };
  } else {
    if (!Object.hasOwn(CONSTRUCTION_SIGNS, id)) return null;
    venue = await defineVenue({ id, sign: CONSTRUCTION_SIGNS[id], load: () => import('./construction.js') })();
  }
  venue.transition = (engine, city, entering, interrupted) => startVenueTransition(engine, city, venue, entering, interrupted);
  return venue;
}
