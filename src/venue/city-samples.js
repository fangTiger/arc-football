import { dockMapSample } from './dock/filters.js';
import { goldMapSample } from './gold/filters.js';
import { apartmentMapSample } from './apartments/filters.js';
import { bazaarMapSample } from './bazaar/filters.js';
import { keysMapSample } from './keys/filters.js';
import { postMapSample } from './post/filters.js';
import { createMapSampler } from './live-query.js';

const venues = [{ id: 'bazaar', mapSample: bazaarMapSample }, { id: 'keys', mapSample: keysMapSample },
  { id: 'gold', mapSample: goldMapSample }, { id: 'apartments', mapSample: apartmentMapSample }, { id: 'post', mapSample: postMapSample },
  { id: 'dock', mapSample: dockMapSample }];

export function createCitySampler(options) {
  const sampler = createMapSampler({ ...options, venues });
  return {
    ...sampler,
    prioritize(id, sample) {
      if (!sample || (options.now ?? Date.now)() - sample.at > 120_000) sampler.prioritize(id);
    },
  };
}
