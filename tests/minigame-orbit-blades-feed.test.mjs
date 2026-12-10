import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bus as defaultBus } from '../src/bus.js';
import { NETS, TRANSFER_TOPIC, USDC } from '../src/config.js';
import { createOrbitFeed, shortenAddress } from '../src/minigames/orbit-blades/feed.js';

test('飞刀夜巷：缩写合法地址并忽略零地址及其他文本', () => {
  assert.equal(shortenAddress('0x3a4f000000000000000000000000000000009c2e'), '0x3a4f…9c2e');
  assert.equal(shortenAddress('0x' + '0'.repeat(40)), undefined);
  assert.equal(shortenAddress('<任意文本>'), undefined);
});

test('飞刀夜巷：主网总线与独立页回填复用同笔转账，地址保留缩写', async () => {
  const signal = new AbortController().signal;
  const address = '0x3a4f000000000000000000000000000000009c2e';
  const transactionHash = '0x' + 'a'.repeat(64);
  const log = { address: USDC, topics: [TRANSFER_TOPIC, '0x' + '0'.repeat(24) + address.slice(2), '0x' + '0'.repeat(64)],
    transactionHash, logIndex: '0x1', blockNumber: '0x100', data: '0x1' };
  let receive;
  const bus = { on(_type, listener) { receive = listener; return () => { receive = undefined; }; } };
  const read = async ({ beforeBlock }) => ({
    logs: beforeBlock === 0 ? [] : [log], head: 256, endBlock: 256, coveredFromBlock: 240, bytes: 634, requests: 1,
  });
  const feed = createOrbitFeed({ net: NETS.mainnet, bus, signal, backfill: read });
  await feed.poll(100);
  receive([{ id: transactionHash + ':1', from: address, amount: .000001, seenAt: 100, block: 256 }]);
  const amounts = [];
  feed.drain(amount => amounts.push(amount));
  assert.deepEqual(amounts, [.000001]);
  assert.deepEqual(feed.names, ['0x3a4f…9c2e']);
  assert.equal(feed.offline(200), false);
  assert.equal(feed.offline(12101), true);
  feed.dispose();
  assert.equal(receive, undefined);
});

test('飞刀夜巷：测试网始终离线且不会调用回填', async () => {
  const feed = createOrbitFeed({ net: { key: 'testnet' }, bus: defaultBus, backfill() { assert.fail('测试网访问 RPC'); } });
  await feed.poll(200);
  assert.equal(feed.offline(200), true);
  assert.equal(feed.names.length, 0);
  feed.dispose();
});

test('飞刀夜巷：批量轮询从连续游标开始，超预算后缩小读取范围', async () => {
  let head = 256, oversized = true;
  const ranges = [];
  const feed = createOrbitFeed({ net: NETS.mainnet, bus: defaultBus, backfill: async options => {
    if (options.beforeBlock === 0) return { logs: [], head, bytes: 80, requests: 1 };
    const endBlock = Math.min(head, (options.beforeBlock ?? Infinity) - 1);
    const from = options.fromBlock;
    if (head === 256) return { logs: [], head, endBlock, coveredFromBlock: from, bytes: 2, requests: 1 };
    ranges.push([from, endBlock]);
    if (oversized) return { logs: [], head, endBlock, truncated: true, bytes: options.maxBytes, requests: 1 };
    return { logs: [], head, endBlock, coveredFromBlock: from, bytes: 2, requests: 1 };
  } });
  await feed.poll(100);
  head = 330;
  await feed.poll(5000);
  oversized = false;
  await feed.poll(10000);
  assert.equal(ranges[0][0], 257);
  assert.equal(ranges[1][0], 257);
  assert.ok(ranges[0][1] < 330);
  assert.ok(ranges[1][1] < ranges[0][1]);
  await feed.poll(15000);
  assert.equal(ranges[2][0], ranges[1][1] + 1);
  feed.dispose();
});
