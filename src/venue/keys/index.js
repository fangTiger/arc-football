import '../market-copy.js';
import '../key-hints.js';
import { configureKeys } from './config.js';
import { keysHud, keysReport } from './hud.js';
import { summarizeKeys } from './report.js';
import { createInterior } from './scene.js';
import { loadMarketVenue } from '../market-venue.js';

export function loadKeys(net) {
  return loadMarketVenue('keys', configureKeys(net), createInterior, keysHud, summarizeKeys, keysReport);
}
