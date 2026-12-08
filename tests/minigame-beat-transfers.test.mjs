import test from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/bus.js';
import { copy } from '../src/minigames/beat/copy.js';
import { RPC_RESPONSE_LIMIT } from '../src/chain/rpc.js';
import { beatCache, beatCoveredFromBlock, startBeatCache } from '../src/minigames/beat/session-cache.js';
import { createCityCore } from '../src/city/bus.js';
import { NETS, TRANSFER_TOPIC, USDC, USDC_NATIVE_LOG } from '../src/config.js';
import { createBackfill } from '../src/venue/backfill.js';
import { attachTransferCache, createTransferCache, ensureTransfers } from '../src/minigames/beat/transfers.js';

const net = NETS.mainnet;
const word = n => '0x' + n.toString(16).padStart(64, '0');
const log = (overrides = {}) => ({
  address: USDC, topics: [TRANSFER_TOPIC, word(1), word(2)], data: word(1_234_567),
  transactionHash: '0x' + 'aB'.repeat(32), logIndex: '0xA', blockNumber: '0x3e6', ...overrides,
});
const records = count => Array.from({ length: count }, (_, at) => ({ key: String(at), at, amount: 1 }));
const options = { net, now: 10_000, blockSeconds: 0.5 };

function createFakeBus() {
  const listeners = new Map();
  return {
    on(type, fn) {
      listeners.set(type, fn);
      return () => listeners.delete(type);
    },
    emit(type, data) { listeners.get(type)?.(data); },
  };
}

test('缓存按键去重、保留最新 600 笔、隔离输入和快照的修改', () => {
  const cache = createTransferCache();
  const input = records(610).reverse();
  cache.add(input);
  cache.add([{ key: '11', at: 10_000, amount: 2 }]);
  input[0].amount = 100;
  assert.equal(cache.size, 600);
  assert.deepEqual(cache.snapshot(), records(610).slice(-600));
  const snapshot = cache.snapshot();
  snapshot[0].at = -1;
  snapshot.pop();
  assert.equal(cache.snapshot()[0].at, 10);
  assert.equal(cache.size, 600);

  const small = createTransferCache({ max: 2 });
  small.add([{ key: '旧', at: -1, amount: 2 }, ...records(2)]);
  assert.deepEqual(small.snapshot(), records(2));
});

test('接收真实总线结构，优先使用区块时间，缺失时兼容观测时间并支持取消订阅', () => {
  const bus = createFakeBus();
  const cache = createTransferCache();
  const detach = attachTransferCache(bus, cache);
  const city = createCityCore(net);
  const batch = [log({ blockTimestamp: '0x9' }), log({ logIndex: '0xb' }), log({ address: USDC_NATIVE_LOG })];
  const { cityEvents, transfers } = city.ingest(batch, 11_000);
  bus.emit('city:events', cityEvents);
  bus.emit('transfers', transfers);
  const hash = batch[0].transactionHash.toLowerCase();
  assert.deepEqual(cache.snapshot(), [
    { key: hash + ':10', at: 9000, amount: 1.234567 },
    { key: hash + ':11', at: 11_000, amount: 1.234567 },
  ]);
  detach();
  bus.emit('transfers', city.ingest([log({ logIndex: '0xc' })], 12_000).transfers);
  assert.equal(cache.size, 2);
});

test('已缓存 300 笔时直接复用数据，请求和字节开销均为 0', async () => {
  const cache = createTransferCache();
  cache.add(records(300));
  let calls = 0;
  const result = await ensureTransfers({ cache, ...options, backfill: () => { calls++; } });
  assert.equal(calls, 0);
  assert.deepEqual(result, {
    transfers: records(300).map(({ at, amount }) => ({ at, amount })),
    requests: 0, bytes: 0, pages: 0, overflow: false, source: 'bus', short: false,
  });
});

