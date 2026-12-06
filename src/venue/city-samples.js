import { bazaarMapSample } from './bazaar/filters.js';
import { keysMapSample } from './keys/filters.js';
import { createMapSampler } from './live-query.js';

const venues = [{ id: 'bazaar', mapSample: bazaarMapSample }, { id: 'keys', mapSample: keysMapSample }];

export const createCitySampler = options => createMapSampler({ ...options, venues });
