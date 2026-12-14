import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { keccak256, toHex } from 'viem';
import { NETS, USDC } from '../src/config.js';
import { mockMulticall } from './helpers/multicall.mjs';
import { MULTICALL3 } from '../src/chain/multicall.js';
import { createMarketReader } from '../src/venue/lending/config.js';
import { runRules } from '../src/venue/rules.js';
import { decodeReceipt } from '../src/chain/anatomy.js';
import { LENDING_CONTRACT, decodeMarketParams, decodeMarketState, parseLending } from '../src/venue/lending/filters.js';
import { buildLending } from '../src/venue/lending/exterior.js';
import * as lendingHud from '../src/venue/lending/hud.js';
import * as lendingRules from '../src/venue/lending/rules.js';
import { annualBorrowRate, lendingSummary, marketSupply, reduceLending, utilization } from '../src/venue/lending/rules.js';

const fixture = name => JSON.parse(readFileSync(new URL('./fixtures/lending/' + name + '.json', import.meta.url)));
const logs = fixture('logs');
const markets = fixture('markets');
const [id, data] = Object.entries(markets)[0];
const word = n => BigInt(n).toString(16).padStart(64, '0');
const abi = (...fields) => '0x' + fields.map(word).join('');
const actor = '0x' + '34'.repeat(20);
const account = '0x' + '56'.repeat(20);
const makeLog = (signature, fields, i) => ({
  ...logs[0], address: LENDING_CONTRACT, logIndex: '0x' + (80 + i).toString(16),
  topics: [keccak256(toHex(signature)), id, '0x' + word(actor), '0x' + word(account)],
  data: abi(...fields),
});

test('水箱按换算后存款的数量级缩放，至多缩到可变高度的 18%', () => {
  const supply = units => marketSupply({
    params: { loanToken: USDC }, status: { totalSupplyAssets: BigInt(units) * 1_000_000n },
  });
  const largest = supply(194_000_000);
  assert.equal(largest, 194_000_000);
  const height = lendingRules.tankHeight;
  assert.equal(typeof height, 'function');
  assert.ok(Math.abs(height(largest, largest) - 3.57) < 1e-10);
  assert.ok(Math.abs(height(supply(19_400_000), largest) - 2.9575) < 1e-10);
  assert.ok(height(supply(89_000), largest) < 1.57);
  assert.equal(height(1, largest), 1.12 + 2.45 * .18);
  assert.equal(height(0, largest), height(1, largest));
  assert.ok(Math.abs(height(.01, .1) - 2.9575) < 1e-10);
});

test('利用率牌的存款金额使用中英缩写和借出币单位', () => {
  assert.equal(typeof lendingHud.lendingDeposit, 'function');
  assert.equal(lendingHud.lendingDeposit(194_000_000, 'USDC', 'zh'), '1.94 亿 USDC');
  assert.equal(lendingHud.lendingDeposit(194_000_000, 'USDC', 'en'), '194M USDC');
  assert.equal(lendingHud.lendingDeposit(89_000, 'USDC', 'zh'), '8.9 万 USDC');
  assert.equal(lendingHud.lendingDeposit(89_000, 'USDC', 'en'), '89K USDC');
});

