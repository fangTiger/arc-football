import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeasonStorage } from '../src/season/storage.js';
import { parse, serialize } from '../src/place/router.js';

const day = d => new Date(2026, 11, d, 12);
const load = () => import('../src/season/xmas/house/save.js');

test('小屋和旧频道深链在窄屏也指向小屋，离开清除频道，关闭时提示', () => {
  for (const query of ['?place=xmas-house', '?yule', '?place=map&yule']) {
    assert.equal(parse(query, { narrow: true }).place, 'xmas-house');
    assert.equal(parse(query, { houseEnabled: () => false }).notice, 'house-closed');
    assert.equal(parse(query, { houseEnabled: () => false }).place, 'map');
  }
  assert.equal(serialize({ place: 'map' }, '?place=xmas-house&yule&lang=en'), '?lang=en');
});

test('季节存档保留其他字段，裁剪路径并跨标签页还原，损坏版本回退', async () => {
  const { readHouse, saveHouse } = await load();
  const data = new Map();
  const storage = () => ({ getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) });
  const store = createSeasonStorage({ storage });
  store.update(day(10), { doors: 5 });
  const state = readHouse(store, day(10));
  state.lights = { style: 'bubble', path: Array.from({ length: 160 }, (_, i) => i) };
  saveHouse(store, day(10), state);
  const back = readHouse(createSeasonStorage({ storage }), new Date(2027, 0, 3));
  assert.equal(back.lights.path.length, 120);
  assert.equal(back.lights.path[58], 58);
  assert.equal(back.lights.style, 'bubble');
  assert.equal(store.get(day(10)).doors, 5);
  store.update(day(10), { house: { v: 99, litAt: 2 } });
  assert.equal(readHouse(store, day(10)).litAt, 0);
});

test('十日补开、二十五日全开，酸黄瓜不挂，低枝只拨一次且支持换位', async () => {
  const { cleanHouse } = await load();
  const { openDoor, hang, doors, locked } = await import('../src/season/xmas/house/state.js');
  const s = cleanHouse();
  assert.equal(doors(day(10)), 10);
  assert.equal(doors(day(25)), 24);
  assert.ok(!openDoor(s, 11, day(10)));
  assert.ok(openDoor(s, 1, day(10)));
  assert.ok(openDoor(s, 23, day(25)));
  assert.ok(!hang(s, 23, 0, day(25)));
  assert.ok(hang(s, 1, 0, day(10)).paw);
  assert.ok(!hang(s, 1, 2, day(10)).paw);
  assert.equal(s.ornaments.length, 1);
  assert.equal(s.ornaments[0].slot, 2);
  assert.ok(!locked(day(24)) && locked(new Date(2026, 11, 24, 23)));
});

test('点灯依赖两串与顶饰，断点仍待修，第二次通电直接亮', async () => {
  const { cleanHouse } = await load();
  const { plug, fix, checklist } = await import('../src/season/xmas/house/state.js');
  let s = cleanHouse();
  assert.ok(!plug(s, day(10)));
  s.lights.path = Array(120).fill(112);
  s.topper = { style: 'tin', tilt: .1 };
  assert.ok(plug(s, day(10)));
  s = cleanHouse(JSON.parse(JSON.stringify(s)));
  assert.ok(s.plugged && !s.bulbFixed && !s.litAt);
  assert.ok(fix(s, day(10)));
  assert.equal(s.litAt, +day(10));
  assert.ok(!fix(s, day(11)));
  s.plugged = false;
  assert.ok(plug(s, day(11)) && s.bulbFixed && s.on);
  assert.equal(s.litAt, +day(10));
  assert.ok(checklist(s, day(11)).find(item => item.id === 'power').done);
});

test('当天补挂也划掉今日清单，次日仍提示新一格，越界编号不能挂', async () => {
  const { cleanHouse } = await load();
  const { checklist, hang, openDoor } = await import('../src/season/xmas/house/state.js');
  const s = cleanHouse();
  openDoor(s, 1, day(10));
  assert.ok(!hang(s, 33, 2, day(10)));
  hang(s, 1, 2, day(10));
  const done = date => checklist(s, date).find(row => row.id === 'box').done;
  assert.ok(done(day(10)));
  assert.ok(!done(day(11)));
});

test('损坏存档不能越过点灯条件，存储被拒绝时本页仍可复用进度', async () => {
  const { cleanHouse, saveHouse, readHouse } = await load();
  const s = cleanHouse({ v: 1, plugged: true, litAt: 1, on: true, bulbFixed: true });
  assert.ok(!s.plugged && !s.on);
  const store = createSeasonStorage({ storage() { throw new Error('不可用'); } });
  s.lights.path = [5, 14, 21];
  saveHouse(store, day(10), s);
  assert.deepEqual(readHouse(store, day(11)).lights.path, [5, 14, 21]);
  assert.equal(readHouse(store, new Date(2027, 11, 1)).lights.path.length, 0);
});
