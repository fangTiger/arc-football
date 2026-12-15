import '../market-copy.js';
import { configureBazaar } from './config.js';
import { bazaarHud, bazaarReport } from './hud.js';
import { summarizeBazaar } from './report.js';
import { createInterior } from './scene.js';
import { loadMarketVenue } from '../market-venue.js';

export function loadBazaar(net) {
  const config = configureBazaar(net);
  config.seasonDressing = ({ signal, interior }) => {
    void import('../season-dressing.js').then(({ startSeasonDressing }) =>
      startSeasonDressing({ signal, interior, load: () => import('./season-dressing.js').then(module => module.mountMarketDressing) }),
    ).catch(error => {
      if (!signal.aborted) console.warn('场所节日生命周期加载失败：', error);
    });
  };
  return loadMarketVenue('bazaar', config, context => {
    const interior = createInterior(context);
    return { ...interior, stats: () => ({ ...interior.stats(), pairCache: config.pairs.size }) };
  }, bazaarHud, summarizeBazaar, bazaarReport);
}
