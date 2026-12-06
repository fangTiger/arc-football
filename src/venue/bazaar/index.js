import '../market-copy.js';
import { configureBazaar } from './config.js';
import { bazaarHud, bazaarReport } from './hud.js';
import { summarizeBazaar } from './report.js';
import { createInterior } from './scene.js';
import { loadMarketVenue } from '../market-venue.js';

export function loadBazaar(net) {
  const config = configureBazaar(net);
  return loadMarketVenue('bazaar', config, context => {
    const interior = createInterior(context);
    return { ...interior, stats: () => ({ ...interior.stats(), pairCache: config.pairs.size }) };
  }, bazaarHud, summarizeBazaar, bazaarReport);
}
