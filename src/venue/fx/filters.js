import { REGISTRY } from '../../city/registry.js';
import { classify } from '../../city/classify.js';

export function fxFilter(net) {
  const address = Object.keys(REGISTRY[net.key].contracts).find(key => REGISTRY[net.key].contracts[key].role === 'fx');
  return { address };
}

export function classifyFxLogs(logs, { net, at, since = -Infinity }) {
  return logs.filter(log => !log?.removed).map(log => classify(log, REGISTRY[net.key])).filter(Boolean)
    .map(event => ({ ...event, backfilled: true, blockTime: event.blockTime ?? at(event.block) }))
    .filter(event => event.blockTime >= since);
}
