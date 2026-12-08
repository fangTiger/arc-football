import test from 'node:test';
import assert from 'node:assert/strict';
import { NETS } from '../src/config.js';
import { createRpcPool, MAINNET_RPC_URLS, isImmutableRpc } from '../src/chain/rpc-pool.js';

const [official, drpc, blockdaemon, quicknode] = MAINNET_RPC_URLS;
const hash = '0x' + '12'.repeat(32);
const head = 100;
const logs = (toBlock, fromBlock = '0x1') => [{ fromBlock, toBlock }];
const limited = () => Object.assign(new Error('限流'), { code: -32005 });

test('按方法、交易哈希和已知链头分类', () => {
  for (const [method, params, expected] of [
    ['eth_call', [{}, 'latest'], true],
    ['eth_getCode', ['0x1', 'latest'], true],
    ['eth_getTransactionReceipt', [hash], true],
    ['eth_getTransactionReceipt', ['latest'], false],
    ['eth_getLogs', logs('0x50'), true],
    ['eth_getLogs', logs('0x51'), false],
    ['eth_getLogs', logs('latest'), false],
    ['eth_getLogs', logs('0x50', 'earliest'), false],
    ['eth_getLogs', logs('0x40', '0x50'), false],
    ['eth_getBlockByNumber', ['0x50', false], true],
    ['eth_getBlockByNumber', ['0x51', false], false],
    ['eth_getBlockByNumber', ['finalized', false], false],
    ['eth_blockNumber', [], false],
    ['eth_getBalance', ['0x1', '0x20'], false],
  ]) assert.equal(isImmutableRpc(method, params, head), expected, method + JSON.stringify(params));
  assert.equal(isImmutableRpc('eth_getLogs', logs('0x50')), false);
});

test('备用节点轮转，并发请求共享每节点 30 秒滑动额度', async () => {
  let time = 0;
  const pool = createRpcPool(() => time);
  const call = () => pool.request(official, 'eth_call', [], url => url, { immutable: true });
  const first = await Promise.all(Array.from({ length: 19 }, call));
  assert.deepEqual(first, [...Array.from({ length: 6 }, () => [drpc, blockdaemon, quicknode]).flat(), official]);
  time = 29_999;
  assert.equal(await call(), official);
  time++;
  assert.equal(await call(), drpc);
  assert.deepEqual(pool.snapshot(official).map(({ requests, failures }) => [requests, failures]),
    [[2, 0], [7, 0], [6, 0], [6, 0]]);
});

for (const [label, error] of [
  ['429', { status: 429 }], ['-32005', { code: -32005 }], ['5xx', { status: 503, code: -32603 }],
  ['网络错误', { name: 'TypeError' }], ['超时', { name: 'TimeoutError' }],
]) test(label + ' 使备用节点冷却 60 秒', async () => {
  let time = 10;
  const pool = createRpcPool(() => time);
  const call = () => pool.request(official, 'eth_call', [], url => {
    if (url === drpc && time === 10) throw Object.assign(new Error(label), error);
    return url;
  }, { immutable: true });
  assert.equal(await call(), blockdaemon);
  assert.equal(pool.snapshot(official)[1].cooldownUntil, 60_010);
  time = 60_009;
  assert.equal(await call(), quicknode);
  assert.equal(await call(), blockdaemon);
  time++;
  assert.equal(await call(), quicknode);
  assert.equal(await call(), drpc);
});

test('连续失败三次冷却五分钟，成功后重新计数', async () => {
  let time = 0, fail = true;
  const pool = createRpcPool(() => time);
  const call = () => pool.request(official, 'eth_call', [], url => {
    if (url !== official && fail) throw limited();
    return url;
  }, { immutable: true });
  for (const at of [0, 60_000, 120_000]) {
    time = at;
    assert.equal(await call(), official);
  }
  assert.deepEqual(pool.snapshot(official).slice(1).map(node => [node.failures, node.cooldownUntil]),
    [[3, 420_000], [3, 420_000], [3, 420_000]]);
  time = 419_999;
  assert.equal(await call(), official);
  time++;
  fail = false;
  assert.deepEqual(await Promise.all([call(), call(), call()]), [drpc, blockdaemon, quicknode]);
  fail = true;
  assert.equal(await call(), official);
  assert.equal(pool.snapshot(official)[1].cooldownUntil, 480_000);
});

test('官方失败时仅显式提供链头的固定旧区块可以转发', async () => {
  const pool = createRpcPool(() => 0);
  const seen = [];
  const send = url => {
    seen.push(url);
    if (url === official) throw limited();
    return url;
  };
  await assert.rejects(pool.request(official, 'eth_getLogs', logs('0x51'), send, { immutable: true, head }));
  await assert.rejects(pool.request(official, 'eth_getBlockByNumber', ['0x50', false], send));
  await assert.rejects(pool.request(official, 'eth_blockNumber', [], send, { immutable: true, head }));
  assert.deepEqual(seen, [official, official, official]);
  const fresh = createRpcPool(() => 0);
  assert.equal(await fresh.request(official, 'eth_getLogs', logs('0x50'), send, { head }), blockdaemon);
  assert.deepEqual(seen.slice(-2), [official, blockdaemon]);
});

