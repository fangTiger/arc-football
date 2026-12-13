import { dockMapSample } from './dock/filters.js';
import { goldMapSample } from './gold/filters.js';
import { apartmentMapSample } from './apartments/filters.js';
import { parseApartment } from './apartments/rules.js';
import { bazaarMapSample } from './bazaar/filters.js';
import { keysMapSample } from './keys/filters.js';
import { postMapSample } from './post/filters.js';
import { agentsMapSample } from './agents/filters.js';
import { galleryMapSample } from './gallery/filters.js';
import { createMapSampler } from './live-query.js';

const apartmentActivity = {
  ...apartmentMapSample,
  arrivalKey(log) {
    const event = parseApartment(log);
    return event?.kind === 'deploy' ? event.sender : null;
  },
};

const venues = [{ id: 'bazaar', mapSample: bazaarMapSample }, { id: 'keys', mapSample: keysMapSample },
  { id: 'gold', mapSample: goldMapSample }, { id: 'apartments', mapSample: apartmentActivity }, { id: 'post', mapSample: postMapSample },
  { id: 'dock', mapSample: dockMapSample }, { id: 'gallery', mapSample: galleryMapSample }, { id: 'agents', mapSample: agentsMapSample }];

// 交易所的地图读数与夜市同为 DEX 成交笔数：复用夜市抽样结果，不另发同样的请求。
const MIRRORS = { bazaar: ['exchange'] };
const SOURCE = { exchange: 'bazaar' };

export function createCitySampler(options) {
  const publish = (id, sample, logs, matched) => {
    options.publish(id, sample, logs, matched);
    for (const mirror of MIRRORS[id] ?? []) options.publish(mirror, sample, logs, matched);
  };
  const sampler = createMapSampler({ ...options, publish, venues });
  return {
    start: sampler.start,
    stop: sampler.stop,
    prioritize(id, sample) {
      if (!sample || (options.now ?? Date.now)() - sample.at > 120_000) sampler.prioritize(SOURCE[id] ?? id);
    },
  };
}
