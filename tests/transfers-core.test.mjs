// 后端测试只使用假密钥与注入的网络请求。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createQuota, handleTransfers } from '../server/transfers-core.js';
const addr = '0x' + '1'.repeat(40), hash = '0x' + 'a'.repeat(64);
const transfer = (category = 'erc20', value = '0x16e360', decimal = '0x6', suffix = 'log:7') => ({
  hash, blockNum: '0x64', from: addr, to: '0x' + '2'.repeat(40), category,
  uniqueId: `${hash}:${suffix}`, rawContract: { value, decimal }, metadata: { secret: '不返回' },
});
function setup(env = {}) {
  const calls = [], quota = createQuota(); let time = Date.UTC(2026, 10, 17);
  const options = { query: { addr, dir: 'out' }, ip: '127.0.0.1', env: { ALCHEMY_API_KEY: 'test-key', ...env },
    quota, now: () => time, fetch: async (url, options) => { calls.push({ url, ...options }); return { ok: true, json: async () => ({ result: { transfers: [transfer()], pageKey: 'next' } }) }; } };
  return { calls, options, quota, run: extra => handleTransfers({ ...options, ...extra }), day: () => { time += 86400000; } };
}
test('严格上游参数、精简字段、游标与缓存', async () => {
  const t = setup(), r = await t.run();
  assert.equal(r.status, 200); assert.equal(t.calls[0].url, 'https://arc-mainnet.g.alchemy.com/v2/test-key');
  const request = JSON.parse(t.calls[0].body);
  assert.equal(request.method, 'alchemy_getAssetTransfers');
  assert.deepEqual(request.params, [{ fromBlock: '0x0', toBlock: 'latest', fromAddress: addr,
    category: ['erc20', 'external', 'internal'], contractAddresses: ['0x36' + '0'.repeat(38)], excludeZeroValue: true, maxCount: '0x3e8', order: 'desc' }]);
  assert.ok(t.calls[0].signal instanceof AbortSignal);
  assert.deepEqual(r.body.items, [{ id: `${hash}:7`, hash, block: 100, from: addr, to: '0x' + '2'.repeat(40), amountRaw: '1500000', kind: 'erc20' }]);
  assert.equal(r.body.cursor, 'next'); assert.equal(r.headers['Cache-Control'], 'public, s-maxage=15');
  assert.equal(r.headers['x-index-quota'], '99');
  const next = await t.run({ query: { addr, dir: 'in', cursor: 'opaque+/=', net: 'mainnet' } });
  const p = JSON.parse(t.calls[1].body).params[0]; assert.equal(p.toAddress, addr); assert.equal(p.pageKey, 'opaque+/='); assert.equal(p.fromAddress, undefined);
  assert.equal(next.headers['Cache-Control'], 'public, s-maxage=300');
  assert.equal(p.maxCount, '0x3e8');
});
test('limit 合法值与缺省值映射到十六进制页大小', async () => {
  const t = setup();
  for (const query of [{ addr, dir: 'out' }, { addr, dir: 'out', limit: '500' }, { addr, dir: 'out', limit: '1000' }]) {
    const r = await t.run({ query });
    assert.equal(r.status, 200);
    assert.equal(r.headers['Cache-Control'], 'public, s-maxage=15');
  }
  assert.deepEqual(t.calls.map(call => JSON.parse(call.body).params[0].maxCount), ['0x3e8', '0x1f4', '0x3e8']);
});
test('limit 必须严格匹配允许的字符串，无效请求不消耗额度', async () => {
  const t = setup();
  for (const limit of ['', '499', '1001', '0500', '500 ', '1e3', '0x1f4', 500, null, ['500'], ['500', '1000']]) {
    const r = await t.run({ query: { addr, dir: 'out', limit } });
    assert.equal(r.status, 400, `limit=${JSON.stringify(limit)}`);
    assert.deepEqual(r.body, { error: 'limit' });
    assert.equal(r.headers['Cache-Control'], 'no-store');
  }
  assert.equal(t.calls.length, 0);
  assert.equal(t.quota.total, 0);
});
test('原生与内部转账按原始整数截断为六位，保留稳定序号', async () => {
  const t = setup(), r = await t.run({ fetch: async () => ({ ok: true, json: async () => ({ result: { transfers: [
    transfer('external', '0x' + (1500000999999999999n).toString(16), '0x12', 'external:0'),
    transfer('internal', '0x' + (2000000000000000000n).toString(16), '0x12', 'internal:0_1'),
  ] } }) }) });
  assert.deepEqual(r.body.items.map(e => [e.amountRaw, e.kind, e.id]), [['1500000', 'native', `${hash}:native:external:0`], ['2000000', 'native', `${hash}:native:internal:0_1`]]);
});
test('校验所有参数与 GET 方法，不调用上游', async () => {
  const t = setup();
  for (const query of [{ addr: 'bad', dir: 'out' }, { addr: '0x' + '0'.repeat(40), dir: 'out' }, { addr, dir: 'x' }, { addr, dir: 'out', net: 'testnet' }, { addr, dir: 'out', cursor: 'x'.repeat(513) }, { addr: [addr], dir: 'out' }]) {
    assert.equal((await t.run({ query })).status, 400);
  }
  assert.equal((await t.run({ method: 'POST' })).status, 405); assert.equal(t.calls.length, 0);
});
test('全站与 IP 额度、跨 UTC 日重置，计数只保存 IP 哈希', async () => {
  const t = setup({ INDEX_DAILY_CALLS: '3', INDEX_IP_DAILY_CALLS: '1' });
  assert.equal((await t.run()).body.quota.ipUsed, 1);
  assert.deepEqual((await t.run()).body, { error: 'quota', scope: 'ip' });
  await t.run({ ip: 'other' }); await t.run({ ip: 'third' });
  assert.deepEqual((await t.run({ ip: 'fourth' })).body, { error: 'quota', scope: 'global' });
  assert.equal(t.calls.length, 3); t.day(); assert.equal((await t.run()).body.quota.used, 1);
  assert.ok([...t.quota.perIp.keys()].every(k => /^[a-f0-9]{16}$/.test(k)));
});
test('IP 表最多 5000 项，按最早淘汰', async () => {
  const t = setup({ INDEX_DAILY_CALLS: '10000' });
  for (let i = 0; i < 5001; i++) await t.run({ ip: `ip-${i}` });
  assert.equal(t.quota.perIp.size, 5000);
});
test('未配置、上游 HTTP/JSON-RPC/解析/网络错误均不泄密且不缓存', async () => {
  const t = setup(); assert.deepEqual((await t.run({ env: {} })).body, { error: 'disabled' });
  for (const fetch of [async () => ({ ok: false, status: 429 }), async () => ({ ok: true, json: async () => ({ error: { message: 'test-key' } }) }),
    async () => { throw new Error('https://arc-mainnet.g.alchemy.com/v2/test-key'); }, async () => ({ ok: true, json: async () => { throw new Error('test-key'); } })]) {
    const r = await t.run({ fetch }); assert.equal(r.status, 503); assert.deepEqual(r.body, { error: 'upstream' });
    assert.equal(r.headers['Cache-Control'], 'no-store'); assert.ok(!JSON.stringify(r).includes('test-key'));
  }
});
test('服务端源码没有硬编码类密钥长串', async () => {
  async function inspect(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`; if (entry.isDirectory()) { await inspect(path); continue; }
      const source = await readFile(path, 'utf8');
      assert.ok(!/[A-Za-z0-9_]{32,}/.test(source), `发现疑似硬编码密钥：${path}`);
    }
  }
  await inspect('server'); await inspect('api');
});

test('上游十五秒超时中止请求并返回脱敏错误', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = setup(); let signal;
  const pending = s.run({ fetch: async (url, options) => { signal = options.signal; return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('test-key')), { once: true });
  }); } });
  t.mock.timers.tick(14999); assert.equal(signal.aborted, false);
  t.mock.timers.tick(1); const r = await pending; assert.equal(signal.aborted, true);
  assert.deepEqual(r.body, { error: 'upstream' }); assert.ok(!JSON.stringify(r).includes('test-key'));
});
test('异常上游回显凭据时拒绝返回游标', async () => {
  const s = setup(), r = await s.run({ fetch: async () => ({ ok: true, json: async () => ({ result: { transfers: [], pageKey: 'test-key' } }) }) });
  assert.deepEqual(r.body, { error: 'upstream' }); assert.ok(!JSON.stringify(r).includes('test-key'));
});

test('合约调用模式使用窗口内的外部交易，保留零金额并只返回交易标识', async () => {
  const t = setup();
  const to = '0x' + '2'.repeat(40);
  const query = { addr: to, dir: 'call', fromBlock: '99', toBlock: '101' };
  const r = await t.run({ query, fetch: async (url, options) => {
    t.calls.push(JSON.parse(options.body).params[0]);
    return { ok: true, json: async () => ({ result: { transfers: [transfer('external', '0x0')] } }) };
  } });
  assert.equal(r.status, 200);
  assert.deepEqual(t.calls, [{ fromBlock: '0x63', toBlock: '0x65', toAddress: to,
    category: ['external'], excludeZeroValue: false, maxCount: '0x64', order: 'desc' }]);
  assert.deepEqual(r.body.items, [{ hash, block: 100, from: addr, to }]);
  assert.equal(r.body.cursor, null);
  for (const invalid of [{ fromBlock: '' }, { fromBlock: '102' }, { toBlock: '1e3' }, { cursor: 'x' }, { limit: '500' }]) {
    assert.equal((await t.run({ query: { ...query, ...invalid } })).status, 400);
  }
  assert.equal(t.quota.total, 1);
});
