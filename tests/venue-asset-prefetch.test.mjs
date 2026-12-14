import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createVenueAssetPrefetch } from '../src/place/venue-asset-prefetch.js';

function fixture({ available = () => true, read = async () => {}, manifest = {
  mint: ['shared', 'mint'], vending: ['shared', 'vending'], dock: ['dock-model', 'dock-texture'],
} } = {}) {
  const callbacks = new Map();
  const requests = [];
  let serial = 0;
  const scheduler = createVenueAssetPrefetch({
    defaults: ['mint', 'vending'], available,
    loadManifest: async () => manifest,
    readAsset: (file, signal) => { requests.push({ file, signal }); return read(file, signal); },
    requestIdle: callback => { callbacks.set(++serial, callback); return serial; },
    cancelIdle: id => callbacks.delete(id),
  });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  return { scheduler, requests, callbacks, tick, async idle(budget = 10) {
    const [id, callback] = callbacks.entries().next().value;
    callbacks.delete(id);
    callback({ timeRemaining: () => budget });
    await tick();
  } };
}

test('等待首帧和足够的空闲预算，按常用场所顺序下载并复用共享分块', async () => {
  const { scheduler, requests, callbacks, idle } = fixture();
  scheduler.enableDefaults();
  assert.equal(callbacks.size, 0);
  scheduler.start();
  await idle(1);
  assert.equal(requests.length, 0);
  await idle();
  await idle();
  assert.deepEqual(requests.map(({ file }) => file), ['shared', 'mint', 'vending']);
  assert.equal(callbacks.size, 0);
});

test('单个场所同时下载至多两个文件', async () => {
  const complete = [];
  const { scheduler, requests, idle, tick } = fixture({ manifest: { dock: ['chunk', 'model', 'texture'] },
    read: () => new Promise(resolve => complete.push(resolve)) });
  scheduler.start();
  scheduler.hint('dock');
  await idle();
  assert.deepEqual(requests.map(({ file }) => file), ['chunk', 'model']);
  complete.splice(0).forEach(resolve => resolve());
  await tick();
  assert.equal(requests.at(-1).file, 'texture');
  complete.shift()();
  await tick();
});

test('悬停抢占常用队列，离开或隐藏中止当前请求，恢复后保留已下载的文件', async () => {
  const { scheduler, requests, callbacks, idle, tick } = fixture({ read: (file, signal) => {
    if (file === 'mint' || file === 'dock-texture') return new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  } });
  scheduler.start();
  scheduler.enableDefaults();
  await idle();
  scheduler.hint('dock');
  assert.ok(requests[1].signal.aborted, '中断造币厂的下载');
  await tick();
  await idle();
  assert.deepEqual(requests.map(({ file }) => file), ['shared', 'mint', 'dock-model', 'dock-texture']);
  scheduler.stop();
  assert.ok(requests[3].signal.aborted, '隐藏时中断纹理请求');
  await tick();
  assert.equal(callbacks.size, 0);
  scheduler.start();
  scheduler.hint('dock');
  await idle();
  assert.equal(requests.at(-1).file, 'dock-texture');
  assert.equal(requests.filter(({ file }) => file === 'dock-model').length, 1);
  scheduler.stop();
});

test('已不允许预取时取消排队，下载失败后新一轮悬停可以重试', async () => {
  let allowed = true, failures = 1;
  const { scheduler, requests, callbacks, idle } = fixture({ available: () => allowed, read: (file) => {
    if (file === 'dock-texture' && failures-- > 0) throw new Error('模拟下载失败');
  } });
  scheduler.start();
  scheduler.hint('dock');
  allowed = false;
  await idle();
  assert.equal(requests.length, 0);
  allowed = true;
  scheduler.start();
  await idle();
  assert.equal(callbacks.size, 0);
  scheduler.hint(null);
  scheduler.hint('dock');
  await idle();
  assert.deepEqual(requests.map(({ file }) => file), ['dock-model', 'dock-texture', 'dock-texture']);
});
