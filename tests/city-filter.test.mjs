import { toEventSelector } from 'viem';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REGISTRY, buildL0Filter } from '../src/city/registry.js';
import { NETS, TRANSFER_TOPIC, USDC_NATIVE_LOG, USDC } from '../src/config.js';
import { legacyFeedReducer } from './helpers/legacy-feed.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/merged-30.json', import.meta.url)));

test('主网的三个地址和十个主题在同一次合并查询', () => {
  const [filter, ...rest] = buildL0Filter(NETS.mainnet);
  assert.equal(rest.length, 0);
  assert.deepEqual(filter.address, fixture.filter.address.map(addr => addr.toLowerCase()));
  const delegated = toEventSelector('MakerDelegateFunded(uint256,address,address)');
  assert.equal(REGISTRY.mainnet.events[delegated], 'MakerDelegateFunded', delegated);
  assert.deepEqual(new Set(filter.topics[0]), new Set([...fixture.filter.topics[0], delegated]));
  assert.ok(!filter.address.includes(USDC_NATIVE_LOG));
});

test('测试网仅查询两个代币地址', () => {
  const [filter] = buildL0Filter(NETS.testnet);
  assert.deepEqual(filter.address, [USDC, '0x89b50855aa3be2f677cd6303cec089b5f319d72a']);
  assert.ok(filter.topics[0].includes(TRANSFER_TOPIC));
});

test('十一种主题拆成两次查询并告警', t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const registry = REGISTRY.mainnet;
  const topics = { ...registry.events, ['0x' + '1'.repeat(64)]: '测试一' };
  const filters = buildL0Filter(NETS.mainnet, { ...registry, events: topics });
  assert.deepEqual(filters.map(f => f.topics[0].length), [10, 1]);
  assert.deepEqual(filters.flatMap(f => f.topics[0]), Object.keys(topics));
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /拆分/);
});

test('地址和主题同时超限时覆盖全部组合', t => {
  t.mock.method(console, 'warn', () => {});
  const contracts = Object.fromEntries(Array.from({ length: 21 }, (_, i) => ['0x' + i.toString(16).padStart(40, '0'), { role: 'usdc' }]));
  const events = Object.fromEntries(Array.from({ length: 11 }, (_, i) => ['0x' + i.toString(16).padStart(64, '0'), 'Transfer']));
  const filters = buildL0Filter(NETS.mainnet, { contracts, events });
  assert.deepEqual(filters.map(f => [f.address.length, f.topics[0].length]), [[20, 10], [20, 1], [1, 10], [1, 1]]);
  assert.equal(new Set(filters.flatMap(f => f.address.flatMap(a => f.topics[0].map(topic => a + topic)))).size, 231);
});

test('旧轮询保留输入顺序与批内重复，按金额挑选后恢复链上顺序', () => {
  const base = fixture.logs.find(l => l.address === USDC && l.topics[0] === TRANSFER_TOPIC);
  const log = (idx, amount) => ({ ...base, data: '0x' + amount.toString(16), logIndex: '0x' + idx.toString(16) });
  const seen = new Set([base.transactionHash + ':9']);
  const logs = [log(4, 8), log(3, 2), log(2, 10), log(1, 7), log(0, 0), log(9, 99), log(3, 2), log(5, 11), log(6, 12), log(7, 13)];
  const { transfers, picked, state } = legacyFeedReducer({ seen, totalRead: 4, totalShown: 1 }, logs, 12000);
  assert.deepEqual(transfers.map(e => [e.idx, e.onPitch, e.seenAt]), [[4, true, 12000], [3, false, 12000], [2, true, 12000], [1, true, 12000], [3, false, 12000], [5, true, 12000], [6, true, 12000], [7, true, 12000]]);
  assert.deepEqual(picked.map(e => [e.idx, e.onPitch]), [[1, undefined], [2, undefined], [4, undefined], [5, undefined], [6, undefined], [7, undefined]]);
  assert.deepEqual([state.lastPollCount, state.totalRead, state.totalShown], [8, 12, 7]);
  assert.equal(seen.size, 1);
});

test('旧轮询超过五千条时仅保留最近两千个去重键', () => {
  const seen = new Set(Array.from({ length: 5001 }, (_, i) => String(i)));
  const { state } = legacyFeedReducer({ seen }, null, 1000);
  assert.equal(seen.size, 5001);
  assert.equal(state.seen.size, 2000);
  assert.equal(state.seen.values().next().value, '3001');
});

test('旧轮询对拍显式要求调用方提供时间', () => {
  assert.throws(() => legacyFeedReducer(undefined, fixture.logs), TypeError);
});