test('测试网只走官方节点，失败时也不转发', async () => {
  const pool = createRpcPool(() => 0);
  const url = NETS.testnet.rpc;
  const seen = [];
  await assert.rejects(pool.request(url, 'eth_call', [], endpoint => {
    seen.push(endpoint);
    throw limited();
  }, { immutable: true }));
  assert.deepEqual(seen, [url]);
  assert.equal(pool.snapshot(url).length, 1);
});

test('调用方取消和普通合约错误不触发切换或冷却', async () => {
  const pool = createRpcPool(() => 0);
  const controller = new AbortController();
  await assert.rejects(pool.request(official, 'eth_call', [], () => {
    controller.abort();
    throw controller.signal.reason;
  }, { immutable: true, signal: controller.signal }), { name: 'AbortError' });
  await assert.rejects(pool.request(official, 'eth_call', [], () => {
    throw Object.assign(new Error('合约回退'), { code: 3 });
  }, { immutable: true }), { code: 3 });
  assert.deepEqual(pool.snapshot(official).map(({ requests, failures, cooldownUntil }) =>
    [requests, failures, cooldownUntil]), [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 0, 0]]);
});

test('历史日志不发往 dRPC（免费档只接受 100 块以内的范围）', async () => {
  const pool = createRpcPool(() => 0);
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(await pool.request(official, 'eth_getLogs', logs('0x50'), url => url, { immutable: true, head }));
  }
  assert.ok(!seen.includes(drpc));
  assert.deepEqual(new Set(seen), new Set([blockdaemon, quicknode]));
});

test('备用节点的 HTTP 层拒绝不冷却，改用下一个节点', async () => {
  const pool = createRpcPool(() => 0);
  const result = await pool.request(official, 'eth_call', [], url => {
    if (url === drpc) throw Object.assign(new Error('HTTP 400'), { status: 400, code: 35 });
    return url;
  }, { immutable: true });
  assert.equal(result, blockdaemon);
  const node = pool.snapshot().find(item => item.url === drpc);
  assert.equal(node.failures, 1);
  assert.equal(node.cooldownUntil, 0);
});

test('硬请求预算下历史日志只向一个节点发出请求', async () => {
  const pool = createRpcPool(() => 0);
  const seen = [];
  await assert.rejects(pool.request(official, 'eth_getLogs', logs('0x50'), url => {
    seen.push(url);
    if (url === blockdaemon) throw limited();
    return [];
  }, { immutable: true, head, singleAttempt: true }), /限流/);
  assert.deepEqual(seen, [blockdaemon]);
});

test('历史页发往备用节点时不调用 gate', async () => {
  const pool = createRpcPool(() => 0);
  const routing = { immutable: true, head, gate: async () => assert.fail('备用节点不领令牌') };
  assert.equal(await pool.request(official, 'eth_getLogs', logs('0x50'), url => url, routing), blockdaemon);
});

for (const singleAttempt of [false, true]) {
  test('备用节点用尽时先等 gate 再发往官方节点，单次模式：' + singleAttempt, async () => {
    const pool = createRpcPool(() => 0);
    const routing = { immutable: true, head, singleAttempt };
    for (let i = 0; i < 12; i++) {
      await pool.request(official, 'eth_getLogs', logs('0x50'), url => url, routing);
    }
    const seen = [];
    const { promise, resolve } = Promise.withResolvers();
    const result = pool.request(official, 'eth_getLogs', logs('0x50'), url => seen.push(url), {
      ...routing, gate: () => { seen.push('gate'); return promise; },
    });
    try {
      assert.deepEqual(seen, ['gate']);
    } finally {
      resolve();
    }
    await result;
    assert.deepEqual(seen, ['gate', official]);
  });
}

test('测试网和未知 URL 忽略 gate', async () => {
  const pool = createRpcPool(() => 0);
  const gate = async () => assert.fail('只有主网官方节点执行 gate');
  for (const url of [NETS.testnet.rpc, 'https://example.test']) {
    assert.equal(await pool.request(url, 'eth_call', [], endpoint => endpoint, { immutable: true, gate }), url);
  }
});

test('历史页先试官方时，gate 领到令牌后才发送，节点限流再转备用', async () => {
  const pool = createRpcPool(() => 0);
  const seen = [];
  const result = await pool.request(official, 'eth_getLogs', logs('0x50'), url => {
    seen.push(url);
    if (url === official) throw limited();
    return url;
  }, { head, gate: async () => { seen.push('gate'); } });
  assert.equal(result, blockdaemon);
  assert.deepEqual(seen, ['gate', official, blockdaemon]);
});

test('gate 拒绝时原样抛出，历史页不会转发或计入节点失败', async () => {
  const pool = createRpcPool(() => 0);
  const error = limited();
  await assert.rejects(pool.request(official, 'eth_getLogs', logs('0x50'), () => assert.fail('不应发送'), {
    head, gate: async () => { throw error; },
  }), received => received === error);
  assert.ok(pool.snapshot().every(node => !node.requests && !node.failures));
});

test('等待 gate 期间取消，gate 完成后不发送请求', async () => {
  const pool = createRpcPool(() => 0);
  const controller = new AbortController();
  const task = pool.request(official, 'eth_blockNumber', [], () => assert.fail('不应发送'), {
    signal: controller.signal, gate: async () => { controller.abort(); },
  });
  await assert.rejects(task, error => error === controller.signal.reason);
  assert.equal(pool.snapshot()[0].requests, 0);
});
