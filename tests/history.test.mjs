// 历史查询只使用假 RPC、假时钟和假等待，不访问网络。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as history from '../src/chain/history.js';
import { rpc } from '../src/chain/rpc.js';
import { NETS, USDC, TRANSFER_TOPIC, ZERO } from '../src/config.js';

const A = (i) => '0x' + i.toString(16).padStart(40, '0');
const pad = (a) => '0x' + a.slice(2).toLowerCase().padStart(64, '0');
const log = (i, block = 20000, from = A(1), to = A(2)) => ({
  address: USDC, topics: [TRANSFER_TOPIC, pad(from), pad(to)], data: '0xf4240',
  transactionHash: '0x' + block.toString(16).padStart(64, '0'), logIndex: '0x' + i.toString(16), blockNumber: '0x' + block.toString(16),
});
const error = (code, message = '测试错误') => Object.assign(new Error(message), { code });
function setup(reply = () => []) {
  const calls = [], waits = [];
  let time = 1000;
  const h = history.createHistory({ net: NETS.mainnet, getHead: () => 70000, now: () => time,
    sleep: async (ms) => { waits.push(ms); },
    rpc: async (url, method, params) => { calls.push({ url, method, params }); return reply(method, params, calls.length); },
  });
  return { h, calls, waits, advance: (ms) => { time += ms; } };
}

test('两次日志查询串行间隔 600ms，固定合约和事件，地址补零并去重解析', async () => {
  const { h, calls, waits } = setup(() => [log(1), log(1), null, log(2, 20000, A(1), A(1))]);
  const r = await h.fetchSegment(A(1).toUpperCase().replace('0X', '0x'), 10001, 20000);
  assert.equal(calls.length, 2);
  assert.deepEqual(waits, [600]);
  for (const c of calls) {
    assert.equal(c.url, NETS.mainnet.rpc); assert.equal(c.method, 'eth_getLogs');
    assert.equal(c.params[0].address, USDC); assert.equal(c.params[0].topics[0], TRANSFER_TOPIC);
    assert.equal(c.params[0].fromBlock, '0x2711'); assert.equal(c.params[0].toBlock, '0x4e20');
  }
  assert.deepEqual(calls.map((c) => c.params[0].topics), [[TRANSFER_TOPIC, pad(A(1))], [TRANSFER_TOPIC, null, pad(A(1))]]);
  assert.equal(r.transfers.length, 2); assert.equal(r.transfers[0].seenAt, 1000);
});

test('限流等待 2000ms 后仅重试一次，再失败保留错误码并提示繁忙', async () => {
  const ok = setup((m, p, n) => { if (n === 1) throw error(-32005); return []; });
  await ok.h.fetchSegment(A(1), 0, 9);
  assert.equal(ok.calls.length, 3); assert.deepEqual(ok.waits, [2000, 600]);
  const fail = setup(() => { throw error(-32005); });
  await assert.rejects(fail.h.fetchSegment(A(1), 0, 9), (e) => e.code === -32005 && /RPC 繁忙/.test(e.message));
  assert.equal(fail.calls.length, 2);
});

for (const problem of [error(-32012), new Error('请求超时（8000ms）')]) {
  test(`${problem.message} 时二分，无缝覆盖区间，最多两层`, async () => {
    const { h, calls } = setup((m, [f]) => {
      if (parseInt(f.toBlock, 16) - parseInt(f.fromBlock, 16) >= 2) throw problem;
      return [];
    });
    await h.fetchSegment(A(1), 0, 7);
    const leaves = calls.filter((c) => parseInt(c.params[0].toBlock, 16) - parseInt(c.params[0].fromBlock, 16) === 1);
    assert.equal(leaves.length, 8);
    assert.deepEqual(leaves.slice(0, 4).map((c) => [c.params[0].fromBlock, c.params[0].toBlock]), [['0x0', '0x1'], ['0x2', '0x3'], ['0x4', '0x5'], ['0x6', '0x7']]);
    const fail = setup(() => { throw problem; });
    await assert.rejects(fail.h.fetchSegment(A(1), 0, 7));
    assert.equal(fail.calls.length, 3);
  });
}

test('查询排队且失败不阻塞后续查询', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { h, calls } = setup(async (m, p, n) => { if (n === 1) { await gate; throw error(-1); } return []; });
  const first = h.fetchSegment(A(1), 0, 9);
  const rejected = assert.rejects(first);
  const second = h.fetchSegment(A(2), 0, 9);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 1);
  release(); await rejected; await second;
  assert.equal(calls.length, 3);
});

test('缓存按地址和区间隔离、60 秒过期，20 条 LRU 淘汰', async () => {
  const { h, calls, advance } = setup();
  for (let i = 1; i <= 20; i++) await h.fetchSegment(A(i), 0, 9);
  await h.fetchSegment(A(1), 0, 9);
  assert.equal(calls.length, 40);
  await h.fetchSegment(A(21), 0, 9);
  await h.fetchSegment(A(1), 0, 9);
  assert.equal(calls.length, 42);
  await h.fetchSegment(A(2), 0, 9);
  assert.equal(calls.length, 44);
  await h.fetchSegment(A(1), 10, 19);
  assert.equal(calls.length, 46);
  advance(60000); await h.fetchSegment(A(1), 0, 9);
  assert.equal(calls.length, 48);
});







test('RPC 错误保留原消息并暴露 code', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ error: { code: -32012, message: '区间过大' } }) });
  try { await assert.rejects(rpc('https://example.invalid', 'eth_getLogs', []), (e) => e.code === -32012 && e.message === '区间过大'); }
  finally { globalThis.fetch = original; }
});



test('非法区间不发请求，普通错误不重试，失败段不缓存', async () => {
  const { h, calls } = setup((m, p, n) => { if (n === 1) throw error(-1); return []; });
  for (const [from, to] of [[-1, 1], [10, 1], [0, 10000], [0.5, 9]]) await assert.rejects(h.fetchSegment(A(1), from, to));
  assert.equal(calls.length, 0);
  await assert.rejects(h.fetchSegment(A(1), 0, 9)); assert.equal(calls.length, 1);
  await h.fetchSegment(A(1), 0, 9); assert.equal(calls.length, 3);
});



test('扫描专用 RPC 统计响应文本长度，保留错误响应计量，普通 RPC 保持兼容', async () => {
  const { rpcText } = await import('../src/chain/rpc.js');
  assert.equal(typeof rpcText, 'function');
  const original = globalThis.fetch, sizes = [];
  let body = '{"jsonrpc":"2.0","result":"0x123"}';
  globalThis.fetch = async () => ({ ok: true, text: async () => body });
  try {
    assert.equal(await rpcText('https://example.invalid', 'eth_blockNumber', [], n => sizes.push(n)), '0x123');
    assert.deepEqual(sizes, [body.length]);
    body = '{"error":{"code":-32005,"message":"限流"}}';
    await assert.rejects(rpcText('https://example.invalid', 'eth_getLogs', [], n => sizes.push(n)), e => e.code === -32005);
    assert.equal(sizes[1], body.length);
  } finally { globalThis.fetch = original; }
});
