import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureAgents } from './config.js';
import { agentHud, agentReport } from './hud.js';
import { agentSummary } from './rules.js';
import { createInterior } from './scene.js';
import { createAgentSenderReader } from './sender.js';

export function loadAgents(net) {
  const senderReader = createAgentSenderReader(net);
  return loadMarketVenue('agents', configureAgents(net), context => {
    const scene = createInterior(context);
    context.runtime.senderReader = senderReader;
    return {
      ...scene,
      resume() { senderReader.start(context.refreshHud); },
      suspend() { senderReader.stop(); scene.suspend(); },
    };
  }, agentHud, agentSummary, agentReport, { autoReport: true });
}
