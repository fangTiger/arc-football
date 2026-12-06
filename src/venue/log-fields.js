import { isTxHash } from './rules.js';

export const address = value => typeof value === 'string' && /^0x[0-9a-f]{40}$/i.test(value) ? value.toLowerCase() : null;
export const topicAddress = value => typeof value === 'string' && /^0x0{24}[0-9a-f]{40}$/i.test(value) ? '0x' + value.slice(-40).toLowerCase() : null;
export const shortAddress = value => value.slice(0, 6) + '…' + value.slice(-4);

export function words(data, size) {
  if (typeof data !== 'string' || data.length !== 2 + 64 * size || !/^0x[0-9a-f]+$/i.test(data)) return null;
  return data.slice(2).match(/.{64}/g).map(word => BigInt('0x' + word));
}

const quantity = value => typeof value === 'string' && /^0x[0-9a-f]+$/i.test(value) ? Number(value) : NaN;

export function logFields(log, now) {
  if (!log || log.removed || !isTxHash(log.transactionHash)) return null;
  const block = quantity(log.blockNumber), logIndex = quantity(log.logIndex);
  if (!Number.isSafeInteger(block) || !Number.isSafeInteger(logIndex)) return null;
  const at = quantity(log.blockTimestamp) * 1000;
  return { block, at: Number.isSafeInteger(at) ? at : now, ref: { tx: log.transactionHash.toLowerCase(), logIndex } };
}
