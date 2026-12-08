import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureAgents } from './config.js';
import { agentHud, agentReport } from './hud.js';
import { agentSummary } from './rules.js';
import { createInterior } from './scene.js';

export function loadAgents(net) {
  return loadMarketVenue('agents', configureAgents(net), createInterior, agentHud, agentSummary, agentReport, { autoReport: true });
}