test('链头未知时先查块高，剩余请求只读一页 USDC Transfer', async () => {
  const cache = createTransferCache();
  const calls = [];
  const priorities = [];
  const backfill = createBackfill({
    bucket: () => ({ async acquire(priority) { priorities.push(priority); } }),
    async rpc(_url, method, params, _timeout, onBytes, maxBytes) {
      calls.push({ method, params, maxBytes });
      onBytes(method === 'eth_blockNumber' ? 50 : 400);
      return method === 'eth_blockNumber' ? '0x3e8' : [log()];
    },
  });
  const invocations = [];
  const signal = new AbortController().signal;
  const result = await ensureTransfers({ cache, ...options, signal, backfill: params => {
    invocations.push(params);
    return backfill(params);
  } });
  assert.deepEqual(invocations.map(({ maxRequests }) => maxRequests), [1, 1]);
  assert.deepEqual(calls, [
    { method: 'eth_blockNumber', params: [], maxBytes: 60_000 },
    { method: 'eth_getLogs', params: [{
      address: [USDC], topics: [TRANSFER_TOPIC], fromBlock: '0x3d1', toBlock: '0x3e8',
    }], maxBytes: 59_950 },
  ]);
  assert.ok(!JSON.stringify(calls[1].params).includes('ffffffff'));
  assert.deepEqual(priorities, ['backfill', 'backfill']);
  assert.deepEqual(result, {
    transfers: [{ at: 9000, amount: 1.234567 }], requests: 2, bytes: 450, pages: 1, overflow: false, source: 'bus+backfill', short: true,
  });
});

test('会话只用挂接以来最早的主轮询覆盖起点，回填窗口以前两页为限', async () => {
  const emitRanges = ranges => bus.emit('city:events', { raw: [], compound: [], ranges });
  emitRanges({ primary: { from: 1, to: 10 } });
  startBeatCache();
  assert.equal(beatCoveredFromBlock, undefined);
  emitRanges({ bridge: { from: 10, to: 99 } });
  assert.equal(beatCoveredFromBlock, undefined);
  emitRanges({ primary: { from: 800, to: 810 } });
  emitRanges({ primary: { from: 820, to: 830 } });
  emitRanges({ primary: { from: 790, to: 800 } });
  assert.equal(beatCoveredFromBlock, 790);

  let received;
  await ensureTransfers({
    cache: beatCache, ...options, head: 1000, beforeBlock: beatCoveredFromBlock,
    backfill: async params => { received = params; return { logs: [], requests: 1, bytes: 50 }; },
  });
  assert.equal(received.beforeBlock, 790);
  assert.equal(received.fromBlock, 766);
  assert.equal(received.pageBlocks, 24);
  assert.equal(received.minutes, 12 / 60);
  assert.equal(received.maxRequests, 1);
  assert.equal(received.maxBytes, 60_000);
  assert.equal(received.strictMaxBytes, true);
});

test('第二页超出剩余字节预算时保留已收到的第一页', async () => {
  const calls = [];
  const backfill = createBackfill({
    bucket: () => ({ async acquire() {} }),
    async rpc(_url, method, [filter], _timeout, onBytes, maxBytes) {
      calls.push({ method, from: Number(filter.fromBlock), to: Number(filter.toBlock), maxBytes });
      const bytes = calls.length === 1 ? 23_000 : 39_000;
      if (bytes > maxBytes) throw Object.assign(new Error('超出响应上限'), { code: RPC_RESPONSE_LIMIT });
      onBytes(bytes);
      return [log({ blockNumber: filter.toBlock })];
    },
  });
  const result = await ensureTransfers({ cache: createTransferCache(), backfill, ...options, head: 1000 });
  assert.deepEqual(calls, [
    { method: 'eth_getLogs', from: 977, to: 1000, maxBytes: 60_000 },
    { method: 'eth_getLogs', from: 948, to: 976, maxBytes: 37_000 },
  ]);
  assert.deepEqual(result.transfers, [{ at: 10_000, amount: 1.234567 }]);
  assert.equal(result.requests, 2);
  assert.equal(result.bytes, 60_000);
  assert.equal(result.pages, 1);
  assert.equal(result.overflow, true);
  assert.equal(result.short, true);
});

