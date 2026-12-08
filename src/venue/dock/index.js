import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureDock } from './config.js';
import { dockHud } from './hud.js';
import { dockSummary } from './rules.js';
import { createInterior } from './scene.js';

export function loadDock(net) {
  const config = configureDock(net);
  return loadMarketVenue('dock', config, context => createInterior({ ...context, enrich: config.enrich }), dockHud, dockSummary);
}
