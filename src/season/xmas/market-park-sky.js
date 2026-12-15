import { bus } from '../../bus.js';
import { getSeasonState } from '../state.js';
import { createXmasHarbor } from './harbor.js';
import { createXmasMarket } from './market.js';
import { createXmasPark, PARK_RINK_CENTER } from './park.js';
import { createXmasSky } from './sky.js';

export function mountXmasMarketParkSky(options) {
  const { camera, carol } = options;
  const market = createXmasMarket(options);
  const park = createXmasPark(options);
  const harbor = createXmasHarbor(options);
  const sky = createXmasSky(options);
  const effects = [market, park, harbor, sky];
  const off = bus.on('season:startup-raw', ({ events, at }) => park.ingest(events, at));
  const debug = window.__debug ??= {};
  const snapshot = () => ({ market: market.snapshot(), park: park.snapshot(), harbor: harbor.snapshot(), sky: sky.snapshot() });
  debug.xmasMarketParkSky = snapshot;
  return {
    update(now, wall) {
      const { date } = getSeasonState();
      const { x, y, z } = camera.position;
      const marketDistance = camera.position.distanceTo(market.center);
      const rinkDistance = Math.hypot(x - PARK_RINK_CENTER[0], y, z - PARK_RINK_CENTER[1]);
      carol.setDistances(marketDistance, rinkDistance);
      for (const effect of effects) effect.update(now, wall, date);
    },
    dispose() {
      off();
      for (const effect of effects) effect.dispose();
      if (debug.xmasMarketParkSky === snapshot) delete debug.xmasMarketParkSky;
    },
  };
}
