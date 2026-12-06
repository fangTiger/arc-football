import assert from 'node:assert/strict';
import test from 'node:test';
import * as registry from '../src/city/registry.js';

import * as messages from '../src/world/broadcast-text.js';
import { createBroadcastQueue } from '../src/world/broadcast-queue.js';

const messenger = Object.keys(registry.REGISTRY.mainnet.bridge.contracts)
  .find(address => registry.REGISTRY.mainnet.bridge.contracts[address].name === 'TokenMessengerV2');

test('广播按复合事件的真实字段生成中英文文案', () => {
  for (const [kind, payload, place, zh, en] of [
    ['whale', { amount: 1_200_000, symbol: 'USDC', to: messenger }, 'lighthouse', '灯塔 · 120 万 USDC 大额转账驶向跨链桥', 'Lighthouse · 1.2M USDC whale transfer heads to the bridge'],
    ['mint', { amount: 500_000, symbol: 'USDC' }, 'mint', '造币厂 · 新铸 50 万 USDC', 'The Mint · Minted 500K USDC'],
    ['burn', { amount: 500_000, symbol: 'EURC' }, 'mint', '造币厂 · 销毁 50 万 EURC', 'The Mint · Burned 500K EURC'],
    ['bridge', { amount: 24_000, direction: 'in', domain: 6 }, 'bridge', '跨链桥 · Base → Arc 2.4 万 USDC', 'Cross-chain Bridge · Base → Arc 24K USDC'],
    ['bridge', { amount: 24_000, direction: 'out', domain: 0 }, 'bridge', '跨链桥 · Arc → Ethereum 2.4 万 USDC', 'Cross-chain Bridge · Arc → Ethereum 24K USDC'],
    ['fx.settle', { tradeIds: [7603n], rate: 1.0803 }, 'fx', '汇兑所 · 成交 #7603 @ 1.0803', 'Night Exchange · Trade #7603 @ 1.0803'],
    ['x402', { amount: .0085 }, 'vending', '售货机巷 · 疑似 x402 0.0085 USDC', 'Vending Alley · Possible x402 0.0085 USDC'],
    ['vault', { type: 'deposit', value: 50_000_000_000n, usdc: true }, 'vault', '金库 · 存入 5 万 USDC', 'The Vault · Deposited 50K USDC'],
  ]) {
    const entry = messages.broadcastEvent({ kind, payload });
    assert.equal(entry?.place, place);
    assert.equal(messages.broadcastText(entry, 'zh'), zh);
    assert.equal(messages.broadcastText(entry, 'en'), en);
  }
  assert.equal(messages.broadcastEvent({ kind: 'usdc.transfer', payload: {} }), null);
});

test('四个抽样场所各自生成一条带抽样标记的中英文广播', () => {
  for (const [place, zh, en] of [
    ['bazaar', '夜市', 'Night Bazaar'], ['keys', '钥匙铺', 'Key Cutter'],
    ['gold', '金店', 'Gold Counter'], ['apartments', '公寓楼', 'Apartments'],
  ]) {
    const entry = { place, sample: { blocks: 20, count: 18 } };
    assert.equal(messages.broadcastText(entry, 'zh'), zh + ' · 近 20 块 18 笔成交（抽样）');
    assert.equal(messages.broadcastText(entry, 'en'), en + ' · 18 events in the last 20 blocks (sample)');
  }
});

test('广播持续约六秒，同场所二十秒内合并为最新数据', () => {
  const feed = createBroadcastQueue();
  assert.ok(feed);
  const sale = value => ({ place: 'vending', value });
  feed.push(sale(1), 0);
  assert.deepEqual(feed.read(0), sale(1));
  for (let i = 2; i <= 5; i++) feed.push(sale(i), i * 1000);
  assert.deepEqual(feed.read(5999), sale(5));
  assert.equal(feed.read(6000), null);
  feed.push(sale(6), 19_999);
  assert.equal(feed.read(19_999), null);
  feed.push(sale(7), 20_000);
  assert.deepEqual(feed.read(20_000), sale(7));
});

test('等待队列上限为 20 条，满时丢弃最旧的等待消息', () => {
  const feed = createBroadcastQueue();
  assert.ok(feed);
  feed.push({ place: 'active' }, 0);
  assert.equal(feed.read(0).place, 'active');
  for (let i = 0; i < 22; i++) feed.push({ place: String(i) }, i + 1);
  for (let i = 2; i < 22; i++) assert.equal(feed.read((i - 1) * 6000).place, String(i));
  assert.equal(feed.read(126_000), null);
});

test('空队列显示安静提示和区块号', () => {
  assert.equal(messages.broadcastText(null, 'zh', 256), '城市安静中 · #256');
  assert.equal(messages.broadcastText(null, 'en', 256), 'City is quiet · #256');
});
