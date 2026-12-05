import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
