import { TRANSFER_TOPIC } from '../../../src/config.js';

export const quantity = n => '0x' + n.toString(16);
export const word = n => '0x' + n.toString(16).padStart(64, '0');
export const collection = n => '0x' + n.toString(16).padStart(2, '0').repeat(20);
export function mintLog(block, index, at, series = collection(1), tokenId = BigInt(index + 1)) {
  return {
    address: series, blockNumber: quantity(block), logIndex: quantity(index),
    blockTimestamp: quantity(Math.floor(at / 1000)), transactionHash: word(BigInt(block) * 1000n + BigInt(index)),
    topics: [TRANSFER_TOPIC, word(0), word(42), word(tokenId)], data: '0x',
  };
}
