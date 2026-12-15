import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera } from 'three';
import { cleanHouse } from '../src/season/xmas/house/save.js';

test('固定来历卡有 24 种中英名称与故事，没有缺页', async () => {
  const { heirlooms } = await import('../src/season/xmas/house/data/heirlooms.js');
  assert.equal(heirlooms.length, 24);
  for (const lang of ['zh', 'en']) {
    assert.equal(new Set(heirlooms.map(item => item[lang][0])).size, 24);
    assert.ok(heirlooms.every(item => item[lang][1].length > 14));
  }
});

test('两串灯的采样、枝位投影、顶饰和几何资源回收', async () => {
  const { createFir, sampleHeight } = await import('../src/season/xmas/house/tree/fir.js');
  assert.ok(sampleHeight(0, 0) < sampleHeight(59, 0));
  assert.equal(sampleHeight(0, 0), sampleHeight(60, 0));
  assert.ok(sampleHeight(20, -.1) !== sampleHeight(20, .1));
  const root = new Group(), camera = new PerspectiveCamera(48, 1, .01, 30);
  camera.position.set(0, 1, 4);
  camera.updateMatrixWorld();
  const s = cleanHouse();
  s.lights.path = Array.from({length: 120}, (_, i) => sampleHeight(i, 0));
  s.topper = {style:'straw', tilt: .12};
  const fir = createFir(root, camera, s);
  fir.update(1000, { winding: false, powered: 60 });
  const needles = root.getObjectByName('fir-needles');
  const bulbs = root.getObjectByName('fir-bulbs');
  const cold = root.getObjectByName('fir-unlit-bulbs');
  assert.ok(needles?.isInstancedMesh && needles.count >= 900 && needles.count <= 1400,
    '九层主枝用 900–1400 张交叉针叶卡片');
  assert.ok(needles.castShadow && needles.material.alphaToCoverage, '针叶保留柔边并投下树影');
  assert.ok(bulbs?.geometry.type === 'LatheGeometry' && bulbs.count > 0 && cold.count > 0 && bulbs.count + cold.count === 120,
    '将原有 120 颗灯泡换成车削玻璃造型');
  assert.ok(fir.point('tip').y > 0);
  assert.ok(fir.slotAt(fir.point(0), 1) === 0);
  fir.dispose();
  assert.equal(root.children.length, 0);
});

test('树上玻璃饰品有车削体积、独立金属挂钩和雾面反射材质', async () => {
  const ornaments = await import('../src/season/xmas/house/tree/ornaments.js');
  assert.ok(typeof ornaments.createHeirloom === 'function', '树上的饰品应提供立体造型');
  const root = new Group();
  const ornament = ornaments.createHeirloom(root, 8);
  assert.ok(ornament.children.some(piece => piece.geometry?.type === 'LatheGeometry' && piece.material.isMeshPhysicalMaterial));
  assert.ok(ornament.children.some(piece => piece.geometry?.type === 'TorusGeometry'));
  for (const {geometry, material} of ornament.children) {
    geometry.dispose(); material.dispose();
  }
});

test('年份球保留相对座标并可独立释放反射订阅', async () => {
  const { createYearGlass } = await import('../src/season/xmas/house/tree/ornaments.js');
  const { clearDecals } = await import('../src/season/xmas/house/craft/art.js');
  const root = new Group();
  let releases = 0;
  const ball = createYearGlass(root, {
    texture: () => null,
    onEnvironment: () => () => { releases++; },
  }, () => {});
  assert.ok(ball.children[0].geometry.type === 'LatheGeometry');
  assert.ok(typeof ball.userData.updatePaint === 'function');
  clearDecals([ball]);
  assert.equal(releases, 1);
  assert.equal(root.children.length, 0);
});
