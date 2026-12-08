import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeFunctionData } from 'viem';
import { aggregateAbi, multicallItems, multicallResult, mockMulticall } from './helpers/multicall.mjs';
import { createCallBatcher, decodeAggregate3, encodeAggregate3, MULTICALL3 } from '../src/chain/multicall.js';
import { NETS } from '../src/config.js';
import { createRpcPool, MAINNET_RPC_URLS } from '../src/chain/rpc-pool.js';

const net = NETS.mainnet;
const target = '0x' + 'ab'.repeat(20);
const value = '0x' + 'ff'.repeat(32);
const data = index => '0x' + index.toString(16).padStart(8, '0');

function setup(read = call => mockMulticall(call, () => value), pool) {
  const batches = [], charges = [];
  const batcher = createCallBatcher({ net, bucket: { async acquire(priority) { charges.push(priority); } },
    async rpc(url, method, [call, tag], _timeout, _onBytes, _limit, signal, routing) {
      assert.deepEqual([url, method, tag], [net.rpc, 'eth_call', 'latest']);
      const send = endpoint => { batches.push(call); return read(call, endpoint); };
      if (pool) return pool.request(url, method, [call, tag], send, { ...routing, signal });
      await routing.gate();
      return send(url);
    },
  });
  return { batcher, batches, charges };
}

test('aggregate3 请求和动态响应与 viem 编解码一致，空返回和失败项都返回 null', () => {
  const calls = ['0x', data(1), '0x' + 'cc'.repeat(35)].map(callData => ({ target, callData }));
  assert.equal(encodeAggregate3(calls), encodeFunctionData({
    abi: aggregateAbi, functionName: 'aggregate3', args: [calls.map(call => ({ ...call, allowFailure: true }))],
  }));
  const response = multicallResult([
    { success: true, returnData: value + '12'.repeat(35) },
    { success: true, returnData: '0x' },
    { success: false, returnData: value },
    { success: true, returnData: '0xff' },
  ]);
  assert.deepEqual(decodeAggregate3(response, 4), [value + '12'.repeat(35), null, null, null]);
  assert.throws(() => decodeAggregate3(response, 3));
  assert.throws(() => decodeAggregate3(response.slice(0, 150), 4));
});

test('未满的批次在 30 毫秒窗口结束时才发出', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { batcher, batches, charges } = setup();
  const result = batcher.call(target, data(0));
  t.mock.timers.tick(29);
  assert.deepEqual(charges, []);
  assert.deepEqual(batches, []);
  t.mock.timers.tick(1);
  return result.then(output => {
    assert.equal(output, value);
    assert.deepEqual(charges, ['receipt']);
  });
});

test('窗口合并、同批去重，每批最多 40 项且只申请一次额度', async () => {
  const { batcher, batches, charges } = setup();
  const first = batcher.call(target, data(0));
  await Promise.resolve();
  const duplicate = batcher.call(target.toUpperCase().replace('0X', '0x'), data(0));
  const second = batcher.call(target, data(1));
  assert.deepEqual(batches, []);
  assert.deepEqual(await Promise.all([first, duplicate, second]), [value, value, value]);
  assert.equal(batches[0].to, MULTICALL3);
  assert.deepEqual(multicallItems(batches[0].data).map(call => call.data), [data(0), data(1)]);
  await Promise.all(Array.from({ length: 81 }, (_, i) => batcher.call(target, data(i))));
  assert.deepEqual(batches.map(call => multicallItems(call.data).length), [2, 40, 40, 1]);
  assert.deepEqual(charges, Array(4).fill('receipt'));
});

test('取消移除排队项，重复调用各自取消，发出的批次仍能完成', async () => {
  let start, finish;
  const started = new Promise(resolve => { start = resolve; });
  const gate = new Promise(resolve => { finish = resolve; });
  const { batcher, batches } = setup(async call => { start(); await gate; return mockMulticall(call, () => value); });
  const queued = new AbortController(), sent = new AbortController();
  const removed = assert.rejects(batcher.call(target, data(1), { signal: queued.signal }), { name: 'AbortError' });
  const cancelled = assert.rejects(batcher.call(target, data(2), { signal: sent.signal }), { name: 'AbortError' });
  const retained = batcher.call(target, data(2));
  queued.abort();
  await removed;
  await started;
  sent.abort();
  await cancelled;
  finish();
  assert.deepEqual(multicallItems(batches[0].data), [{ to: target, data: data(2) }]);
  assert.equal(await retained, value);
});

test('整批网络或格式失败后可重试，只有空批响应触发降级', async () => {
  let attempt = 0;
  const { batcher, batches } = setup(call => {
    if (++attempt === 1) throw new Error('模拟限流');
    if (attempt === 2) return '0x1234';
    return mockMulticall(call, () => value);
  });
  const call = () => batcher.call(target, data(0));
  await Promise.all([assert.rejects(call(), /模拟限流/), assert.rejects(call(), /模拟限流/)]);
  await assert.rejects(call());
  assert.equal(await call(), value);
  assert.deepEqual(batches.map(call => call.to), Array(3).fill(MULTICALL3));
});

test('Multicall3 返回 0x 后，本批和后续调用都退回单项', async () => {
  const { batcher, batches, charges } = setup(call => call.to === MULTICALL3 ? '0x' : data(1) === call.data ? '0x' : value);
  assert.deepEqual(await Promise.all([batcher.call(target, data(0)), batcher.call(target, data(1))]), [value, null]);
  assert.equal(await batcher.call(target, data(2)), value);
  assert.deepEqual(batches.map(call => call.to), [MULTICALL3, target, target, target]);
  assert.equal(charges.length, 4);
});


test('批次只余一项时，V3 的两项读数一起进入下一批', async () => {
  const { batcher, batches } = setup();
  const queued = Array.from({ length: 39 }, (_, i) => batcher.call(target, data(i)));
  const pairCalls = [data(39), data(40)];
  const pair = batcher.callTogether(target, pairCalls);
  assert.deepEqual(await pair, [value, value]);
  await Promise.all(queued);
  assert.deepEqual(batches.map(call => multicallItems(call.data).length), [39, 2]);
  assert.deepEqual(multicallItems(batches[1].data).map(call => call.data), pairCalls);
});

test('批量和退回单项的查询走备用节点时不领令牌，回官方时才领', async () => {
  const pool = createRpcPool(() => 0);
  const endpoints = [];
  const { batcher, charges } = setup((call, endpoint) => {
    endpoints.push(endpoint);
    return call.to === MULTICALL3 ? '0x' : value;
  }, pool);
  assert.equal(await batcher.call(target, data(0)), value);
  assert.deepEqual(endpoints, MAINNET_RPC_URLS.slice(1, 3));
  assert.deepEqual(charges, []);
  for (let i = 0; i < 16; i++) {
    await pool.request(net.rpc, 'eth_call', [], url => url, { immutable: true });
  }
  assert.equal(await batcher.call(target, data(1)), value);
  assert.equal(endpoints.at(-1), net.rpc);
  assert.deepEqual(charges, ['receipt']);
});
