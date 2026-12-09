import { TRANSFER_TOPIC } from '../../../src/config.js';

// 使用脱敏的合成地址、哈希和区块，保留探测到的铸造日志结构。
export const start = Date.UTC(2026, 11, 9, 3, 30);
export const initialHead = 1_060_000;
export const launchTopics = [TRANSFER_TOPIC, '0x' + '0'.repeat(64),
  '0x000000000000000000000000934412cf3a409f009e8c4cc546a4bc03c300e51f'];
const word = n => n.toString(16).padStart(64, '0');
export const hex = n => '0x' + n.toString(16);
export const stamp = block => hex(Math.floor(start / 1000 + (block - initialHead) / 2));
export const tokens = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6'].map(part => '0x' + part.repeat(18) + '7777');
export const sender = '0x' + 'ef'.repeat(20);
export const metadata = [
  ['曙光邮差', 'DAWN'], ['Second Orbit', 'ORBIT'], ['月面信使', 'MOON'], ['<Rocket>\u202E', 'FIRE'], ['微型彗星', 'COMET'], ['纸火箭', 'PAPER'],
];
export const abiName = value => {
  const bytes = Buffer.from(value, 'utf8');
  return '0x' + word(32) + word(bytes.length) + bytes.toString('hex').padEnd(Math.ceil(bytes.length / 32) * 64, '0');
};

function entry(block, address, id, topics, logIndex = 0) {
  return { address, blockNumber: hex(block), blockTimestamp: stamp(block), logIndex: hex(logIndex),
    transactionHash: '0x' + id.repeat(32), topics, data: '0x' + word(100) };
}
export const liveLaunch = entry(initialHead + 32, tokens[3], 'fa', launchTopics);
export const fixtures = [
  entry(initialHead - 22_900, tokens[5], 'f4', launchTopics),
  entry(initialHead - 21_760, tokens[4], 'e4', launchTopics),
  entry(initialHead - 20_000, tokens[2], 'c4', launchTopics),
  entry(initialHead - 1900, tokens[0], 'a4', launchTopics),
  entry(initialHead - 600, tokens[1], 'b4', launchTopics),
  ...[330, 110].map((difference, index) => entry(initialHead - difference, tokens[0], '25',
    [TRANSFER_TOPIC, '0x' + word(42), '0x' + word(13)], index)),
];
