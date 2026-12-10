import assert from 'node:assert/strict';
import test from 'node:test';

const load = () => import('../src/minigames/shared/best-score.js');

function mockStorage(t, descriptor) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
}

test('最高分按游戏隔离，更新后只写入数字字符串', async t => {
  const data = new Map();
  mockStorage(t, { value: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) } });
  const { createBestScore } = await load();
  const score = createBestScore('bridge');
  assert.equal(score.get(), 0);
  assert.deepEqual(score.submit(12.5), { best: 12.5, isNew: true, gap: 0 });
  assert.equal(data.get('arc-minigame-best:bridge'), '12.5');
  assert.equal(createBestScore('bridge').get(), 12.5);
  assert.equal(createBestScore('orbit').get(), 0);
  assert.deepEqual(score.submit(12.5), { best: 12.5, isNew: false, gap: 0 });
  assert.deepEqual(score.submit(10), { best: 12.5, isNew: false, gap: 2.5 });
});

test('读取、写入或访问存储失败时继续保留内存最高分', async t => {
  let readsBlocked = false;
  const fail = () => { throw new Error('存储不可用'); };
  mockStorage(t, { get() {
    if (readsBlocked) return fail();
    return { getItem: () => '7', setItem: fail };
  } });
  const { createBestScore } = await load();
  const score = createBestScore('memory');
  assert.equal(score.get(), 7);
  assert.deepEqual(score.submit(8), { best: 8, isNew: true, gap: 0 });
  readsBlocked = true;
  assert.equal(createBestScore('memory').get(), 8);
  assert.deepEqual(score.submit(2), { best: 8, isNew: false, gap: 6 });
});

test('忽略非法存储值和提交值', async t => {
  let raw, writes = 0;
  mockStorage(t, { value: { getItem: () => raw, setItem() { writes++; } } });
  const { createBestScore } = await load();
  const score = createBestScore('invalid');
  for (raw of [null, '', ' ', 'NaN', 'Infinity', '-1', '{}', '0x12', '1e999']) assert.equal(score.get(), 0);
  raw = '9';
  for (const invalid of [NaN, Infinity, -1, '20', null]) {
    assert.deepEqual(score.submit(invalid), { best: 9, isNew: false, gap: 0 });
  }
  assert.equal(writes, 0, '非法成绩不应写入');
});
