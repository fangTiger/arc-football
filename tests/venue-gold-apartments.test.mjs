import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TRANSFER_TOPIC, USDC, ZERO } from '../src/config.js';
import { parseGold, reduceGold, formatGoldPrice, goldSummary } from '../src/venue/gold/rules.js';
import { GOLD_FILTERS, CIRBTC, GOLD_POOLS } from '../src/venue/gold/filters.js';
import { parseApartment, reduceApartments, apartmentSummary, windowHash } from '../src/venue/apartments/rules.js';
import { APARTMENT_FILTERS, ENTRY_POINT } from '../src/venue/apartments/filters.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/gold-apartments.json', import.meta.url)));
const hour = 3_600_000;
const a = '0x' + '1'.repeat(40), b = '0x' + '2'.repeat(40);
const word = n => n.toString(16).padStart(64, '0');
const topic = address => '0x' + address.slice(2).padStart(64, '0');
const transfer = (from, to, amount, index = 0) => ({
  ...fixture.cirbtc[0], topics: [TRANSFER_TOPIC, topic(from), topic(to)], data: '0x' + word(amount), logIndex: '0x' + index.toString(16),
});

test('金店样本只按已核实地址解析，成交价按 8/6 位小数换算', () => {
  assert.deepEqual(GOLD_FILTERS, [{ address: [CIRBTC, ...GOLD_POOLS] }]);
  assert.ok(fixture.cirbtc.every(log => !parseGold(log)));
  const prices = fixture.swaps.map(log => parseGold(log));
  assert.equal(prices.length, 15);
  assert.ok(prices.every(event => event?.kind === 'price' && event.price > 10000 && event.price < 200000));
  assert.equal(parseGold({ ...fixture.swaps[0], address: GOLD_POOLS[1] }).price, prices[0].price);
  assert.equal(parseGold({ ...fixture.swaps[0], address: USDC }), null);
  assert.equal(parseGold({ ...fixture.swaps[0], address: CIRBTC }), null);
  assert.equal(parseGold({ ...transfer(a, b, 10_000_000n), address: GOLD_POOLS[0] }), null);
});

test('金店识别发行、销毁、过户门槛和同一 ref，换日只保留最新金价', () => {
  const mint = parseGold(transfer(ZERO, a, 20_000_000n, 1));
  const burn = parseGold(transfer(a, ZERO, 10_000_000n, 2));
  const handoff = parseGold(transfer(a, b, 10_000_000n, 3));
  const nativeMint = parseGold({ ...transfer(ZERO, a, 20_000_000n, 1),
    topics: ['0xab8530f87dc9b59234c4623bf917212bb2536d647574c8e7e5da92c2ede0c9f8', topic(a)] });
  assert.equal(nativeMint.kind, 'mint');
  assert.equal(parseGold(transfer(a, b, 9_999_999n)), null);
  assert.equal(parseGold(transfer(GOLD_POOLS[0], b, 10_000_000n)), null);
  const prices = fixture.swaps.map(log => parseGold(log)).map(event => ({ ...event, at: mint.at }));
  const { state, actions } = reduceGold(undefined, { now: mint.at, events: [nativeMint, mint, burn, handoff, ...prices] });
  assert.equal(actions.length, prices.length + 3);
  assert.ok(actions.every(action => action.ref && action.reason));
  assert.deepEqual(state.recent.map(action => action.type), ['mint', 'burn', 'transfer']);
  const score = goldSummary(state);
  assert.deepEqual([score.mints, score.burns, score.transfers], [1, 1, 1]);
  assert.equal(score.top[0].amount, 10_000_000n);
  assert.equal(score.open, prices.toSorted((a, b) => a.block - b.block || a.ref.logIndex - b.ref.logIndex)[0].price);
  assert.equal(score.close, prices.at(-1).price);
  assert.equal(score.high, Math.max(...prices.map(event => event.price)));
  assert.equal(score.low, Math.min(...prices.map(event => event.price)));
  const next = reduceGold(state, { now: mint.at + hour, events: [mint] });
  assert.equal(goldSummary(next.state).mints, 0);
  assert.equal(next.state.latest.price, score.close);
  assert.equal(next.actions.length, 0);
  assert.equal(goldSummary(state).mints, 1);
});

test('公寓样本解析 17 笔操作、2 次部署和 17 次执行前计数', () => {
  assert.deepEqual(APARTMENT_FILTERS, [{ address: ENTRY_POINT }]);
  const events = fixture.entryPoint.map(log => parseApartment(log));
  const at = events[0].at;
  const { state, actions } = reduceApartments(undefined, { now: at, events: events.map(event => ({ ...event, at })) });
  const summary = apartmentSummary(state);
  assert.deepEqual([summary.operations, summary.newResidents, summary.before, actions.length], [17, 2, 17, 19]);
  assert.ok(summary.active > 0);
  assert.equal(summary.sponsoredRate, events.filter(event => event.kind === 'operation' && event.paymaster !== ZERO).length / 17);
  assert.equal(summary.failureRate, events.filter(event => event.kind === 'operation' && !event.success).length / 17);
  assert.ok(actions.every(action => action.ref && action.reason));
  assert.equal(parseApartment({ ...fixture.entryPoint[0], address: USDC }), null);
});

