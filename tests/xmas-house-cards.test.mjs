import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { installDom } from './helpers/dom.mjs';
import { LAYOUT, BRIDGE } from '../src/world/catalog.js';
import { createSeasonStorage } from '../src/season/storage.js';

const first = new Date(2026, 11, 21), second = new Date(2027, 0, 5);
const load = () => import('../src/season/xmas/house/cards-state.js');

test('只收进过的场所，每季保留首次日期和同季的其他记录', async () => {
  const { recordVisit, cleanPlaces } = await load();
  const store = createSeasonStorage({ storage: () => null });
  store.update(first, { house: { v:1, boxOpened:3 }, doors:[1] });
  for (const id of ['map','xmas-house','unknown','__proto__']) assert.ok(!recordVisit(store, id, first));
  assert.ok(!recordVisit(store, 'post', new Date(2027, 0, 7)));
  for (const id of ['mint','stadium','clock']) assert.ok(recordVisit(store, id, first));
  assert.ok(!recordVisit(store, 'mint', second));
  const { house, doors } = store.get(second);
  assert.deepEqual(house.places, { mint:'12-21', stadium:'12-21', clock:'12-21' });
  assert.equal(house.boxOpened, 3);
  assert.equal(doors.length, 1);
  assert.deepEqual(cleanPlaces({ ...house.places, post:'01-07', gold:'12-32', map:'12-01', dock:['12-11'] }), house.places);
  assert.deepEqual(cleanPlaces(store.get(new Date(2027,11,1)).house?.places), {});
});

test('场所目录与二十四张独立双语问候一一对应，含大桥、市集与钟楼', async () => {
  const { recordVisit } = await load();
  const { greetings } = await import('../src/season/xmas/house/cards-data.js');
  const store = createSeasonStorage({ storage: () => null });
  for (const { id } of [...LAYOUT,BRIDGE]) assert.ok(recordVisit(store, id, second), id);
  const ids = Object.keys(store.get(second).house.places);
  assert.equal(ids.length, 24);
  assert.deepEqual(ids.sort(), Object.keys(greetings).sort());
  for (const id of ids) {
    assert.match(greetings[id][0], /[a-z]/);
    assert.match(greetings[id][1], /[\u4e00-\u9fff]/);
  }
  for (const index of [0,1]) assert.equal(new Set(ids.map(id => greetings[id][index])).size, 24);
});

test('清晨才出现雪迹，撤树后取花环并渐暗，恢复页面保持熄灯', async () => {
  installDom();
  const create = document.createElement;
  document.createElement = name => {
    const el = create(name);
    if (name === 'canvas') el.getContext = () => ({ clearRect() {}, fillRect() {}, fillText() {}, strokeRect() {},
      createRadialGradient() { return { addColorStop() {} }; } });
    return el;
  };
  const { mountExterior } = await import('../src/season/xmas/house/exterior.js');
  const scene = new Scene(), camera = new PerspectiveCamera(), places = {};
  const saved = { lights:{ style:'warm' }, topper:{ style:'tin' }, litAt:1, bulbFixed:true, on:true };
  let date = first, label;
  const build = () => mountExterior({ scene, camera, places, world:{ seasonSite:() => true },
    tree:{ target:new Vector3(632,49,-386) }, read:() => saved, date:() => date,
    hud:{ attachSeasonLabel({id,el}) { if (id === 'xmas-house') label = el; return () => {}; } } });
  const house = build();
  house.update(10);
  assert.equal(label.dataset.tracks, 'off');
  date = new Date(2026,11,25);
  house.update(1000);
  assert.equal(label.dataset.tracks, 'on');
  assert.equal(label.dataset.wreath, 'on');
  assert.equal(label.dataset.windows, 'lit');
  date = new Date(2027,0,5,18);
  saved.takenDownAt = +date;
  house.update(2000);
  assert.equal(label.dataset.wreath, 'off');
  assert.equal(label.dataset.windows, 'fading');
  assert.ok(!scene.getObjectByName('house-window-lights').visible);
  house.update(6000);
  assert.equal(label.dataset.windows, 'dark');
  house.dispose();
  const next = build();
  next.update(0);
  assert.equal(label.dataset.windows, 'dark');
  next.dispose();
  assert.equal(scene.children.length,0);
});
