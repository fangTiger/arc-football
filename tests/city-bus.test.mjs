import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCityBus } from '../src/city/bus.js';
import { REGISTRY } from '../src/city/registry.js';
import { createFeed } from '../src/chain/feed.js';
import { getFee } from '../src/chain/receipt.js';
import { NETS, RPC_TIMEOUT_MS, USDC, USDC_NATIVE_LOG } from '../src/config.js';

const { logs } = JSON.parse(readFileSync(new URL('./fixtures/city/merged-30.json', import.meta.url), 'utf8'));
const [transfer] = logs;
const flushAsync = () => new Promise(resolve => setImmediate(resolve));

function fakeClock() {
  let time = 0, nextId = 0;
  const timers = new Map();
  return {
    now: () => time,
    setTimeout(callback, delay) {
      timers.set(++nextId, { callback, at: time + delay });
      return nextId;
    },
    clearTimeout: id => timers.delete(id),
    async tick(ms) {
      const end = time + ms;
      while (timers.size) {
        const [id, { callback, at }] = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (at > end) break;
        time = Math.max(time, at);
        timers.delete(id);
        await callback();
      }
      time = Math.max(time, end);
    },
    elapse: ms => { time += ms; },
  };
}

function setup(deps = {}) {
  const clock = fakeClock(), calls = [], events = [], priorities = [];
  let head = 0x100;
  const city = createCityBus(NETS.mainnet, {
    ...clock,
    random: () => 0.5,
    emit: (type, payload) => events.push([type, payload]),
    bucket: { async acquire(priority) { priorities.push(priority); } },
    async rpc(url, method, params, timeout, onBytes) {
      calls.push({ url, method, params, timeout });
      clock.elapse(12);
      if (method === 'eth_blockNumber') {
        onBytes(50);
        return '0x' + (head++).toString(16);
      }
      if (!params[0].topics) { onBytes(40); return []; }
      onBytes(head === 0x101 ? 800 : 900);
      return [{ ...transfer, blockNumber: params[0].toBlock }];
    },
    ...deps,
  });
  return { city, clock, calls, events, priorities };
}

test('主网首轮两次 RPC 扣一个令牌，第二轮额外查询跨链并单独扣令牌', async () => {
  const { city, calls, priorities } = setup();
  await city.poll();
  await city.poll();
  assert.deepEqual(calls.map(call => call.method), [
    'eth_blockNumber', 'eth_getLogs', 'eth_blockNumber', 'eth_getLogs', 'eth_getLogs',
  ]);
  const [first] = calls[1].params, [second] = calls[3].params;
  assert.equal(first.address.length, 3);
  assert.ok(first.address.includes(USDC));
  assert.ok(!first.address.includes(USDC_NATIVE_LOG));
  assert.equal(first.topics[0].length, 10);
  assert.deepEqual([first.fromBlock, first.toBlock, second.fromBlock, second.toBlock], ['0xf6', '0x100', '0x101', '0x101']);
  assert.ok(calls.every(call => call.timeout === RPC_TIMEOUT_MS));
  assert.deepEqual(priorities, ['L0', 'L0', 'L0']);
});

test('按轮合计响应字节和耗时并保持球场广播顺序及状态', async () => {
  const { city, events } = setup();
  const feed = createFeed(NETS.mainnet, city);
  assert.deepEqual(Object.keys(feed), ['start', 'stop', 'poll', 'status', 'state']);
  await feed.poll();
  await feed.poll();
  assert.deepEqual(events.map(([type]) => type), [
    'transfers', 'picked', 'feed:status', 'city:events', 'city:heat', 'city:status',
    'transfers', 'feed:status', 'city:events', 'city:heat', 'city:status',
  ]);
  const [, snapshot] = events.at(-1);
  assert.deepEqual(snapshot.lastPoll, { logs: 1, bytes: 950, ms: 36 });
  assert.equal(snapshot.avgBytes, 900);
  assert.deepEqual(snapshot.bridge, { polls: 1, bytes: 40, logs: 0 });
  assert.equal(snapshot.counts['usdc.transfer'], 1);
  assert.deepEqual(feed.status(), {
    lastBlock: 0x101, head: 0x101, rpcOk: true, inFlight: false, skipped: 0,
    lastPollCount: 0, totalRead: 1, totalShown: 1, error: '',
    net: NETS.mainnet, blockTime: 0.024,
    window: { volume: events[0][1][0].amount, count: 1 },
  });
});

