// rpc.js：限流（HTTP 429 + JSON 错误体）必须带上错误码，供退避逻辑识别
import test from 'node:test';
import assert from 'node:assert/strict';
import { rpc } from '../src/chain/rpc.js';

const realFetch = globalThis.fetch;
test.after(() => { globalThis.fetch = realFetch; });

function mockFetch(status, body) {
  globalThis.fetch = async () => ({ ok: status >= 200 && status < 300, status, text: async () => body });
}

test('HTTP 429 带 JSON 错误体时保留 -32005', async () => {
  mockFetch(429, '{"jsonrpc":"2.0","error":{"code":-32005,"message":"rate limit exceeded"}}');
  await assert.rejects(rpc('http://x', 'eth_getLogs', []), (e) => e.code === -32005);
});

test('HTTP 429 无正文时也视为限流', async () => {
  mockFetch(429, 'Too Many Requests');
  await assert.rejects(rpc('http://x', 'eth_getLogs', []), (e) => e.code === -32005);
});

test('HTTP 500 非 JSON 报 HTTP 错误且无错误码', async () => {
  mockFetch(500, '<html>');
  await assert.rejects(rpc('http://x', 'eth_getLogs', []), (e) => /HTTP 500/.test(e.message) && e.code === undefined);
});

test('正常结果与字节统计', async () => {
  const body = '{"jsonrpc":"2.0","id":1,"result":"0x10"}';
  mockFetch(200, body);
  let n = 0;
  assert.equal(await rpc('http://x', 'eth_blockNumber', [], 1000, (len) => { n = len; }), '0x10');
  assert.equal(n, body.length);
});
