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
  assert.ok(fir.point('tip').y > 0);
  assert.ok(fir.slotAt(fir.point(0), 1) === 0);
  fir.dispose();
  assert.equal(root.children.length, 0);
});