test('按总线同款标识合并，同一笔保留缓存时间并跳过无效日志', async () => {
  const cache = createTransferCache();
  const bus = createFakeBus();
  attachTransferCache(bus, cache);
  const city = createCityCore(net);
  bus.emit('transfers', city.ingest([log({ blockTimestamp: '0x8' })], 8500).transfers);
  const result = await ensureTransfers({ cache, ...options, head: 1000, min: 2, backfill: async () => ({
    head: 1000, requests: 1, bytes: 500,
    logs: [log({ logIndex: '0x0a' }), log({ logIndex: '0xb', data: word(9_007_199_254_740_993n) }),
      log({ address: USDC_NATIVE_LOG }), log({ removed: true }), log({ logIndex: '0x' }),
      log({ logIndex: '0xc', transactionHash: [word(10)] })],
  }) });
  assert.equal(cache.size, 2);
  assert.deepEqual(result.transfers, [{ at: 8000, amount: 1.234567 }, { at: 9000, amount: 9007199254.740993 }]);
  assert.equal(result.short, false);
});

test('回填抛错时保留缓存并标短，取消后也不写入回填结果', async () => {
  const cache = createTransferCache();
  cache.add(records(2));
  const expected = { transfers: [{ at: 0, amount: 1 }, { at: 1, amount: 1 }],
    requests: 0, bytes: 0, pages: 0, overflow: false, source: 'bus', short: true };
  const failed = await ensureTransfers({ cache, ...options, backfill: async () => { throw new Error('回填失败'); } });
  assert.deepEqual(failed, expected);

  const controller = new AbortController();
  const signal = controller.signal;
  const pending = ensureTransfers({ cache, signal, ...options, backfill: async params => {
    assert.equal(params.signal, signal);
    await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
    return { head: 1000, requests: 1, bytes: 100, logs: [log()] };
  } });
  controller.abort();
  assert.deepEqual(await pending, expected);
  let calls = 0;
  await ensureTransfers({ cache, signal, ...options, backfill: () => { calls++; } });
  assert.equal(calls, 0);
  assert.equal(cache.size, 2);
});

test('无外部取消信号时，下一次开局仍读取新的区块窗口', async () => {
  let pages = 0;
  const backfill = createBackfill({
    bucket: () => ({ async acquire() {} }),
    async rpc(_url, _method, [filter]) {
      pages++;
      return [log({ blockNumber: filter.toBlock, logIndex: '0x' + pages.toString(16) })];
    },
  });
  const cache = createTransferCache();
  await ensureTransfers({ cache, backfill, ...options, head: 1000 });
  const second = await ensureTransfers({ cache, backfill, ...options, head: 1002, now: 11_000 });
  assert.equal(pages, 4);
  assert.deepEqual(second.transfers.map(({ at }) => at), [-2_000, -1_000, 10_000, 11_000]);
});

test('回填优先采用真实区块时间，缺失时再估算', async () => {
  const result = await ensureTransfers({
    cache: createTransferCache(), ...options, head: 1000,
    backfill: async () => ({
      requests: 1, bytes: 800,
      logs: [log({ blockTimestamp: '0x7' }), log({ logIndex: '0xb' })],
    }),
  });
  assert.deepEqual(result.transfers, [{ at: 7000, amount: 1.234567 }, { at: 9000, amount: 1.234567 }]);
});

test('同一时间的总线和回填转账按键排序，同时保持输入快照的隐私', async () => {
  const cache = createTransferCache({ max: 2 });
  cache.add([
    { at: 8000, key: 'c', amount: 3 },
    { at: 8000, key: 'a', amount: 1 },
    { at: 8000, key: 'b', amount: 2 },
  ]);
  const { transfers } = await ensureTransfers({ cache, ...options, min: 2 });
  assert.deepEqual(transfers, [{ at: 8000, amount: 2 }, { at: 8000, amount: 3 }]);
});

test('缓存笔数除以时间跨度，决定第一页块数', async () => {
  const cache = createTransferCache();
  cache.add(records(10).map(({ at, ...entry }) => ({ ...entry, at: at * 500 })));
  const calls = [];
  const backfill = createBackfill({
    bucket: () => ({ async acquire() {} }),
    async rpc(_url, method, [filter], _timeout, onBytes, maxBytes) {
      calls.push({ method, filter, maxBytes });
      onBytes(10_000);
      return [];
    },
  });
  await ensureTransfers({ cache, backfill, ...options, head: 1000, beforeBlock: 950 });
  assert.deepEqual(calls[0], {
    method: 'eth_getLogs',
    filter: { address: [USDC], topics: [TRANSFER_TOPIC], fromBlock: '0x396', toBlock: '0x3b5' },
    maxBytes: 60_000,
  });
  assert.ok(calls.every(({ filter }) => !JSON.stringify(filter).toLowerCase().includes('ffffffff')));
});

