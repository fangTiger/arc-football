import { assemble } from '../../city/assemble.js';
import { classify } from '../../city/classify.js';
import { BRIDGE_BACKFILL_TOPICS, buildBridgeFilter, REGISTRY } from '../../city/registry.js';
import { backfill } from '../backfill.js';

export const BRIDGE_PERIOD_MS = 60 * 60_000;
export const BRIDGE_LANE_INTERVAL_MS = 10 * 60_000;
const BACKFILL_MINUTES = 30;

export function bridgeBackfillConfig({ net, head, blockSeconds, ...range }) {
  return { id: 'bridge:' + net.key, net, address: buildBridgeFilter(net)?.address ?? [], topics: [BRIDGE_BACKFILL_TOPICS],
    head, blockSeconds, ...range, minutes: BACKFILL_MINUTES, maxBytes: 120_000, strictMaxBytes: true };
}

export function adaptBridgeBackfill(logs, { net, now, fromBlock }) {
  const start = fromBlock == null ? now - BACKFILL_MINUTES * 60_000 : -Infinity;
  const raw = logs.map(log => classify(log, REGISTRY[net.key]))
    .filter(event => event?.kind.startsWith('bridge.') && (event.blockTime == null || event.blockTime >= start));
  return assemble(raw).events.filter(event => event.kind === 'bridge')
    .map(event => ({ ...event, backfilled: true }));
}

export function createBridgeBackfill({ read = backfill, now = Date.now } = {}) {
  const visits = new Map();
  return options => {
    const { net } = options;
    if (options.signal || !visits.has(net.key)) {
      const started = options.now ?? now();
      const result = read(bridgeBackfillConfig(options)).then(({ logs, ...status }) => {
        const events = adaptBridgeBackfill(logs, { net, now: started, fromBlock: options.fromBlock });
        const emptyReason = !events.length && (status.truncated ? '达到回填字节上限'
          : !buildBridgeFilter(net) ? '当前网络没有跨链合约' : '最近 30 分钟未发现可展示的跨链交易');
        return { ...status, events, ...(emptyReason ? { emptyReason } : {}) };
      });
      if (options.signal) return result;
      visits.set(net.key, result);
      void result.catch(() => visits.delete(net.key));
    }
    return visits.get(net.key);
  };
}