test('429 使下一轮延至十二秒，连续五轮成功后恢复六秒', async t => {
  t.mock.method(console, 'warn', () => {});
  let polls = 0;
  const { city, clock } = setup({
    async rpc(_url, method) {
      if (method === 'eth_getLogs') {
        if (polls === 1) throw Object.assign(new Error('限流'), { status: 429 });
        return [];
      }
      return '0x' + (0x100 + ++polls).toString(16);
    },
  });
  await city.start();
  assert.equal(city.status().rpcOk, false);
  assert.equal(city.cityStatus().level, 1);
  assert.equal(city.cityStatus().interval, 12000);
  await clock.tick(11999);
  assert.equal(polls, 1);
  await clock.tick(1 + 3 * 12000);
  assert.equal(polls, 5);
  assert.equal(city.cityStatus().level, 1);
  await clock.tick(12000);
  assert.equal(polls, 6);
  assert.equal(city.cityStatus().level, 0);
  assert.equal(city.cityStatus().interval, 3000);
  city.stop();
});

test('后台等待三十秒，恢复前台立即补轮，停止后解绑监听', async () => {
  const document = new EventTarget();
  document.hidden = false;
  const { city, clock, calls } = setup({ document });
  await city.start();
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(city.cityStatus().interval, 30000);
  await clock.tick(29999);
  assert.equal(calls.length, 2);
  await clock.tick(1);
  assert.equal(calls.length, 5);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(city.cityStatus().interval, 3000);
  assert.equal(city.state.inFlight, true);
  await flushAsync();
  assert.equal(calls.length, 7);
  city.stop();
  document.dispatchEvent(new Event('visibilitychange'));
  await clock.tick(30000);
  assert.equal(calls.length, 7);
});

test('进行中的轮询拦住手动轮询，只增加跳过计数', async () => {
  let resolveHead;
  const head = new Promise(resolve => { resolveHead = resolve; });
  const { city, events, priorities } = setup({
    rpc: async (_url, method) => method === 'eth_blockNumber' ? head : [],
  });
  const current = city.poll();
  await city.poll();
  assert.equal(city.state.skipped, 1);
  assert.equal(city.state.inFlight, true);
  assert.equal(events.length, 0);
  assert.deepEqual(priorities, ['L0']);
  resolveHead('0x100');
  await current;
  assert.equal(city.state.inFlight, false);
  assert.equal(events.filter(([type]) => type === 'feed:status').length, 1);
});

test('只在成功覆盖最近三十块后记录漏块，区块高度不变时保留球场条数', async t => {
  t.mock.method(console, 'warn', () => {});
  let head = '0x100', fail = false;
  const filters = [];
  const { city, events } = setup({
    async rpc(_url, method, params) {
      if (method === 'eth_blockNumber') return head;
      filters.push(params[0]);
      if (!params[0].topics) return [];
      if (fail) throw new Error('查询失败');
      return [{ ...transfer, transactionHash: '0x' + filters.length.toString(16).padStart(64, '0') }];
    },
  });
  await city.poll();
  head = '0x150';
  fail = true;
  await city.poll();
  assert.equal(city.state.lastBlock, 0x100);
  assert.equal(city.cityStatus().skippedBlocks, 0);
  fail = false;
  await city.poll();
  assert.equal(filters.at(-1).fromBlock, '0x133');
  assert.equal(city.cityStatus().skippedBlocks, 50);
  await city.poll();
  assert.equal(filters.filter(filter => filter.topics).length, 3);
  // 跨链约每 12 秒（4 轮）一次；第二轮主查询失败时跨链也跳过，这四轮里没有跨链查询。
  assert.equal(filters.length, 3);
  assert.equal(city.state.lastPollCount, 1);
  assert.equal(city.cityStatus().lastPoll.logs, 0);
  // 这四轮不含跨链查询，事件里没有跨链区间（跨链区间在下面的跨链用例中覆盖）。
  assert.deepEqual(events.at(-3), ['city:events', { raw: [], compound: [], ranges: {} }]);
});

test('收据与同网络主轮询共用预算，失败重试并缓存进行中的请求', async t => {
  const clock = fakeClock();
  const requests = [];
  const hash = '0x' + '1'.repeat(64);
  const net = NETS.testnet;
  let receiptCount = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const { method } = JSON.parse(options.body);
    requests.push(method);
    const result = method === 'eth_getTransactionReceipt'
      ? (++receiptCount === 1 ? null : { gasUsed: '0x5208', effectiveGasPrice: '0x1', status: '0x1' })
      : (method === 'eth_blockNumber' ? '0x100' : []);
    return { ok: true, text: async () => JSON.stringify({ result }) };
  });
  const city = createCityBus(net, clock);
  await city.poll();
  await city.poll();
  await city.poll();
  const receipt = getFee({ ...net }, hash);
  const failed = assert.rejects(receipt, /收据尚不可用/);
  assert.equal(getFee(net, hash), receipt);
  await Promise.resolve();
  assert.equal(requests.includes('eth_getTransactionReceipt'), false);
  await clock.tick(2000);
  await failed;
  const retry = getFee(net, hash);
  await Promise.resolve();
  await clock.tick(2000);
  assert.equal((await retry).gasUsed, 21000);
  assert.equal(getFee(net, hash), retry);
  assert.equal(receiptCount, 2);
});

