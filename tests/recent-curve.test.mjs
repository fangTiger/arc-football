import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRecentCurve } from '../src/chain/recent-curve.js';
import { RECENT_VERSION } from '../src/chain/recent-contract.js';

const now = 1_800_000_000_000;
const curve = {
  version: RECENT_VERSION, net: 'mainnet', scope: 'curve', generatedAt: now, toMs: now,
  fromMs: now - 3_600_000, sampled: true,
  minutes: Array.from({ length: 60 }, () => ({ counts: {}, events: [] })),
};

test('客户端在 503 及准备中响应后重试并接收完整曲线', async () => {
  const started = performance.now();
  const replies = [
    new Response(null, { status: 503, headers: { 'Retry-After': '0' } }),
    Response.json({ warming: true }),
    Response.json(curve),
  ];
  const data = await loadRecentCurve('mainnet', { now: () => now, retryDelayMs: 5, fetch: async url => {
    assert.equal(url, '/api/recent?curve=');
    return replies.shift();
  } });
  assert.deepEqual(data, curve);
  assert.equal(replies.length, 0);
  assert.ok(performance.now() - started >= 950);
});

test('外部信号中止后取消退避等待', async () => {
  let requests = 0;
  const controller = new AbortController();
  const result = loadRecentCurve('mainnet', { signal: controller.signal, fetch: async () => {
    requests++;
    setTimeout(() => controller.abort(), 20);
    return new Response(null, { status: 503, headers: { 'Retry-After': '35' } });
  } });
  assert.equal(await result, undefined);
  assert.equal(controller.signal.aborted, true);
  assert.equal(requests, 1);
});

test('外部信号中止后取消进行中的请求', async () => {
  const controller = new AbortController();
  let requestSignal;
  const result = loadRecentCurve('mainnet', { signal: controller.signal, fetch: async (_url, options) => {
    requestSignal = options.signal;
    return new Promise(() => {});
  } });
  controller.abort();
  assert.equal(await result, undefined);
  assert.equal(requestSignal.aborted, true);
});

test('客户端重试总预算包含请求及 Retry-After 等待', async () => {
  let requests = 0;
  const result = await loadRecentCurve('mainnet', { totalTimeoutMs: 40, retryDelayMs: 5, fetch: async () => {
    requests++;
    return requests < 2 ? new Response(null, { status: 503 }) : new Promise(() => {});
  } });
  assert.equal(result, undefined);
  assert.equal(requests, 2);
});

test('客户端尊重 HTTP 日期格式的 Retry-After，超过总预算后停止', async () => {
  let requests = 0;
  const result = await loadRecentCurve('mainnet', { now: () => now, totalTimeoutMs: 40, retryDelayMs: 5, fetch: async () => {
    requests++;
    return new Response(null, { status: 503, headers: { 'Retry-After': new Date(now + 60_000).toUTCString() } });
  } });
  assert.equal(result, undefined);
  assert.equal(requests, 1);
});

test('客户端单次请求超时后取消该请求并在总预算内重试', async () => {
  let requests = 0, firstSignal;
  const data = await loadRecentCurve('mainnet', { now: () => now, timeoutMs: 30, retryDelayMs: 5, fetch: async (_url, { signal }) => {
    if (++requests === 1) {
      firstSignal = signal;
      return new Promise(() => {});
    }
    return Response.json(curve);
  } });
  assert.equal(firstSignal.aborted, true);
  assert.equal(requests, 2);
  assert.deepEqual(data, curve);
});


test('客户端兼容带全量场所列表和不带列表的同版本曲线', async () => {
  for (const data of [curve, { ...curve, exact: ['bridge', 'mint'] }]) {
    assert.deepEqual(await loadRecentCurve('mainnet', { now: () => now, fetch: async () => Response.json(data) }), data);
  }
});

test('城市先接受旧曲线，随后单次复取更新的真实窗口', async () => {
  const { refreshRecentCurve } = await import('../src/chain/recent-curve.js');
  const toMs = now - 7200_000;
  const stale = { ...curve, generatedAt: toMs, fromMs: toMs - 3600_000, toMs };
  let requests = 0;
  const options = { now: () => now, refreshDelayMs: 5, fetch: async url => {
    if (++requests === 1) {
      assert.equal(url, '/api/recent?curve=');
      return Response.json(stale);
    }
    assert.equal(url, '/api/recent?curve=latest');
    return Response.json(curve);
  } };
  const first = await loadRecentCurve('mainnet', options);
  assert.deepEqual(first, stale);
  assert.equal(requests, 1);
  assert.deepEqual(await refreshRecentCurve('mainnet', first, options), curve);
  assert.equal(requests, 2);
});
