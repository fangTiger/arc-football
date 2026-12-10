import { assemble } from '../../city/assemble.js';
import { classify } from '../../city/classify.js';
import { REGISTRY } from '../../city/registry.js';

export function vaultFilter(net) {
  const bridge = REGISTRY[net.key]?.bridge;
  const address = Object.keys(bridge?.contracts ?? {}).filter(key => bridge.contracts[key].role === 'gateway');
  return { address };
}

export function adaptVaultLogs(logs, { net, at, beforeBlock = Infinity, since = -Infinity, until = Infinity }) {
  const registry = REGISTRY[net.key];
  const raw = logs.filter(log => !log?.removed).map(log => classify(log, registry))
    .filter(event => event && event.block < beforeBlock)
    .map(event => ({ ...event, blockTime: event.blockTime ?? at(event.block) }))
    .filter(event => event.blockTime >= since && event.blockTime <= until);
  return assemble(raw).events.filter(event => event.kind === 'vault');
}
