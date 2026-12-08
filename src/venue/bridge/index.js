import { BRIDGE_LANE_INTERVAL_MS, BRIDGE_PERIOD_MS, createBridgeBackfill } from './config.js';
import { bridgeHud } from './hud.js';
import { createBridgeRules } from './rules.js';
import { createInterior } from './scene.js';
import './bridge.css';

const readBackfill = createBridgeBackfill();

export function configureBridge(net) {
  const runtime = {};
  return {
    createInterior: context => createInterior({ ...context, runtime }),
    rules: createBridgeRules(),
    period: { lengthMs: BRIDGE_PERIOD_MS, refreshMs: BRIDGE_LANE_INTERVAL_MS },
    backfill: (_, _retained, options) => readBackfill({ net, ...options }),
    hud: data => bridgeHud(data, runtime),
    vehicleStats: () => runtime.vehicles?.() ?? { active: 0, queued: 0, played: 0, ramping: 0 },
    stats: () => runtime.stats?.() ?? { headlights: 0, beacon: false },
  };
}
