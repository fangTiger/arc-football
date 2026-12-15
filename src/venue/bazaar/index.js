import '../market-copy.js';
import { configureBazaar } from './config.js';
import { bazaarHud, bazaarReport } from './hud.js';
import { summarizeBazaar } from './report.js';
import { createInterior } from './scene.js';
import { loadMarketVenue } from '../market-venue.js';

export async function loadBazaar(net) {
  const config = configureBazaar(net);
  const loadDressing = () => import('./season-dressing.js').then(module => module.mountMarketDressing);
  // 节日进场时先取得陈设，再由室内转场的原有预热编译所有已挂载材质。
  const initial = (await import('../../season/state.js')).getSeasonState().enabled
    ? await Promise.all([import('../season-dressing.js'), loadDressing()]) : null;
  config.seasonDressing = ({ signal, interior }) => {
    if (initial) {
      const [{ startSeasonDressing }, mount] = initial;
      return startSeasonDressing({ signal, interior, load: () => mount });
    }
    void import('../season-dressing.js').then(({ startSeasonDressing }) =>
      startSeasonDressing({ signal, interior, load: loadDressing }),
    ).catch(error => {
      if (!signal.aborted) console.warn('场所节日生命周期加载失败：', error);
    });
  };
  return loadMarketVenue('bazaar', config, context => {
    const interior = createInterior(context);
    return { ...interior, stats: () => ({ ...interior.stats(), pairCache: config.pairs.size }) };
  }, bazaarHud, summarizeBazaar, bazaarReport);
}
