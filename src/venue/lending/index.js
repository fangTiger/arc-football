import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureLending, createMarketReader } from './config.js';
import { lendingHud, lendingReport } from './hud.js';
import { recordLendingVisit } from './map-record.js';
import { lendingSummary, rankedMarkets, utilization } from './rules.js';
import { createInterior } from './scene.js';

export function loadLending(net) {
  return loadMarketVenue('lending', configureLending(net), context => {
    const interior = createInterior(context);
    const reader = createMarketReader(net, context.applyDetails);
    let latest;
    return {
      ...interior,
      apply(actions, state, options) {
        latest = state;
        interior.apply(actions, state, options);
        reader.observe(state.markets);
      },
      resume() { reader.resume(); },
      suspend() {
        reader.suspend();
        interior.suspend();
        const ratios = rankedMarkets(latest).map(({ status }) => utilization(status)).filter(value => value != null);
        recordLendingVisit(net, ratios.length ? Math.max(...ratios) : null);
      },
      stats: () => ({ ...interior.stats(), marketRead: reader.stats() }),
    };
  }, lendingHud, lendingSummary, lendingReport, { autoReport: true });
}