test('第一页 10 KB 覆盖 10 秒时，第二页紧邻并覆盖 37.5 秒', async () => {
  const cache = createTransferCache();
  cache.add(records(10).map(({ at, ...entry }) => ({ ...entry, at: at * 310 })));
  const calls = [];
  const backfill = createBackfill({
    bucket: () => ({ async acquire() {} }),
    async rpc(_url, _method, [filter], _timeout, onBytes, maxBytes) {
      calls.push({ from: Number(filter.fromBlock), to: Number(filter.toBlock), maxBytes });
      onBytes(calls.length === 1 ? 10_000 : 37_500);
      return [];
    },
  });
  const result = await ensureTransfers({ cache, backfill, ...options, head: 1000 });
  assert.deepEqual(calls, [
    { from: 981, to: 1000, maxBytes: 60_000 },
    { from: 906, to: 980, maxBytes: 50_000 },
  ]);
  assert.equal(result.requests, 2);
  assert.equal(result.bytes, 47_500);
  assert.equal(result.pages, 2);
  assert.equal(result.overflow, false);
});

test('第一页超过字节上限时用总线缓存结算回填，且只发一次请求', async () => {
  const cache = createTransferCache();
  cache.add(records(1));
  const calls = [];
  const backfill = createBackfill({
    bucket: () => ({ async acquire() {} }),
    async rpc(_url, method, params) {
      calls.push({ method, params });
      throw Object.assign(new Error('超出响应上限'), { code: RPC_RESPONSE_LIMIT });
    },
  });
  const result = await ensureTransfers({ cache, backfill, ...options, head: 1000 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'eth_getLogs');
  assert.deepEqual(result, {
    transfers: [{ at: 0, amount: 1 }], requests: 1, bytes: 60_000, pages: 0, overflow: true,
    source: 'bus+backfill', short: true,
  });
});

test('缓存少于 10 笔或跨度为零时流量未知', () => {
  const cache = createTransferCache();
  cache.add(records(9));
  assert.equal(cache.rate, undefined);
  const batch = createTransferCache();
  batch.add(records(10).map(entry => ({ ...entry, at: 1 })));
  assert.equal(batch.rate, undefined);
  batch.add([{ key: '10', at: 1001, amount: 1 }]);
  assert.equal(batch.rate, 11);
});

test('中英文开局提示覆盖默认等待时间、实测等待时间与就绪状态', () => {
  assert.equal(copy.zh.transferProgress(4), '已收到 4 笔链上转账 · 攒到 120 笔谱面就不重复（大约还要 39 秒）');
  assert.equal(copy.zh.transferProgress(10, 55), '已收到 10 笔链上转账 · 攒到 120 笔谱面就不重复（大约还要 55 秒）');
  assert.equal(copy.zh.transferProgress(120), '已收到 120 笔链上转账 · 够了，可以开始');
  assert.equal(copy.en.transferProgress(4), '4 on-chain transfers received · 120 for a chart without repeats (about 39 s to go)');
  assert.equal(copy.en.transferProgress(10, 55), '10 on-chain transfers received · 120 for a chart without repeats (about 55 s to go)');
  assert.equal(copy.en.transferProgress(132), '132 on-chain transfers received · Ready to play');
});

test('第一页完整返回且恰好用完预算时保留该页，超限标记为 false', async () => {
  const backfill = createBackfill({
    bucket: () => ({ async acquire() {} }),
    async rpc(_url, _method, _params, _timeout, onBytes) {
      onBytes(60_000);
      return [log()];
    },
  });
  const result = await ensureTransfers({ cache: createTransferCache(), backfill, ...options, head: 1000 });
  assert.deepEqual(result, {
    transfers: [{ at: 9000, amount: 1.234567 }], requests: 1, bytes: 60_000, pages: 1, overflow: false,
    source: 'bus+backfill', short: true,
  });
});
