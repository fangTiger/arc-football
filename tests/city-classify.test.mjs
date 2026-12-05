import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { USDC, USDC_NATIVE_LOG, TRANSFER_TOPIC } from '../src/config.js';
import { REGISTRY } from '../src/city/registry.js';
import { classify } from '../src/city/classify.js';

const { mainnet, testnet } = REGISTRY;
const word = (n) => '0x' + n.toString(16).padStart(64, '0');
const topics = Object.fromEntries(Object.entries(mainnet.events).map(([hash, name]) => [name, hash]));
const eurc = Object.keys(mainnet.contracts).find(a => mainnet.contracts[a].symbol === 'EURC');
const escrow = Object.keys(mainnet.contracts).find(a => mainnet.contracts[a].role === 'fx');
const log = (address = USDC, topic = TRANSFER_TOPIC, data = '0x' + (137_300_000).toString(16)) => ({
  address, topics: [topic, word(7130), word(2)], data,
  transactionHash: word(42), blockNumber: '0x10', logIndex: '0x3',
});

test('地址和主题组合覆盖规范列出的全部十三种事件', () => {
  const burn = address => ({ ...log(address, topics.Burn), topics: [topics.Burn, word(7130)] });
  const cases = [
    ['usdc.transfer', log()],
    ['usdc.mint', log(USDC, topics.Mint)],
    ['usdc.burn', burn(USDC)],
    ['usdc.auth', log(USDC, topics.AuthorizationUsed, '0x')],
    ['eurc.transfer', log(eurc)],
    ['eurc.mint', log(eurc, topics.Mint)],
    ['eurc.burn', burn(eurc)],
    ...['TradeRecorded', 'TakerFunded', 'MakerFunded', 'FeesProcessed', 'TradeStatusChanged'].map((name, i) =>
      ['fx.step' + (i + 1), log(escrow, topics[name], i === 3 ? word(0) + word(0).slice(2) : i === 4 ? word(2) : '0x')]),
    ['fx.makerDelegate', { ...log(escrow, topics.MakerDelegateFunded, '0x'),
      topics: [topics.MakerDelegateFunded, word(7130), word(2), word(3)] }],
  ];
  for (const [kind, raw] of cases) assert.equal(classify(raw, mainnet)?.kind, kind);
  assert.equal(classify(cases[7][1], mainnet).payload.quoteId, word(2));
  assert.equal(classify(cases[8][1], mainnet).payload.taker, '0x' + word(2).slice(26));
  assert.equal(classify(cases[9][1], mainnet).payload.maker, '0x' + word(2).slice(26));
  assert.equal(classify(cases[11][1], mainnet).payload.newStatus, 2);
  assert.equal(classify(cases[12][1], mainnet).payload.delegate, '0x' + word(3).slice(26));
  assert.equal(classify(cases[4][1], mainnet).payload.amount, 137.3);
});

test('转账地址、哈希、定点金额和日志标识正确归一化', () => {
  const hash = '0x' + 'aB'.repeat(32);
  const parsed = classify({ ...log(), transactionHash: hash, data: '0x1' }, mainnet);
  assert.deepEqual(parsed, {
    kind: 'usdc.transfer', id: hash.toLowerCase() + ':3', hash: hash.toLowerCase(), block: 16, idx: 3, address: USDC,
    payload: { symbol: 'USDC', from: '0x' + word(7130).slice(26), to: '0x' + word(2).slice(26), amountRaw: 1n, amount: 0.000001 },
  });
});

test('仿冒合约、原生余额日志和不匹配的合约主题计为未知', () => {
  const dropped = {};
  assert.equal(classify({ ...log('0x' + '1'.repeat(40)), symbol: 'USDC' }, mainnet, dropped), null);
  const receipt = JSON.parse(readFileSync(new URL('./fixtures/city/fx-settle.json', import.meta.url)));
  const nativeLogs = receipt.logs.filter(raw => raw.address === USDC_NATIVE_LOG);
  assert.ok(nativeLogs.length > 0);
  for (const raw of nativeLogs) assert.equal(classify(raw, mainnet, dropped), null);
  assert.equal(classify(log(eurc, topics.AuthorizationUsed), mainnet, dropped), null);
  assert.deepEqual(dropped, { unknown: 2 + nativeLogs.length });
});

test('非法数据单独计数，零金额不会混入非法计数', () => {
  const dropped = { invalid: 0, zero: 0, unknown: 0 };
  const malformed = [
    { transactionHash: '0x12' }, { blockNumber: '0x' }, { blockNumber: Symbol('非法区块号') }, { logIndex: '十' }, { data: '0xZ' }, { data: '0x' },
    { address: '0x12' }, { topics: [TRANSFER_TOPIC, '0x1', word(2)] }, { topics: ['0x12', word(1), word(2)] },
  ];
  for (const fields of malformed) assert.equal(classify({ ...log(), ...fields }, mainnet, dropped), null);
  assert.equal(classify(log(USDC, TRANSFER_TOPIC, '0x00'), mainnet, dropped), null);
  assert.deepEqual(dropped, { invalid: malformed.length, zero: 1, unknown: 0 });
});

test('测试网忽略未收录的汇兑合约', () => {
  const dropped = {};
  assert.equal(classify(log(escrow, topics.MakerFunded, '0x'), testnet, dropped), null);
  assert.equal(dropped.unknown, 1);
  assert.equal(classify(log('0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a'), testnet).kind, 'eurc.transfer');
});
