import test from 'node:test';
import assert from 'node:assert/strict';

const load = () => import('../src/season/xmas/house/hearth/mantel-state.js');
const eve = new Date(2026, 11, 24, 22, 59);
const morning = new Date(2026, 11, 25, 7);

test('六个挂钩不重复占用，名字按字裁剪，平安夜二十三时以后不能增删改', async () => {
  const { cleanMantel, hangStocking, takeStocking } = await load();
  const s = cleanMantel({});
  const sock = { name: '  小雨和大雪123456🌲尾', fabric: 'cable' };
  for (let hook = 0; hook < 6; hook++) assert.ok(hangStocking(s, { ...sock, hook }, eve));
  assert.equal([...s.stockings[0].name].length, 12);
  assert.ok(s.stockings[0].name.endsWith('🌲'));
  assert.ok(!hangStocking(s, { ...sock, hook: 6 }, eve));
  assert.ok(!hangStocking(s, { ...sock, hook: 1 }, eve));
  assert.ok(hangStocking(s, { ...sock, name: 'Alex', hook: 1 }, eve, 1));
  assert.equal(s.stockings.length, 6);
  const locked = new Date(2026, 11, 24, 23);
  assert.ok(!takeStocking(s, 1, locked));
  assert.ok(!hangStocking(s, { ...sock, hook: 1 }, locked, 1));
  assert.ok(takeStocking(s, 1, eve));
  assert.ok(!hangStocking(s, { ...sock, hook: 1 }, locked));
  assert.ok(hangStocking(s, { ...sock, hook: 1 }, eve, 2));
  assert.equal(s.stockings.length, 5);
});

test('清晨缺少长袜或点心各自有替代，拆袜内容固定且重访不重复认领', async () => {
  const { cleanMantel, stockingsFor, plateFor, unpackStocking, contents } = await load();
  const s = cleanMantel({});
  assert.equal(stockingsFor(s, false).length, 0);
  assert.equal(stockingsFor(s, true)[0].fabric, 'plain');
  assert.equal(plateFor(s, morning, true), 'note');
  assert.ok(!unpackStocking(s, 0, eve));
  assert.ok(!unpackStocking(s, 2, morning));
  assert.ok(unpackStocking(s, 0, morning));
  assert.ok(!unpackStocking(cleanMantel(s), 0, morning));
  assert.deepEqual(contents, ['cane', 'top', 'walnut', 'coins', 'orange']);
  const withSock = cleanMantel({ stockings: [{ name: 'Cora', hook: 3, fabric: 'felt' }] });
  assert.equal(stockingsFor(withSock, true)[0].name, 'Cora');
  assert.equal(plateFor(withSock, morning, true), 'note');
});

test('十八点开盘，美式选三块，英式无需选，次日留痕，二十六日收走，封炉只能一次', async () => {
  const { cleanMantel, serve, plateFor, bank } = await load();
  const s = cleanMantel({});
  const early = new Date(2026, 11, 24, 17, 59);
  assert.ok(!bank(s, early));
  assert.ok(!serve(s, 'uk', [], early));
  assert.equal(plateFor(s, eve, false), 'empty');
  assert.ok(!serve(s, 'us', [2, 1], eve));
  assert.ok(serve(s, 'us', [2, 1, 2], eve));
  assert.equal(plateFor(s, eve, false), 'us');
  assert.equal(plateFor(s, morning, true), 'us-traces');
  assert.ok(serve(s, 'uk', [], eve));
  assert.ok(bank(s, eve));
  assert.ok(!bank(s, eve));
  assert.ok(!serve(s, 'us', [1, 2, 1], morning));
  assert.equal(plateFor(cleanMantel(s), morning, true), 'uk-traces');
  assert.equal(plateFor(s, new Date(2026, 11, 26), true), '');
});

test('损坏存档移除重复挂钩、越界点心和无效拆袜记录，保留回信已读', async () => {
  const { cleanMantel } = await load();
  const sock = { name: 'Rory', fabric: 'fair', hook: 4 };
  const s = cleanMantel({ stockings: [null, sock, sock, { ...sock, hook: -1 }],
    treats: { set: 'us', cookies: [0, 2, 5] }, morning: { read: true, stockings: [4, 5, 4, -1] } });
  assert.equal(s.stockings.length, 1);
  assert.equal(s.treats, null);
  assert.ok(s.morning.read);
  assert.deepEqual(s.morning.stockings, [4]);
});

test('陀螺在茶几台面绕轴转动后停稳，能再次启动', async () => {
  const { createSpinningTop } = await import('../src/season/xmas/house/hearth/stockings.js');
  const { Group } = await import('three');
  const root = new Group();
  const top = createSpinningTop(root);
  assert.ok(!root.visible);
  top.start();
  assert.ok(root.visible && root.position.y > .48 && root.position.y < .51);
  top.update(.08);
  const angle = root.rotation.y;
  assert.ok(angle > 0);
  top.update(6);
  const stopped = root.rotation.y;
  top.update(.5);
  assert.equal(root.rotation.y, stopped);
  top.start();
  top.update(.15);
  assert.ok(root.rotation.y !== stopped);
});