test('拆分查询串行执行，齐全后才聚合跨过滤条件的事件', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const [authTopic] = Object.entries(REGISTRY.mainnet.events).find(([, name]) => name === 'AuthorizationUsed');
  const auth = logs.find(log => log.topics[0] === authTopic);
  const payment = logs.find(log => log.transactionHash === auth.transactionHash && log !== auth);
  const extras = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [
    '0x' + i.toString(16).padStart(64, '0'), '未使用事件',
  ]));
  const registry = {
    ...REGISTRY.mainnet,
    events: { [authTopic]: 'AuthorizationUsed', ...extras, ...REGISTRY.mainnet.events },
  };
  let finishFirst;
  const first = new Promise(resolve => { finishFirst = resolve; });
  const filters = [];
  const { city, events, priorities } = setup({
    registry,
    async rpc(_url, method, params) {
      if (method === 'eth_blockNumber') return auth.blockNumber;
      const [filter] = params;
      filters.push(filter);
      return filter.topics[0].includes(authTopic) ? first : [payment];
    },
  });
  const round = city.poll();
  await flushAsync();
  assert.equal(filters.length, 1);
  assert.equal(events.length, 0);
  finishFirst([auth]);
  await round;
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(filters.length, 2);
  assert.ok(filters.every(filter => filter.topics[0].length <= 10));
  assert.deepEqual(priorities, ['L0']);
  const [, { raw, compound }] = events.find(([type]) => type === 'city:events');
  assert.deepEqual(raw.map(e => e.kind), ['usdc.auth', 'usdc.transfer']);
  assert.deepEqual(compound.map(e => e.kind), ['x402']);
});

test('已有后台请求时恢复前台，完成后只补一轮', async () => {
  const document = new EventTarget();
  document.hidden = true;
  let finishHead, rounds = 0;
  const firstHead = new Promise(resolve => { finishHead = resolve; });
  const { city, events } = setup({
    document,
    async rpc(_url, method) {
      if (method === 'eth_getLogs') return [];
      return ++rounds === 1 ? firstHead : '0x101';
    },
  });
  const firstRound = city.start();
  await flushAsync();
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(rounds, 1);
  finishHead('0x100');
  await firstRound;
  await flushAsync();
  assert.equal(rounds, 2);
  assert.equal(city.state.skipped, 0);
  assert.equal(events.filter(([type]) => type === 'feed:status').length, 2);
  city.stop();
});

test('假时钟六十秒发五次只带地址的跨链查询，每次单独扣 L0 令牌', async () => {
  const { city, clock, calls, priorities } = setup();
  await city.start();
  await clock.tick(60_000);
  const bridge = calls.filter(({ method, params }) => method === 'eth_getLogs' && !('topics' in params[0]));
  assert.equal(bridge.length, 5);
  assert.ok(bridge.every(({ params: [filter] }) => filter.address.length === 4 &&
    Object.keys(filter).sort().join(',') === 'address,fromBlock,toBlock'));
  assert.equal(priorities.length, calls.filter(call => call.method === 'eth_blockNumber').length + bridge.length);
  assert.ok(priorities.every(priority => priority === 'L0'));
  assert.equal(city.cityStatus().bridge.polls, 5);
  city.stop();
});

