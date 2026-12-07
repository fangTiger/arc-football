import { goldMapSample } from './gold/filters.js';
import { apartmentMapSample } from './apartments/filters.js';
import { bazaarMapSample } from './bazaar/filters.js';
import { keysMapSample } from './keys/filters.js';
import { postMapSample } from './post/filters.js';
import { createMapSampler } from './live-query.js';

const venues = [{ id: 'bazaar', mapSample: bazaarMapSample }, { id: 'keys', mapSample: keysMapSample },
  { id: 'gold', mapSample: goldMapSample }, { id: 'apartments', mapSample: apartmentMapSample }, { id: 'post', mapSample: postMapSample }];

export const createCitySampler = options => createMapSampler({ ...options, venues });
