import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createCat } from '../src/season/xmas/house/cat.js';

const date = (day, hour = 0) => new Date(2026, 11, day, hour);
const load = () => import('../src/season/xmas/house/sofa/cracker-state.js');

test('十二只拉炮季内随时可拉，纸条和大头由序号固定，旧键仍可读', async () => {
  const { crackerDays, pullCracker } = await load();
  const s = { crackers: {} };
  const all = crackerDays(date(15));
  assert.equal(all.length, 12);
  assert.deepEqual(all, crackerDays(date(37)));
  for (const entry of all) {
    assert.equal(entry.mine, entry.index % 2 === Number(entry.index >= 7));
    const opened = pullCracker(s, date(15), entry.key);
    assert.equal(opened?.en, entry.en);
    assert.equal(s.crackers[entry.key], +date(15));
    assert.ok(!pullCracker(s, date(36), entry.key));
  }
  assert.ok(!pullCracker({ crackers: {} }, date(38), '01-05'));
  assert.ok(!pullCracker(s, date(15), '12-32'));
  assert.equal(Object.keys(s.crackers).length, 12);
});

test('笑话、包装、纸冠和自绘小玩意各有十二款，玩具绘图只有有限坐标', async () => {
  const { crackerDays } = await load();
  const { drawToy } = await import('../src/season/xmas/house/sofa/cracker-art.js');
  const all = crackerDays(date(36));
  for (const field of ['en', 'zh', 'paper', 'crown', 'toy']) {
    assert.equal(new Set(all.map(day => day[field])).size, 12);
  }
  const designs = new Set();
  for (const day of all) {
    assert.match(day.zh, /[一-龥]/);
    assert.match(day.en, /[A-Za-z]/);
    const paths = [];
    const ctx = new Proxy({}, { get: (target, key) => (...p) => {
      assert.ok(p.every(Number.isFinite), '绘图坐标必须有限');
      paths.push([key, ...p]);
    } });
    drawToy(ctx, day.index);
    assert.ok(paths.length > 18);
    designs.add(JSON.stringify(paths));
  }
  assert.equal(designs.size, 12);
});

test('纸箱只在清晨出现，猫遇响声跳开躲到沙发下，回到箱中戴冠甩头', () => {
  const root = new Group(), cat = createCat(root);
  const box = root.getObjectByName('tabby-box'), body = root.getObjectByName('sleeping-tabby');
  const head = root.getObjectByName('tabby-head'), crown = root.getObjectByName('tabby-crown');
  assert.ok(box && !box.visible && crown && !crown.visible);
  cat.morning(true);
  assert.ok(box.visible);
  cat.startle();
  cat.update(.15, 150);
  assert.ok(body.position.y > .22);
  cat.update(1, 1150);
  assert.ok(body.position.x < -2.4);
  cat.update(4, 5150);
  assert.ok(Math.abs(body.position.x - box.position.x) < .01);
  cat.crown('#edaf54');
  const initial = head.rotation.y;
  cat.update(.1, 5250);
  assert.ok(crown.visible && Math.abs(head.rotation.y - initial) > .08);
  cat.update(1, 6250);
  assert.ok(Math.abs(head.rotation.y - initial) < .01);
  cat.morning(false);
  assert.ok(!box.visible && !crown.visible);
  root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
});

test('猫还躲在沙发下面时选纸冠，回到纸箱才甩头', () => {
  const root = new Group(), cat = createCat(root);
  const head = root.getObjectByName('tabby-head');
  cat.morning(true);
  cat.startle();
  cat.update(1, 1000);
  cat.crown('#ffd593');
  cat.update(2.9, 3900);
  const initial = head.rotation.y;
  cat.update(.1, 4000);
  cat.update(.1, 4100);
  assert.ok(Math.abs(head.rotation.y - initial) > .08);
  root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
});

test('毡猫采用平滑材质，呼吸与贴地阴影不重绘阴影图', () => {
  const root = new Group(), cat = createCat(root);
  const body = root.getObjectByName('sleeping-tabby'), shape = root.getObjectByName('tabby-torso');
  assert.ok(shape?.material.isMeshPhysicalMaterial && shape.material.sheen > 0 && !shape.castShadow);
  const contact = root.getObjectByName('tabby-contact');
  assert.ok(contact && !contact.castShadow);
  cat.update(1, 710);
  assert.ok(body.scale.y > 1.01 && body.scale.y < 1.02 && body.scale.z > 1.01 && body.scale.z < 1.02);
  root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
});

test('炉边陈列机位看得到纸冠、猫头与玩具架，横竖屏茶几可点', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three');
  const { createStations } = await import('../src/season/xmas/house/stations.js');
  const { frameSpot, toySpot, tubeSpot } = await import('../src/season/xmas/house/sofa/cracker-models.js');
  for (const aspect of [16/9,390/844]) {
    const camera = new PerspectiveCamera(42, aspect), shots = createStations(camera);
    shots.station(6);
    shots.update(1,1000);
    for (const spot of [frameSpot, toySpot, [.44,.32,-.866]]) {
      const point = new Vector3(...spot).project(camera);
      assert.ok(Math.abs(point.x) < .94 && Math.abs(point.y) < .97, '陈列物在炉边机位画面内');
    }
    shots.station(5);
    shots.update(1,2000);
    const point = new Vector3(...tubeSpot).project(camera);
    assert.ok(Math.abs(point.x) < .85 && Math.abs(point.y) < .85, '茶几上的拉炮点击位置在画面内');
  }
});

test('拉炮镜头同时容下纸箱和沙发，起跳的猫避开中间的笑话纸条', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three');
  const { createStations } = await import('../src/season/xmas/house/stations.js');
  const camera = new PerspectiveCamera(42, 1.6), shots = createStations(camera);
  shots.station(7);
  shots.update(1,1000);
  const jump = new Vector3(.29,.52,-.96).project(camera);
  const sofa = new Vector3(-2.7,.25,.2).project(camera);
  assert.ok(jump.x > .34 && jump.x < .94 && Math.abs(jump.y)<.9);
  assert.ok(sofa.x < -.34 && sofa.x > -.94 && Math.abs(sofa.y)<.9);
});
