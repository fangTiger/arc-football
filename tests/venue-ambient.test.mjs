import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Scene } from 'three';
import { createWorker } from '../src/venue/scene-kit.js';
import { ambientIntensity, createAmbient } from '../src/venue/ambient.js';

function ambient(seed = 17, recent = () => []) {
  const scene = new Scene();
  const actors = Array.from({ length: 6 }, () => ({ loop: 'patrol' }));
  const layer = createAmbient({
    scene, seed, recent, baseline: 10, actors,
    paths: { aisle: [[0, 0, 0], [2, 0, 0], [2, 0, 3]] },
    loops: { patrol: [{ path: 'aisle', action: 'walk' }, { at: [2, 0, 3], action: 'write', duration: [1, 2] }] },
  });
  return { layer, scene };
}

const matrices = scene => {
  const values = [];
  scene.traverse(object => {
    if (object.isInstancedMesh) values.push(...object.instanceMatrix.array.slice(0, object.count * 16));
  });
  assert.ok(values.length > 0);
  return values;
};

test('相同种子和时间步重现动作与位置', () => {
  const a = ambient();
  const b = ambient();
  const c = ambient(18);
  for (let tick = 0; tick < 60; tick++) for (const { layer } of [a, b, c]) layer.update(1 / 60, 400_000);
  assert.deepEqual(matrices(a.scene), matrices(b.scene));
  assert.notDeepEqual(matrices(a.scene), matrices(c.scene));
  assert.ok(a.layer.stats().moving >= 2);
});

test('挂起冻结角色位置，恢复继续原有循环', () => {
  const { scene, layer } = ambient();
  layer.update(.05, 400_000);
  const before = matrices(scene);
  layer.suspend();
  for (let tick = 0; tick < 120; tick++) layer.update(.05, 400_000);
  assert.deepEqual(matrices(scene), before);
  assert.equal(layer.stats().moving, 0);
  layer.resume();
  layer.update(.05, 400_000);
  assert.notDeepEqual(matrices(scene), before);
});

test('热度使用最近五分钟事件并夹在 0.6 到 1.4', () => {
  const count = n => Array.from({ length: n }, () => ({ at: 399_999 }));
  assert.equal(ambientIntensity([{ at: 99_999 }, { at: 400_001 }], 1, 400_000), .6);
  assert.equal(ambientIntensity(count(10), 10, 400_000), 1);
  assert.equal(ambientIntensity(count(30), 10, 400_000), 1.4);
});

test('背景路人注册遮挡实例且不改动交易数据', () => {
  const rows = Object.freeze([{ at: 399_999, ref: 'sale' }].map(Object.freeze));
  const { layer } = ambient(17, () => rows);
  layer.update(.05, 400_000);
  assert.deepEqual(rows, [{ at: 399_999, ref: 'sale' }]);
  assert.deepEqual(Object.keys(layer.stats()).sort(), ['actors', 'moving']);
  assert.ok(layer.pickBlockers.size > 0);
  for (const [mesh, count] of layer.pickBlockers) {
    assert.equal(mesh.isInstancedMesh, true);
    assert.equal(count, mesh.count);
  }
});

test('低模工人每人不超过 1500 三角面', () => {
  const { root } = createWorker({ clothing: '#857267', helmet: '#918370', lowPoly: true });
  assert.ok(root instanceof Group);
  let triangles = 0;
  root.traverse(({ geometry }) => {
    if (geometry) triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  });
  assert.ok(triangles > 0 && triangles <= 1500, String(triangles));
});

test('退出队列的背景顾客从可见人数中移除，恢复后重新计入', () => {
  let inLine = true;
  const layer = createAmbient({
    actors: [{ loop: [{ at: [0, 0, 0], action: 'wait' }], visible: () => inLine }],
    minimum: 1,
  });
  layer.update(.05, 1000);
  assert.equal(layer.stats().actors, 1);
  inLine = false;
  layer.update(.05, 1050);
  assert.equal(layer.stats().actors, 0);
  inLine = true;
  layer.update(.05, 1100);
  assert.equal(layer.stats().actors, 1);
  layer.dispose();
});
