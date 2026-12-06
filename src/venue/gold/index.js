import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureGold } from './config.js';
import { goldHud, goldReport } from './hud.js';
import { goldSummary } from './rules.js';
import { createInterior } from './scene.js';

export function loadGold(net) {
  return loadMarketVenue('gold', configureGold(net), createInterior, goldHud, goldSummary, goldReport, { autoReport: true });
}
