import { assemble } from '../../city/assemble.js';
import { classify } from '../../city/classify.js';
import { REGISTRY } from '../../city/registry.js';
import { USDC, TRANSFER_TOPIC } from '../../config.js';

export function vendingAuthorizationFilter(net) {
  const topic = Object.keys(REGISTRY[net.key].events).find(key => REGISTRY[net.key].events[key] === 'AuthorizationUsed');
  return { address: USDC, topics: [topic] };
}

export function vendingTransferFilters(authorizations) {
  const payers = [...new Set(authorizations.map(({ payload }) => '0x' + payload.authorizer.slice(2).padStart(64, '0')))];
  const filters = [];
  for (let i = 0; i < payers.length; i += 10) filters.push({ address: USDC, topics: [TRANSFER_TOPIC, payers.slice(i, i + 10)] });
  return filters;
}

export function classifyVendingLogs(logs, { net, at, since = -Infinity }) {
  return logs.filter(log => !log?.removed).map(log => classify(log, REGISTRY[net.key])).filter(Boolean)
    .map(event => ({ ...event, blockTime: event.blockTime ?? at(event.block) }))
    .filter(event => event.blockTime >= since);
}

export function adaptVendingEvents(events) {
  return assemble(events).events.filter(event => event.kind === 'x402')
    .map(event => ({ ...event, backfilled: true }));
}
