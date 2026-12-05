import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTokenBucket, createBackoff } from '../src/city/budget.js';

test('令牌桶允许三次突发，并按每秒零点五个令牌补充', async () => {
  let now = 0;
  const waits = [];
  const bucket = createTokenBucket({ now: () => now, wait: async ms => { waits.push(ms); now += ms; } });
  await Promise.all([bucket.acquire('receipt'), bucket.acquire('L0'), bucket.acquire('receipt')]);
  assert.deepEqual(waits, []);
  await bucket.acquire('L0');
  assert.deepEqual(waits, [2000]);
  now += 4000;
  await bucket.acquire('receipt');
  await bucket.acquire('receipt');
  assert.deepEqual(waits, [2000]);
});

test('等待同一个令牌时主轮询优先，收据按排队顺序继续', async () => {
  let now = 0;
  const waiters = [];
  const bucket = createTokenBucket({ now: () => now, wait: ms => new Promise(resolve => {
    waiters.push(() => { now += ms; resolve(); });
  }) });
  await Promise.all(Array.from({ length: 3 }, () => bucket.acquire('receipt')));
  const order = [];
  const receipt = bucket.acquire('receipt').then(() => order.push('收据一'));
  await Promise.resolve();
  const second = bucket.acquire('receipt').then(() => order.push('收据二'));
  const l0 = bucket.acquire('L0').then(() => order.push('主轮询'));
  waiters.shift()();
  await l0;
  assert.deepEqual(order, ['主轮询']);
  waiters.shift()();
  await receipt;
  waiters.shift()();
  await second;
  assert.deepEqual(order, ['主轮询', '收据一', '收据二']);
});

test('两种限流信号逐档降级并封顶，连续成功五次恢复一档', () => {
  const backoff = createBackoff({ now: () => 0, random: () => 0.5 });
  const rateLimit = { code: -32005 };
  assert.equal(backoff.interval(), 6000);
  backoff.record({ status: 429 });
  assert.deepEqual([backoff.level, backoff.interval()], [1, 12000]);
  backoff.record(rateLimit);
  assert.equal(backoff.interval(), 30000);
  backoff.record(rateLimit);
  backoff.record(rateLimit);
  assert.deepEqual([backoff.level, backoff.interval()], [3, 60000]);
  for (let i = 0; i < 4; i++) backoff.record();
  assert.equal(backoff.level, 3);
  backoff.record(new Error('普通失败'));
  for (let i = 0; i < 5; i++) backoff.record();
  assert.equal(backoff.level, 2);
  for (let i = 0; i < 10; i++) backoff.record();
  assert.equal(backoff.level, 0);
});

test('六十秒内两次超时才进入一级，后续升级由限流触发', () => {
  let now = 0;
  const backoff = createBackoff({ now: () => now, random: () => 0.5 });
  const timeout = new Error('请求超时（8000ms）');
  backoff.record(timeout);
  now = 60_001;
  backoff.record(timeout);
  assert.equal(backoff.level, 0);
  now = 120_001;
  backoff.record(timeout);
  backoff.record(timeout);
  assert.equal(backoff.level, 1);
});

test('前台抖动可注入，后台固定三十秒', () => {
  let draw = 0;
  const backoff = createBackoff({ now: () => 0, random: () => draw });
  assert.equal(backoff.interval(), 5700);
  draw = 1;
  assert.equal(backoff.interval(), 6300);
  assert.equal(backoff.interval(true), 30000);
});

test('环境查询在主轮询和收据之后获得令牌', async () => {
  const bucket = createTokenBucket({ now: () => 0, wait: async () => {} });
  const order = [];
  await Promise.all(['ambient', 'receipt', 'L0'].map(priority => bucket.acquire(priority).then(() => order.push(priority))));
  assert.deepEqual(order, ['L0', 'receipt', 'ambient']);
});

test('回填比主轮询与收据低，比环境查询高', async () => {
  let now = 0;
  const bucket = createTokenBucket({ now: () => now, wait: async ms => { now += ms; } });
  const order = [];
  await Promise.all(['ambient', 'backfill', 'receipt', 'L0'].map(priority => bucket.acquire(priority).then(() => order.push(priority))));
  assert.deepEqual(order, ['L0', 'receipt', 'backfill', 'ambient']);
});
