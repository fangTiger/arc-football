import { pickNet } from '../config.js';
import { defineVenue } from './define.js';
import { startVenueTransition } from './transition.js';

const loadMint = () => import('./mint/index.js');
const loadBridge = () => import('./bridge/index.js');
let lighthouse;

function exposeAmbient(venue) {
  const debug = window.__debug;
  const read = debug.venue;
  const point = debug.ambientPoint;
  const framing = debug.ambientFraming;
  debug.venue = name => {
    const result = read?.(name);
    return name === venue.id && result ? { ...result, ambient: venue.ambientStats() } : result;
  };
  debug.ambientPoint = (name, bounds) => name === venue.id ? venue.ambientPoint(bounds) : point?.(name, bounds);
  debug.ambientFraming = name => name === venue.id ? venue.ambientFraming() : framing?.(name);
  return venue;
}
const plain = value => JSON.parse(JSON.stringify(value, (_, item) => typeof item === 'bigint' ? String(item) : item));

export async function loadVenue(id, city, feedStatus) {
  if (id === 'xmas-house') return city.loadHouse(startVenueTransition);
  if (id === 'lighthouse') {
    lighthouse ??= import('./lighthouse/index.js')
      .then(({ loadLighthouse }) => loadLighthouse(city, pickNet(location.search)))
      .then(exposeAmbient)
      .catch(error => { lighthouse = null; throw error; });
    return lighthouse;
  }
  let venue;
  if (id === 'mint') {
    const { configureMint } = await loadMint();
    const { createInterior, rules, period, backfill, hud, desktopSnapshot, animationStats, interiorStats } = configureMint(pickNet(location.search));
    venue = await defineVenue({ id, load: async () => ({ createInterior }), rules, period, backfill, hud, desktopSnapshot,
      history: { kinds: ['mint', 'burn', 'supply.reason'], minutes: 60 } })();
    const debug = (window.__debug ??= {});
    const otherVenue = debug.venue;
    debug.venue = name => {
      if (name !== 'mint') return otherVenue?.(name);
      const { state, period: current, history, backfill, replayed } = venue.stats();
      const { totals, shift, recentActions } = state;
      return {
        shift: plain({ ...current, ...shift, history }), totals: plain(totals),
        actions: recentActions.length, reasons: recentActions.reduce((counts, { supplyReason }) => {
          counts[supplyReason] = (counts[supplyReason] ?? 0) + 1;
          return counts;
        }, {}), backfill, replayed, animation: animationStats(), ...interiorStats(), render: debug.place?.().render,
      };
    };
  } else if (id === 'bridge') {
    const { configureBridge } = await loadBridge();
    const { createInterior, rules, period, backfill, hud, vehicleStats, stats } = configureBridge(pickNet(location.search));
    venue = await defineVenue({ id, load: async () => ({ createInterior }), rules, period, backfill, hud, snapshot: true,
      history: { kinds: ['bridge'], minutes: 60, source: 'bridge' } })();
    const debug = (window.__debug ??= {});
    const otherVenue = debug.venue;
    debug.venue = name => {
      if (name !== id) return otherVenue?.(name);
      const { state, period, history, backfill, replayed } = venue.stats();
      return {
        period: { ...period, history: history.map(({ start, end, empty }) => ({ start, end, empty })) },
        totals: plain(state.totals), lanes: state.lanes, vehicles: vehicleStats(), backfill, replayed,
        ...stats(),
        render: debug.place?.().render,
      };
    };
  } else if (id === 'vending') {
    const { loadVending } = await import('./vending/index.js');
    venue = await loadVending(pickNet(location.search));
  } else if (id === 'vault') {
    const { loadVault } = await import('./vault/index.js');
    venue = await loadVault(pickNet(location.search));
  } else if (id === 'fx') {
    const { loadFx } = await import('./fx/index.js');
    venue = await loadFx(pickNet(location.search), feedStatus);
  } else if (id === 'bazaar') {
    const { loadBazaar } = await import('./bazaar/index.js');
    venue = await loadBazaar(pickNet(location.search));
  } else if (id === 'keys') {
    const { loadKeys } = await import('./keys/index.js');
    venue = await loadKeys(pickNet(location.search));
  } else if (id === 'gold') {
    const { loadGold } = await import('./gold/index.js');
    venue = await loadGold(pickNet(location.search));
  } else if (id === 'launchpad') {
    const { loadLaunchpad } = await import('./launchpad/index.js');
    venue = await loadLaunchpad(pickNet(location.search));
  } else if (id === 'workshop') {
    const { loadWorkshop } = await import('./workshop/index.js');
    venue = await loadWorkshop(pickNet(location.search));
  } else if (id === 'lending') {
    const { loadLending } = await import('./lending/index.js');
    venue = await loadLending(pickNet(location.search));
  } else if (id === 'council') {
    const { loadCouncil } = await import('./council/index.js');
    venue = await loadCouncil(pickNet(location.search));
  } else if (id === 'agents') {
    const { loadAgents } = await import('./agents/index.js');
    venue = await loadAgents(pickNet(location.search));
  } else if (id === 'gallery') {
    const { loadGallery } = await import('./gallery/index.js');
    venue = await loadGallery(pickNet(location.search));
  } else if (id === 'exchange') {
    const { loadExchange } = await import('./exchange/index.js');
    venue = await loadExchange(pickNet(location.search));
  } else if (id === 'dock') {
    const { loadDock } = await import('./dock/index.js');
    venue = await loadDock(pickNet(location.search));
  } else if (id === 'cinema') {
    const { loadCinema } = await import('./cinema/index.js');
    venue = await loadCinema();
  } else if (id === 'newsstand') {
    const { loadNewsstand } = await import('./newsstand/index.js');
    venue = await loadNewsstand();
  } else if (id === 'post') {
    const { loadPost } = await import('./post/index.js');
    venue = await loadPost(pickNet(location.search));
  } else if (id === 'arcade') {
    const { loadArcade } = await import('./arcade/index.js');
    venue = await loadArcade();
  } else if (id === 'apartments') {
    const { loadApartments } = await import('./apartments/index.js');
    venue = await loadApartments(pickNet(location.search));
  } else return null;
  venue.transition = (engine, city, entering, interrupted) => startVenueTransition(engine, city, venue, entering, interrupted);
  return exposeAmbient(venue);
}
