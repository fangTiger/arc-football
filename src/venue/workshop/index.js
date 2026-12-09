import '../market-copy.js';
import './copy.js';
import './style.css';
import { loadMarketVenue } from '../market-venue.js';
import { configureWorkshop } from './config.js';
import { workshopHud, workshopReport } from './hud.js';
import { createNameReader } from './names.js';
import { workshopSummary } from './rules.js';
import { createInterior } from './scene.js';

const readName = createNameReader();
const names = new Map();

export function loadWorkshop(net) {
  return loadMarketVenue('workshop', configureWorkshop(net), context => {
    const interior = createInterior(context);
    const { runtime, refreshHud } = context;
    let controller;
    runtime.names = net.key === 'mainnet' ? names : new Map();
    runtime.lookup = async address => {
      if (!controller || !address || runtime.names.has(address)) return;
      if (net.key !== 'mainnet') {
        runtime.names.set(address, null);
        refreshHud();
        return;
      }
      const { signal } = controller;
      names.set(address, await readName(address, signal));
      if (!signal.aborted) refreshHud();
    };
    return {
      ...interior,
      resetHudOnSuspend: true,
      resume() { controller = new AbortController(); interior.resume(); },
      suspend() { controller?.abort(); controller = undefined; interior.suspend(); },
    };
  }, workshopHud, state => workshopSummary(state, Date.now()), workshopReport, { autoReport: true });
}
