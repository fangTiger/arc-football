import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addTrees } from '../src/world/cbd.js';

test('城市树批次可提供冬季替换的真实位置，并能逐株恢复原矩阵', () => {
  const scene = new THREE.Scene();
  const trees = [[2, .4, 8, 3.6], [7, .4, 6, 3.2], [18, .4, 10, 4]];
  assert.equal(addTrees(scene, trees, { park: true }), 3);
  const grove = scene.children[0].userData.seasonGrove;
  assert.ok(grove?.park, '提供来自原始公园种植点的布置数据');
  assert.deepEqual(grove.trees, trees);
  const mesh = scene.children[0], before = new THREE.Matrix4(), after = new THREE.Matrix4();
  mesh.getMatrixAt(1, before);
  const restore = grove.replace([1]);
  mesh.getMatrixAt(1, after);
  assert.equal(new THREE.Vector3().setFromMatrixScale(after).length(), 0);
  restore();
  mesh.getMatrixAt(1, after);
  assert.ok(before.equals(after));
});

test('灯饰热度和模型覆盖真实的二十四个场所，关闭后可卸载', async () => {
  const { mountCityDress } = await import('../src/season/xmas/city-dress.js');
  const { BRIDGE, LAYOUT } = await import('../src/world/catalog.js');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const places = Object.fromEntries(LAYOUT.map(place => [place.id, { ...place, frontage: 10, group: new THREE.Group() }]));
  for (const place of Object.values(places)) place.group.position.set(place.pos[0], 0, place.pos[1]);
  const dress = mountCityDress({ scene, camera, world: {
    places, bridgeTops: [new THREE.Vector3(...[BRIDGE.pos[0], 70, BRIDGE.pos[1]])],
    seasonStreets: () => ({ lots: [], lampRanges: [], lamps: [], roads: [] }),
    seasonSite: () => true,
  } });
  assert.equal(dress.snapshot().venues, LAYOUT.length + 1);
  const before = dress.snapshot().heat.finance;
  dress.readings({ finance: 3 });
  assert.ok(dress.snapshot().heat.finance.brightness > before.brightness);
  assert.ok(dress.snapshot().heat.finance.density > before.density);
  dress.readings({ finance: 0 });
  assert.ok(dress.snapshot().heat.finance.density > 0);
  camera.position.set(0, 100, 180);
  dress.update(camera);
  assert.ok(dress.snapshot().lod.mesh > 0);
  camera.position.set(0, 7000, 8000);
  dress.update(camera);
  assert.equal(dress.snapshot().lod.mesh, 0);
  dress.dispose();
  assert.equal(scene.children.length, 0);
});

test('灯饰预热按完整实例计算包围球，近景可以绘制同批中后面的灯', async () => {
  const { mountCityDress } = await import('../src/season/xmas/city-dress.js');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const group = new THREE.Group();
  const world = {
    places: { stadium: { id: 'stadium', district: 'center', group } },
    bridgeTops: [],
    seasonStreets: () => ({ lots: [], lampRanges: [], lamps: [], roads: [] }),
    seasonSite: () => true,
  };
  const dress = mountCityDress({ scene, camera, world });
  const renderer = {
    info: { render: {} },
    getRenderTarget: () => null,
    setRenderTarget() {},
    async compileAsync() {},
    render(root) {
      root.traverse(mesh => {
        if (mesh.isInstancedMesh && !mesh.boundingSphere) mesh.computeBoundingSphere();
      });
    },
  };
  await dress.warm(renderer, camera);
  scene.traverse(mesh => {
    if (mesh.name !== 'xmas-dress-bulbs-mesh') return;
    const transform = new THREE.Matrix4();
    mesh.getMatrixAt(mesh.count - 1, transform);
    assert.ok(mesh.boundingSphere.containsPoint(new THREE.Vector3().setFromMatrixPosition(transform)),
      '预热时排在后面的灯仍位于批次裁切范围内');
  });
  dress.dispose();
});
