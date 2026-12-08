import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureExchange } from './config.js';
import { exchangeHud, exchangeReport } from './hud.js';
import { exchangeSummary } from './rules.js';
import { createInterior } from './scene.js';

export function loadExchange(net) {
  const config = configureExchange(net);
  return loadMarketVenue('exchange', config, context => createInterior({ ...context, supplies: config.supplies, enrich: config.enrich }),
    (data, runtime) => exchangeHud(data, runtime, net), exchangeSummary, exchangeReport, { autoReport: true });
}