test('借贷行两档外观都保留六根门廊立柱和低矮穹顶', t => {
  const previous = globalThis.document;
  t.after(() => { globalThis.document = previous; });
  const context = {
    fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {}, arc() {},
    stroke() {}, fill() {}, moveTo() {}, lineTo() {}, save() {}, restore() {}, translate() {}, scale() {},
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  for (const quality of ['low', 'high']) {
    const { group, anchor } = buildLending(quality);
    const columns = group.children.filter(piece => piece.geometry?.type === 'CylinderGeometry' &&
      piece.geometry.parameters.height >= 8 && piece.position.z > 12);
    assert.equal(columns.length, 6);
    const dome = group.children.find(piece => piece.geometry?.type === 'SphereGeometry');
    assert.ok(dome && dome.position.y + dome.scale.y >= 33 && dome.position.y + dome.scale.y < anchor.y);
  }
});

test('主网样本和签名夹具覆盖八类事件，拒绝畸形日志', () => {
  const events = logs.map(log => parseLending(log));
  assert.ok(logs.length <= 20 && events.every(Boolean));
  assert.deepEqual(new Set(events.map(event => event.kind)), new Set([
    'lendingSupply', 'lendingWithdraw', 'lendingBorrow', 'lendingRepay', 'lendingSupplyCollateral', 'lendingAccrueInterest',
  ]));
  const borrow = events.find(event => event.kind === 'lendingBorrow');
  assert.match(borrow.actor, /^0x[0-9a-f]{40}$/);
  assert.equal(borrow.raw, 17_375n);
  const liquidate = makeLog('Liquidate(bytes32,address,address,uint256,uint256,uint256,uint256,uint256)', [11, 12, 13, 14, 15], 0);
  const withdraw = makeLog('WithdrawCollateral(bytes32,address,address,address,uint256)', [actor, 27], 1);
  assert.deepEqual([parseLending(liquidate).kind, parseLending(liquidate).raw, parseLending(liquidate).actor], ['lendingLiquidate', 13n, actor]);
  assert.deepEqual([parseLending(withdraw).kind, parseLending(withdraw).raw, parseLending(withdraw).actor], ['lendingWithdrawCollateral', 27n, actor]);
  for (const log of [
    { ...liquidate, data: liquidate.data + word(0) }, { ...withdraw, removed: true },
    { ...withdraw, topics: withdraw.topics.slice(0, 3) }, { ...withdraw, address: actor },
    { ...withdraw, topics: ['0x' + word(0), ...withdraw.topics.slice(1)] },
  ]) assert.equal(parseLending(log), null);
});

test('解码市场参数与状态并计算利用率和年化', () => {
  const params = decodeMarketParams(data.params), state = decodeMarketState(data.state);
  assert.equal(params.loanToken, USDC);
  assert.equal(params.lltv, 860000000000000000n);
  assert.equal(state.totalSupplyAssets, 193827668900000n);
  assert.equal(state.totalBorrowAssets, 69660094300000n);
  assert.ok(Math.abs(utilization(state) - .3594) < .0001);
  assert.equal(utilization({ totalSupplyAssets: 0n, totalBorrowAssets: 0n }), 0);
  assert.equal(annualBorrowRate(1_000_000_000n), .031536);
  assert.equal(annualBorrowRate(undefined), null);
  assert.equal(decodeMarketParams(data.params + word(0)), null);
  assert.equal(decodeMarketState(abi(2n ** 128n, 1, 1, 1, 1, 1)), null);
});

test('抵押品报价按 8、6、18 位抵押物小数换算', () => {
  const { collateralPrice } = lendingRules;
  assert.equal(typeof collateralPrice, 'function');
  assert.equal(collateralPrice(473842116216900000000000000000000000000n, 6, 8), 47384.21162169);
  assert.equal(collateralPrice(1197060519619546747000000000000000000n, 6, 6), 1.197060519619546747);
  assert.equal(collateralPrice(1419818920820000000000000000n, 6, 18), 1419.81892082);
  for (const raw of [0n, -1n, 2n ** 256n, null, '', '无效']) assert.equal(collateralPrice(raw, 6, 8), null);
  assert.equal(collateralPrice(1n, 6, undefined), null);
});

test('已知预言机随市场状态一起读，失败保留报价，重新进场重建基准', { timeout: 3000 }, async t => {
  const event = logs.map(log => parseLending(log)).find(event => event.market === id);
  const market = event.market;
  const marketData = markets[market];
  const params = decodeMarketParams(marketData.params);
  const raw = 473842116216900000000000000000000000000n;
  const batches = [];
  let now = event.at;
  let state = reduceLending(undefined, { now, events: [event] }).state;
  const quotes = [];
  const reader = createMarketReader(NETS.testnet, events => {
    state = reduceLending(state, { now: now++, events }).state;
    reader.observe(state.markets);
    const row = state.markets.get(market);
    quotes.push([row.price, row.priceBase, row.priceAt]);
    if (batches.length === 5 && row.priceBase != null) {
      reader.suspend();
      reader.resume();
    }
    if (batches.length === 6) done();
  }, {
    intervalMs: 45,
    bucket: { acquire: async () => {} },
    async rpc(_, method, [arg, block]) {
      assert.deepEqual([method, arg.to, block], ['eth_call', MULTICALL3, 'latest']);
      const batch = [];
      batches.push(batch);
      if (batches.length === 4) return '0x';
      return mockMulticall(arg, item => {
        batch.push(item);
        if (item.data.startsWith('0x2c3c9157')) return marketData.params;
        if (item.data.startsWith('0x5c60e39a')) return marketData.state;
        assert.deepEqual(item, { to: params.oracle, data: '0xa035b1fe' });
        return abi(batches.length === 2 ? 0n : raw * BigInt(batches.length));
      });
    },
  });
  let done;
  const complete = new Promise(resolve => { done = resolve; });
  t.after(reader.suspend);
  reader.observe(state.markets);
  reader.resume();
  await complete;
  assert.deepEqual(batches.map(batch => batch.length), [2, 2, 2, 0, 2, 2]);
  assert.deepEqual(quotes.slice(0, 2), Array.from({ length: 2 }, () => [undefined, undefined, undefined]));
  const firstPrice = 142152.63486507;
  assert.deepEqual(quotes[2], [firstPrice, firstPrice, event.at + 2]);
  assert.deepEqual(quotes[3], quotes[2]);
  assert.deepEqual(quotes[4], [236921.05810845, firstPrice, event.at + 4]);
  assert.deepEqual(quotes.at(-1).slice(0, 2), [284305.26973014, 284305.26973014]);
});

test('时段报告按代币记账，保留峰值并按区块选取最新计息', () => {
  const now = Date.UTC(2026, 11, 9, 1, 30);
  const event = (kind, raw, logIndex, block = 500, market = id) =>
    ({ kind: 'lending' + kind, raw, market, at: now - 1, block, ref: { tx: logs[0].transactionHash, logIndex } });
  const events = [
    event('Supply', 30n, 0), event('Borrow', 20n, 1), event('Repay', 5n, 2),
    event('SupplyCollateral', 50n, 3), event('WithdrawCollateral', 10n, 4), event('Liquidate', 7n, 5),
    { ...event('AccrueInterest', 1n, 6), rate: 100n },
    { ...event('AccrueInterest', 1n, 7, 499), rate: 20n, at: now - 3_600_000 },
  ];
  let state = reduceLending(undefined, { now, events }).state;
  const loaded = { kind: 'lendingMarketState', market: id, params: decodeMarketParams(data.params), status: decodeMarketState(data.state) };
  state = reduceLending(state, { now, events: [loaded, events[0]] }).state;
  state = reduceLending(state, { now, events: [{ ...loaded, status: { ...loaded.status, totalBorrowAssets: 0n } }] }).state;
  const summary = lendingSummary(state);
  assert.deepEqual([...summary.supply], [[USDC, 30n]]);
  assert.deepEqual([...summary.borrow], [[USDC, 20n]]);
  assert.deepEqual([...summary.repay], [[USDC, 5n]]);
  assert.deepEqual([...summary.collateral], [[loaded.params.collateralToken, 33n]]);
  assert.equal(summary.top, id);
  assert.equal(summary.peak, utilization(loaded.status));
  assert.equal(state.markets.get(id).accrual.rate, 100n);
  const next = reduceLending(state, { now: now + 3_600_000, events: [] }).state;
  assert.equal(lendingSummary(next).supply.size, 0);
  assert.equal(next.markets.get(id).accrual.rate, 100n);
});

test('通用场所入口接收有效流水动作', () => {
  const event = logs.map(log => parseLending(log)).find(row => row.kind === 'lendingBorrow');
  const result = runRules(reduceLending, undefined, { now: event.at, events: [event] });
  assert.equal(result.actions.length, 1);
  assert.equal(result.actions[0].kind, event.kind);
});

test('交易解剖把借款归入借贷行并按代币表换算', () => {
  const log = logs.find(item => parseLending(item)?.kind === 'lendingBorrow');
  const result = decodeReceipt({ ...log, logs: [log] }, NETS.mainnet);
  assert.deepEqual(result.venues, ['lending']);
  assert.equal(result.steps[0].kind, 'lendingBorrow');
  assert.equal(result.steps[0].token, 'USDC');
  assert.equal(Number(result.steps[0].amount), Number(parseLending(log).raw) / 1e6);
});

test('文案包含待计息双语状态，借贷行文件不包含协议品牌', () => {
  const directory = new URL('../src/venue/lending/', import.meta.url);
  const copy = readFileSync(new URL('copy.js', directory), 'utf8');
  assert.match(copy, /待计息/);
  assert.match(copy, /Awaiting accrual/);
  const blocked = new RegExp(['mo' + 'rpho', 'aa' + 've', 'com' + 'pound protocol'].join('|'), 'i');
  for (const name of readdirSync(directory)) assert.doesNotMatch(readFileSync(new URL(name, directory), 'utf8'), blocked);
});


test('空批量响应不拆成逐市场请求，下一轮可恢复', { timeout: 1000 }, async t => {
  const calls = [];
  let complete;
  const recovered = new Promise(resolve => { complete = resolve; });
  const reader = createMarketReader(NETS.testnet, events => {
    if (events.some(event => event.status)) complete(events[0]);
  }, {
    intervalMs: 75,
    bucket: { acquire: async () => {} },
    async rpc(_, method, [arg], _fetch, _bytes, _limit, _signal, route) {
      calls.push([method, arg.to, route.immutable]);
      if (calls.length === 1) return '0x';
      return mockMulticall(arg, item => item.data.startsWith('0x2c3c9157') ? data.params : data.state);
    },
  });
  t.after(reader.suspend);
  reader.observe(new Map([[id, {}]]));
  reader.resume();
  const event = await recovered;
  assert.equal(event.status.totalSupplyAssets, 193827668900000n);
  assert.deepEqual(calls, Array.from({ length: 2 }, () => ['eth_call', MULTICALL3, true]));
});

test('离场中止已发出的市场批次且不发布响应', async () => {
  let started, signal, publishCount = 0;
  const sent = new Promise(resolve => { started = resolve; });
  const reader = createMarketReader(NETS.testnet, () => { publishCount++; }, {
    bucket: { acquire: async () => {} },
    rpc(_, _method, _args, _fetch, _bytes, _limit, active) {
      signal = active;
      started();
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  });
  try {
    reader.observe(new Map([[id, {}]]));
    reader.resume();
    await sent;
    reader.suspend();
    assert.equal(signal.aborted, true);
    assert.equal(reader.stats().running, false);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(publishCount, 0);
  } finally {
    reader.suspend();
  }
});
