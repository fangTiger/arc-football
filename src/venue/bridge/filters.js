import { assemble } from '../../city/assemble.js';
import { classify } from '../../city/classify.js';
import { BRIDGE_BACKFILL_TOPICS, buildBridgeFilter, REGISTRY } from '../../city/registry.js';
export const BRIDGE_BACKFILL_MINUTES = 30;
export const bridgeSnapshotFilter = net => ({
  address: buildBridgeFilter(net)?.address ?? [], topics: [BRIDGE_BACKFILL_TOPICS],
});

export function adaptBridgeBackfill(logs, { net, now, fromBlock }) {
  const start = fromBlock == null ? now - BRIDGE_BACKFILL_MINUTES * 60_000 : -Infinity;
  const raw = logs.map(log => classify(log, REGISTRY[net.key]))
    .filter(event => event?.kind.startsWith('bridge.') && (event.blockTime == null || event.blockTime >= start));
  return assemble(raw).events.filter(event => event.kind === 'bridge')
    .map(event => ({ ...event, backfilled: true }));
}

