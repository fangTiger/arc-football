import { readFileSync } from 'node:fs';

const { incoming: [letter] } = JSON.parse(readFileSync(new URL('./city/post.json', import.meta.url)));

export function postIn(block, at, index = 0) {
  return {
    ...letter, blockNumber: '0x' + block.toString(16), blockTimestamp: '0x' + Math.floor(at / 1000).toString(16),
    transactionHash: '0x' + block.toString(16).padStart(64, '0'), logIndex: '0x' + index.toString(16),
    data: letter.data.slice(0, -64) + at.toString(16).padStart(64, '0'),
  };
}

export function tenMinuteCoverage(toMs, toBlock = 2000) {
  return { fromBlock: toBlock - 1199, toBlock, fromMs: toMs - 600_000, toMs, minutes: 10 };
}
