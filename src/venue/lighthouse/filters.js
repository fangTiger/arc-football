import { whale } from '../../city/whale.js';
import { parseLog } from '../../chain/parse.js';
import { REGISTRY } from '../../city/registry.js';
import { TRANSFER_TOPIC } from '../../config.js';

export function lighthouseFilter(net) {
  const registry = REGISTRY[net.key];
  const address = Object.keys(registry.contracts).filter(key => ['usdc', 'eurc'].includes(registry.contracts[key].role));
  return { address, topics: [TRANSFER_TOPIC] };
}

export function adaptWhales(logs, { net, at }) {
  const contracts = REGISTRY[net.key].contracts;
  return logs.flatMap(log => {
    const address = log.address?.toLowerCase();
    const token = contracts[address];
    if (log.removed || !['usdc', 'eurc'].includes(token?.role) || log.topics?.[0]?.toLowerCase() !== TRANSFER_TOPIC) return [];
    const transfer = parseLog(log, 0, token.decimals);
    if (!Number.isSafeInteger(transfer?.block) || !Number.isSafeInteger(transfer.idx)) return [];
    const { id, hash, idx, block, blockTime, from, to, amountRaw, amount } = transfer;
    const event = whale({ id, hash, idx, block, address, kind: token.role + '.transfer', blockTime: blockTime ?? at(block),
      payload: { from, to, amountRaw, amount, symbol: token.symbol } });
    return event ? [{ ...event, backfilled: true }] : [];
  });
}
