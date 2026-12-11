import assert from 'node:assert/strict';
import test from 'node:test';
import { createWatchStore, watchKey } from '../src/ui/watch-store.js';
import { summarizeWatch } from '../src/city/watch-activity.js';
import { createWatchAlerts } from '../src/city/watch-alerts.js';
import { loadWatchRecap } from '../src/city/watch-recap.js';
import { NETS, TRANSFER_TOPIC, USDC_NATIVE_LOG, ZERO } from '../src/config.js';

const address = n => '0x' + n.toString(16).padStart(40, '0');
const hash = n => '0x' + n.toString(16).padStart(64, '0');
const [alice, bob] = [address(10), address(11)];
const entry = { address: alice, note: '朋友' };
const net = NETS.mainnet;
const minute = 60_000;
const day = 1440 * minute;
const now = Date.UTC(2026, 11, 11);
const transfer = (n, from = bob, to = alice, block = n) => ({
  id: hash(n) + ':0', hash: hash(n), idx: 0, from, to, block, amountRaw: '1250000', kind: 'erc20',
});
function memory(saved) {
  const values = new Map(saved ? [[watchKey(net.key), saved]] : []);
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('关注记录按网络隔离，规范化、去重，支持修改备注和取消', () => {
  const storage = memory(JSON.stringify({ addresses: [
    { address: address(10).toUpperCase(), note: ' 朋友 ' },
    { address: alice, note: '重复' }, { address: ZERO }, { address: 'invalid' },
  ] }));
  const store = createWatchStore(net.key, { storage: () => storage });
  assert.deepEqual(store.addresses(), [entry]);
  assert.equal(store.add(address(10).toUpperCase()), false);
  assert.equal(store.add(bob), true);
  assert.equal(store.rename(bob, 'x'.repeat(70)), true);
  assert.equal(store.remove(alice), true);
  assert.deepEqual(createWatchStore(net.key, { storage: () => storage }).addresses(), [{ address: bob, note: 'x'.repeat(48) }]);
  assert.deepEqual(createWatchStore('testnet', { storage: () => storage }).addresses(), []);
});

test('关注上限为十个，存储损坏和不可用时可继续在本页使用', () => {
  for (const storage of [() => memory('{'), () => { throw new Error('不可用'); }]) {
    const store = createWatchStore(net.key, { storage });
    assert.deepEqual(store.addresses(), []);
    for (let n = 1; n <= 10; n++) assert.equal(store.add(address(n)), true);
    assert.equal(store.add(address(99)), false);
    assert.equal(store.addresses().length, 10);
  }
});

test('严格超过十分钟才回顾，重复离开事件保留首次时间和区块', () => {
  let time = now;
  const storage = memory();
  const options = { storage: () => storage, now: () => time };
  const store = createWatchStore(net.key, options);
  store.add(alice);
  store.depart(23);
  time += 10 * minute;
  store.depart(50);
  assert.equal(createWatchStore(net.key, options).visit(), null);
  time++;
  assert.deepEqual(createWatchStore(net.key, options).visit(), { at: now, block: 23, returnedAt: time });
  store.arrive();
  assert.deepEqual(store.visit(), { at: now, block: 23, returnedAt: time });
});

test('多标签页修改时保留另一页的关注记录与离开锚点', () => {
  const storage = memory(), options = { storage: () => storage, now: () => now };
  const first = createWatchStore(net.key, options), second = createWatchStore(net.key, options);
  first.add(alice);
  second.depart(20);
  first.add(bob);
  assert.deepEqual(first.addresses().map(row => row.address), [alice, bob]);
  const next = createWatchStore(net.key, { ...options, now: () => now + 11 * minute });
  assert.equal(next.visit().block, 20);
});

test('回顾按区块窗口去重，自转计入收发各一次，回放保持链上顺序', () => {
  const a = transfer(10), b = transfer(11), c = transfer(12, alice, bob);
  const call = { hash: hash(12), from: bob, to: alice, block: 12, idx: 2 };
  const row = summarizeWatch(entry, net, [b, a, a, c, transfer(2), transfer(13, alice, alice)], [call, call], 4, 13);
  assert.deepEqual(row.received, { count: 3, amountRaw: 3_750_000n });
  assert.deepEqual(row.sent, { count: 2, amountRaw: 2_500_000n });
  assert.equal(row.calls, 1);
  assert.equal(row.place, 'stadium');
  assert.deepEqual(row.replay.map(event => event.block), [10, 11, 12, 12, 13]);
});

test('回放优先选事件最多的场所，最多播放最新八条', () => {
  const transfers = Array.from({ length: 12 }, (_, i) => transfer(i + 10, ZERO));
  const row = summarizeWatch(entry, net, [...transfers, transfer(24)], [], 1, 24);
  assert.equal(row.place, 'mint');
  assert.equal(row.received.count, 13);
  assert.deepEqual(row.replay.map(event => event.block), [15, 16, 17, 18, 19, 20, 21, 24]);
});

test('实时逐地址限频，排除已读区块，同一笔自转只提醒一次', () => {
  const alerts = createWatchAlerts(net);
  const a = transfer(10), b = transfer(11, alice, alice), c = transfer(12, alice, bob);
  assert.deepEqual(alerts([entry], [a], now, 10), []);
  const first = alerts([entry], [b, c], now, 10);
  assert.equal(first.length, 1);
  assert.equal(first[0].event, c);
  assert.equal(alerts([entry], [transfer(13)], now + 29_999, 12).length, 0);
  assert.equal(alerts([entry], [transfer(14)], now + 30_000, 13).length, 1);
  assert.equal(alerts([{ address: bob }], [transfer(15, alice, bob)], now + 30_001, 14).length, 1);
});

test('主网回顾只读索引首页，并另查合约直接调用', async () => {
  const requests = [];
  const response = value => new Response(JSON.stringify(value));
  const result = await loadWatchRecap({
    net, addresses: [entry], visit: { at: now - 2 * day, block: 100, returnedAt: now }, head: 200,
    async fetch(url) {
      const [path, query] = url.split('?'), params = new URLSearchParams(query);
      requests.push([path, Object.fromEntries(params)]);
      assert.equal(path, '/api/transfers');
      return response({ cursor: null, items: {
        in: [transfer(190), transfer(175), transfer(160), transfer(100)],
        out: [],
        call: [{ hash: hash(170), from: bob, to: alice, block: 170 }],
      }[params.get('dir')] });
    },
    rpc: async (url, method) => { assert.equal(method, 'eth_getCode'); return '0x1234'; },
    pause: async () => {},
  });
  assert.equal(requests.length, 3);
  assert.deepEqual(requests.slice(0, 2).map(([, query]) => query.dir), ['out', 'in']);
  assert.equal(requests[2][1].fromBlock, '101');
  assert.equal(requests[2][1].toBlock, '200');
  assert.equal(result.rows[0].received.count, 3);
  assert.equal(result.rows[0].calls, 1);
});

test('索引读不通时用有限链上区间，包含原生 USDC，合约接口失败时保留未知', async () => {
  const logs = [];
  const result = await loadWatchRecap({
    net, addresses: [entry], visit: { at: now - day, block: 100, returnedAt: now }, head: 30_000,
    fetch: async () => new Response('', { status: 503 }),
    async rpc(url, method, params) {
      if (method === 'eth_getCode') return '0x1234';
      assert.equal(method, 'eth_getLogs');
      const [filter] = params;
      logs.push(filter);
      if (filter.address !== USDC_NATIVE_LOG || filter.topics.length !== 3) return [];
      const topic = value => '0x' + value.slice(2).padStart(64, '0');
      return [{ address: USDC_NATIVE_LOG, topics: [TRANSFER_TOPIC, topic(bob), topic(alice)],
        transactionHash: hash(1), blockNumber: '0x7530', data: '0x' + (10n ** 18n).toString(16), logIndex: '0x0' }];
    },
    pause: async () => {},
  });
  assert.equal(logs.length, 2);
  assert.equal(Math.min(...logs.map(filter => Number(filter.fromBlock))), 20_001);
  assert.equal(result.rows[0].received.amountRaw, 1_000_000n);
  assert.equal(result.rows[0].days, 1);
  assert.equal(result.rows[0].calls, null);
});

test('离开超过七天时以链上时间设下界，丢弃较早索引记录', async () => {
  const blockTime = block => (now - (200 - block) * day / 10) / 1000;
  const result = await loadWatchRecap({
    net, addresses: [entry], visit: { at: now - 10 * day, block: 100, returnedAt: now }, head: 200,
    fetch: async url => new Response(JSON.stringify({ cursor: null,
      items: url.includes('dir=in') ? [transfer(190), transfer(129)] : [] })),
    rpc: async (url, method, params) => method === 'eth_getCode' ? '0x' : { timestamp: '0x' + blockTime(Number(params[0])).toString(16) },
    pause: async () => {},
  });
  assert.equal(result.rows[0].received.count, 1);
  assert.equal(result.rows[0].days, 7);
});

test('索引满页时只保留最近一百笔并标注收窄后的范围', async () => {
  const result = await loadWatchRecap({
    net, addresses: [entry], visit: { at: now - day, block: 50, returnedAt: now }, head: 250,
    fetch: async url => new Response(JSON.stringify(url.includes('dir=in')
      ? { cursor: 'older', items: Array.from({ length: 100 }, (_, i) => transfer(250 - i)) }
      : { cursor: null, items: [transfer(100, alice, bob)] })),
    rpc: async () => '0x',
    pause: async () => {},
  });
  assert.equal(result.rows[0].received.count, 100);
  assert.equal(result.rows[0].sent.count, 0);
  assert.equal(result.rows[0].days, 1);
});

test('合约索引不可用时复用最近十二块，统计零金额直接调用', async () => {
  let reads = 0;
  const result = await loadWatchRecap({
    net, addresses: [entry], visit: { at: now - day, block: 50, returnedAt: now }, head: 250,
    fetch: async url => url.includes('dir=call') ? new Response('', { status: 503 })
      : new Response(JSON.stringify({ cursor: null, items: url.includes('dir=in') ? [transfer(150)] : [] })),
    rpc: async (url, method, params) => {
      if (method === 'eth_getCode') return '0x1234';
      assert.equal(method, 'eth_getBlockByNumber');
      assert.equal(params[1], true);
      reads++;
      return { transactions: Number(params[0]) === 247 ? [{ to: alice, from: bob, hash: hash(247), value: '0x0' }] : [] };
    },
    pause: async () => {},
  });
  assert.equal(reads, 12);
  assert.equal(result.rows[0].received.count, 1);
  assert.equal(result.rows[0].calls, 1);
  assert.equal(result.rows[0].callsDays, 1);
});
