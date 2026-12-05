import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const hash = n => '0x' + n.toString(16).padStart(64, 'a');
const messenger = '0x28b5a0e9c621a5badaa536219b3a228c8168cf5d';
const wallet = '0x77777777dcc4d5a8b6e418fd04d8997ef11000ee';

test('真实跨链铸造收据识别入城并给出合约和日志序号', async () => {
  const { classifyReason } = await import('../src/venue/mint/reasons.js');
  const { ROLES } = await import('../src/city/registry.js');
  const { logs } = JSON.parse(readFileSync(new URL('./fixtures/city/mint.json', import.meta.url)));
  const result = classifyReason('mint', logs, ROLES.mainnet);
  assert.equal(result.reason, 'cctp-in');
  const evidence = logs.filter(log => ROLES.mainnet[log.address]?.role === 'cctp')
    .map(log => ({ role: 'cctp', address: log.address, logIndex: Number(log.logIndex) }));
  assert.ok(evidence.some(item => item.address === messenger));
  assert.deepEqual(result.evidence, evidence);
});

test('双方向、Gateway、无角色与同时命中时的分类', async () => {
  const { classifyReason } = await import('../src/venue/mint/reasons.js');
  const { ROLES } = await import('../src/city/registry.js');
  const gateway = { address: wallet.toUpperCase(), logIndex: '0x7' };
  const cctp = { address: messenger, logIndex: 8 };
  assert.deepEqual(classifyReason('mint', [gateway], ROLES.mainnet), {
    reason: 'gateway-in', evidence: [{ role: 'gateway', address: wallet, logIndex: 7 }],
  });
  assert.equal(classifyReason('burn', [gateway], ROLES.mainnet).reason, 'gateway-out');
  assert.deepEqual(classifyReason('burn', [gateway, cctp], ROLES.mainnet), {
    reason: 'cctp-out', evidence: [{ role: 'cctp', address: messenger, logIndex: 8 }],
  });
  assert.deepEqual(classifyReason('mint', [gateway, cctp], ROLES.testnet), { reason: 'other', evidence: [] });
});

test('详情卡立即走令牌桶，缓存命中与并发请求不再发 RPC，且读取刷新 LRU', async () => {
  const { createReasonQueue } = await import('../src/venue/mint/reasons.js');
  const calls = [];
  const queue = createReasonQueue({
    rpc: async tx => { calls.push(tx); return { logs: [] }; },
    bucket: { acquire: async priority => assert.equal(priority, 'receipt') },
    cacheSize: 2,
  });
  const read = tx => queue.request(tx, { urgent: true });
  await Promise.all([read(hash(1)), read(hash(1).toUpperCase())]);
  await read(hash(2));
  await read(hash(1));
  await read(hash(3));
  assert.deepEqual(calls, [hash(1), hash(2), hash(3)]);
  assert.equal(queue.peek(hash(2)), undefined);
  assert.deepEqual(queue.stats(), { cached: 2, reads: 3, queued: 0 });
});

test('后台读取隔 6 秒，详情卡可提前处理排队项，失败后继续并可重试', async () => {
  const { createReasonQueue } = await import('../src/venue/mint/reasons.js');
  let now = 0;
  const sleepers = [], calls = [];
  const queue = createReasonQueue({
    rpc: async tx => {
      calls.push([tx, now]);
      if (tx === hash(1) && calls.length === 1) throw new Error('收据暂不可用');
      return { logs: [] };
    },
    bucket: { acquire: async priority => assert.equal(priority, 'receipt') },
    now: () => now,
    wait: ms => new Promise(resolve => sleepers.push({ due: now + ms, resolve })),
  });
  await assert.rejects(queue.request(hash(1)), /收据暂不可用/);
  const second = queue.request(hash(2));
  const third = queue.request(hash(3));
  assert.equal(queue.stats().queued, 2);
  assert.equal(queue.request(hash(3), { urgent: true }), third);
  await third;
  assert.deepEqual(calls, [[hash(1), 0], [hash(3), 0]]);
  now = 6_000;
  for (const sleeper of sleepers.splice(0)) {
    assert.equal(sleeper.due, now);
    sleeper.resolve();
  }
  await second;
  await queue.request(hash(1), { urgent: true });
  assert.deepEqual(calls, [[hash(1), 0], [hash(3), 0], [hash(2), 6_000], [hash(1), 6_000]]);
});

test('空收据不缓存，令牌申请失败不计为 RPC 读取', async () => {
  const { createReasonQueue } = await import('../src/venue/mint/reasons.js');
  let claims = 0, calls = 0;
  const queue = createReasonQueue({
    rpc: async () => ++calls === 1 ? null : { logs: [] },
    bucket: { acquire: async () => { if (++claims === 1) throw new Error('令牌暂不可用'); } },
  });
  const read = () => queue.request(hash(1), { urgent: true });
  await assert.rejects(read(), /令牌暂不可用/);
  await assert.rejects(read(), /收据尚不可用/);
  assert.deepEqual(queue.stats(), { cached: 0, reads: 1, queued: 0 });
  await read();
  assert.deepEqual(queue.stats(), { cached: 1, reads: 2, queued: 0 });
});