test('窗位冲突线性探测，满员时换出最久未活跃的账户，换夜保留窗位', () => {
  const event = fixture.entryPoint.map(log => parseApartment(log)).find(log => log.kind === 'operation');
  const sender = n => '0x' + word(n).slice(-40);
  const accounts = Array.from({ length: 601 }, (_, i) => sender(i + 1));
  const second = accounts.findIndex((account, i) => i > 0 && windowHash(account) === windowHash(accounts[0]));
  assert.ok(second > 0);
  const op = (sender, logIndex) => ({ ...event, sender, ref: { ...event.ref, logIndex } });
  const { state, actions } = reduceApartments(undefined, { now: event.at, events: [op(accounts[0], 1), op(accounts[second], 2), op(accounts[0], 3)] });
  assert.equal(actions[1].slot, (actions[0].slot + 1) % 600);
  assert.equal(actions[0].slot, actions[2].slot);
  const fills = accounts.slice(0, 600).filter(account => !state.residents.has(account)).map((account, i) => op(account, i + 4));
  const full = reduceApartments(state, { now: event.at, events: fills }).state;
  assert.equal(full.residents.size, 600);
  assert.equal(full.activity.filter(Boolean).length, full.residents.size);
  assert.equal(new Set([...full.residents.values()]).size, 600);
  const { state: next } = reduceApartments(full, { now: event.at + hour, events: [{ ...op(accounts[600], 700), at: event.at + hour }] });
  assert.equal(next.residents.has(accounts[second]), false);
  assert.equal(next.residents.get(accounts[600]), actions[1].slot);
  assert.deepEqual(next.activity[actions[1].slot], { sender: accounts[600], at: event.at + hour });
  assert.deepEqual(full.activity[actions[1].slot], { sender: accounts[second], at: event.at });
  assert.equal(next.residents.get(accounts[0]), actions[0].slot);
  assert.equal(apartmentSummary(next).operations, 1);
  assert.ok(full.residents.has(accounts[second]));
});

test('金店配置只读合并过滤器并复用预置币对，测试网没有专属请求', async () => {
  const { configureGold } = await import('../src/venue/gold/config.js');
  const { configureApartments } = await import('../src/venue/apartments/config.js');
  const { createPairCache } = await import('../src/venue/bazaar/pairs.js');
  const net = { key: 'mainnet' };
  const pairs = createPairCache({ net, rpc: () => assert.fail('已验证币对不应请求 RPC') });
  const { liveQuery, mapSample } = configureGold(net, pairs);
  assert.equal(liveQuery.intervalMs, 12000);
  assert.equal(mapSample.everyMs, 120000);
  assert.deepEqual(liveQuery.filters, GOLD_FILTERS);
  assert.equal(pairs.knownV3Pools().size, 2);
  for (const pool of GOLD_POOLS) {
    const event = liveQuery.parse({ ...fixture.swaps[0], address: pool }, { now: 0 });
    assert.ok(event.price > 0);
    assert.equal(await pairs.resolve(event), pairs.get(pool));
  }
  const apartments = configureApartments(net);
  assert.deepEqual(apartments.liveQuery.filters, APARTMENT_FILTERS);
  assert.equal(apartments.liveQuery.intervalMs, 12000);
  assert.deepEqual(configureGold({ key: 'testnet' }).liveQuery.filters, []);
  assert.deepEqual(configureApartments({ key: 'testnet' }).liveQuery.filters, []);
});

test('失败与代缴按操作计次，合约部署、执行前日志和重复 ref 不影响分母', () => {
  const [before, operation] = fixture.entryPoint.map(log => parseApartment(log));
  const at = operation.at;
  const fail = { ...operation, success: false, paymaster: b };
  const duplicate = { ...fail };
  const success = { ...operation, paymaster: ZERO, success: true, ref: { ...operation.ref, logIndex: operation.ref.logIndex + 1 } };
  const deploy = { ...fixture.entryPoint.map(log => parseApartment(log)).find(event => event.kind === 'deploy'), at };
  const { state, actions } = reduceApartments(undefined, { now: at, events: [before, fail, duplicate, success, deploy] });
  const summary = apartmentSummary(state);
  assert.deepEqual([summary.operations, summary.before, summary.newResidents, summary.sponsoredRate, summary.failureRate], [2, 1, 1, .5, .5]);
  assert.equal(actions.length, 3);
});

test('金价保留完整整数和两位小数', () => {
  assert.equal(formatGoldPrice(42_612.37), '42,612.37');
  assert.equal(formatGoldPrice(1_230_000), '1,230,000.00');
  assert.equal(formatGoldPrice(null), '—');
});
