// 平台适配器使用假请求和假环境，不读取本地环境文件。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serveTransfers } from '../api/transfers.js';
import { transferIndexPlugin } from '../vite.config.js';
import { createQuota } from '../server/transfers-core.js';
const addr = '0x' + '1'.repeat(40);
function response() {
  return { headers: {}, setHeader(name, value) { this.headers[name] = value; }, end(body) { this.body = JSON.parse(body); } };
}
const options = () => ({ env: { ALCHEMY_API_KEY: 'test-key', INDEX_IP_DAILY_CALLS: '1' }, quota: createQuota(),
  fetch: async () => ({ ok: true, json: async () => ({ result: { transfers: [] } }) }) });
test('Node 适配器兼容 URL/query，优先取转发 IP 第一项并保留错误头', async () => {
  const settings = options(), req = { method: 'GET', url: `/api/transfers?addr=${addr}&dir=out`, headers: { 'x-forwarded-for': ' first, proxy' }, socket: { remoteAddress: 'socket' } };
  const a = response(); await serveTransfers(req, a, settings); assert.equal(a.statusCode, 200);
  const b = response(); await serveTransfers({ ...req, query: { addr, dir: 'in' } }, b, settings); assert.equal(b.body.scope, 'ip');
  const c = response(); await serveTransfers({ ...req, method: 'POST' }, c, settings); assert.equal(c.statusCode, 405); assert.equal(c.headers.Allow, 'GET');
  const d = response(); await serveTransfers({ ...req, url: `/api/transfers?addr=${addr}&addr=${addr}&dir=out` }, d, settings); assert.equal(d.statusCode, 400);
  const e = response(); await serveTransfers({ ...req, url: req.url + '&limit=500&limit=1000' }, e, settings);
  assert.equal(e.statusCode, 400); assert.deepEqual(e.body, { error: 'limit' });
});
test('开发和预览都挂载精确路径，其他路径继续下一个中间件', async () => {
  for (const hook of ['configureServer', 'configurePreviewServer']) {
    const plugin = transferIndexPlugin(options); let middleware;
    plugin[hook]({ middlewares: { use(fn) { middleware = fn; } } });
    const res = response(); await middleware({ method: 'GET', url: `/api/transfers?addr=${addr}&dir=in`, headers: {} }, res, () => assert.fail('不应跳过接口'));
    assert.equal(res.statusCode, 200);
    let next = false; await middleware({ url: '/api/transfers-other' }, response(), () => { next = true; }); assert.equal(next, true);
  }
});