test('跨链查询失败不重读已成功的首批日志，退避后用独立游标补发原因', async t => {
  t.mock.method(console, 'warn', () => {});
  const { logs } = JSON.parse(readFileSync(new URL('./fixtures/city/bridge.json', import.meta.url), 'utf8'));
  const mint = logs.find(log => log.topics[0].startsWith('0x50c55e91'));
  const tokenMint = logs.find(log => log.transactionHash === mint.transactionHash &&
    REGISTRY.mainnet.events[log.topics[0]] === 'Mint');
  const other = { ...tokenMint, transactionHash: '0x' + 'f'.repeat(64) };
  const bridgeRanges = [];
  let head = Number(mint.blockNumber);
  const { city, events } = setup({
    async rpc(_url, method, [filter], _timeout, onBytes) {
      if (method === 'eth_blockNumber') return '0x' + head.toString(16);
      if (filter.topics) return Number(filter.toBlock) === Number(mint.blockNumber) ? [tokenMint, other] : [];
      bridgeRanges.push(filter);
      onBytes(128);
      if (bridgeRanges.length === 1) throw Object.assign(new Error('限流'), { status: 429 });
      return [mint];
    },
  });
  const compounds = () => events.filter(([type]) => type === 'city:events').at(-1)[1].compound;
  await city.poll();
  assert.deepEqual(compounds().map(e => e.payload.reason), ['pending', 'pending']);
  head++;
  await city.poll();
  assert.equal(city.state.lastBlock, head);
  assert.equal(city.cityStatus().interval, 12_000);
  assert.equal(city.status().rpcOk, false);
  head++;
  await city.poll();
  assert.deepEqual(compounds(), []);
  // 跨链从第二轮起每 4 轮一次，补发落在第六轮。
  for (let i = 0; i < 3; i++) {
    head++;
    await city.poll();
  }
  const upgrades = compounds().filter(e => e.kind === 'supply.reason');
  assert.deepEqual(upgrades.map(e => e.reason), ['cctp-in', 'other']);
  assert.deepEqual(upgrades[0].ref, { tx: mint.transactionHash, logIndex: Number(tokenMint.logIndex) });
  assert.equal(compounds().find(e => e.kind === 'bridge').payload.supplyRef.tx, mint.transactionHash);
  assert.equal(bridgeRanges[0].fromBlock, bridgeRanges[1].fromBlock);
  assert.deepEqual(city.cityStatus().bridge, { polls: 2, bytes: 256, logs: 1 });
  head += 200;
  // 下一次跨链落在第十轮（第二轮起每 4 轮一次）。
  for (let i = 0; i < 4; i++) await city.poll();
  const last = bridgeRanges.at(-1);
  assert.equal(Number(last.toBlock) - Number(last.fromBlock) + 1, 60);
  assert.equal(city.cityStatus().skippedBridgeBlocks, 140);
});

test('测试网第二轮也只查询测试代币，跨链与汇兑保持零计数', async () => {
  const calls = [];
  const city = createCityBus(NETS.testnet, {
    bucket: { async acquire(priority) { assert.equal(priority, 'L0'); } },
    emit() {},
    async rpc(_url, method, params) {
      calls.push([method, params]);
      return method === 'eth_blockNumber' ? '0x' + (256 + calls.length).toString(16) : [];
    },
  });
  await city.poll();
  await city.poll();
  assert.equal(calls.length, 4);
  for (const [, [filter]] of [calls[1], calls[3]]) {
    assert.deepEqual(filter.address, Object.keys(REGISTRY.testnet.contracts));
  }
  const { counts, bridge } = city.cityStatus();
  assert.equal(counts['fx.settle'], 0);
  assert.deepEqual(bridge, { polls: 0, bytes: 0, logs: 0 });
});

test('无效链头不会污染独立游标，后续正常轮次仍会查跨链', async t => {
  t.mock.method(console, 'warn', () => {});
  const bridge = [];
  let index = 0;
  const { city } = setup({
    async rpc(_url, method, params) {
      if (method === 'eth_blockNumber') return ['0x', '0x100', '0x101', '0x102', '0x103', '0x104'][index++];
      if (!params[0].topics) bridge.push(params[0]);
      return [];
    },
  });
  await city.poll();
  assert.equal(city.status().rpcOk, false);
  // 跨链从第二轮起每 4 轮一次，第二次落在第六轮。
  for (let i = 0; i < 5; i++) await city.poll();
  assert.equal(bridge.length, 2);
  assert.equal(bridge[0].fromBlock, '0xf6');
  assert.equal(bridge[1].fromBlock, '0x101');
});

test('真实轮询路径给留存巨鲸保留区块时间，缺失时使用观测时钟', async () => {
  const { bus } = await import('../src/bus.js');
  const amount = '0x' + (200_000n * 1_000_000n).toString(16).padStart(64, '0');
  const { city, clock } = setup({
    emit: bus.emit,
    async rpc(_url, method) {
      return method === 'eth_blockNumber' ? '0x100' : [
        { ...transfer, blockNumber: '0xff', data: amount, transactionHash: '0x' + '1'.repeat(64), blockTimestamp: '0x64' },
        { ...transfer, blockNumber: '0x100', data: amount, transactionHash: '0x' + '2'.repeat(64), blockTimestamp: undefined },
      ];
    },
  });
  clock.elapse(101_000);
  await city.poll();
  assert.deepEqual(bus.history({ kinds: ['whale'] }).map(event => event.blockTime ?? event.seenAt), [100_000, 101_000]);
});

test('全城事件只统计链上记录，大额转账衍生巨鲸不重复计数', async () => {
  const { city, events } = setup({
    async rpc(url, method, params) {
      if (method === 'eth_blockNumber') return '0x100';
      return [{ ...transfer, blockNumber: params[0].toBlock, data: '0x' + (1_200_000_000_000n).toString(16).padStart(64, '0') }];
    },
  });
  await city.poll();
  const status = events.find(([kind]) => kind === 'city:status')[1];
  assert.equal(status.counts.whale, 1);
  assert.equal(status.windowEvents, 1);
});
