import assert from 'node:assert/strict';
import { same, noHits } from './helpers/same.mjs';
import test from 'node:test';
import * as THREE from 'three';
import { bake, neon } from '../src/world/kit.js';

import * as lod from '../src/world/lod.js';

const box = (size, material = new THREE.MeshLambertMaterial()) =>
  new THREE.Mesh(new THREE.BoxGeometry(size, 0, 0), material);

test('只分类一级子对象，保留指定效果及半径至少 8 米的动态件和实例', () => {
  const group = new THREE.Group();
  group.scale.setScalar(25);
  group.position.set(8000, 0, 8000);
  const pool = box(2), glow = box(2), landmark = box(2);
  pool.userData.groundGlow = true;
  glow.userData.bigGlow = true;
  landmark.userData.lodKeep = true;
  const small = box(15.9), large = new THREE.Group(), sign = box(60), opaque = box(120);
  small.userData.dynamic = true;
  large.userData.dynamic = true;
  large.add(box(8)).scale.x = 2;
  sign.userData = { sign: 1, dynamic: true };
  const instances = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), opaque.material, 2);
  instances.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-8, 0, 0));
  instances.setMatrixAt(1, new THREE.Matrix4().makeTranslation(8, 0, 0));
  const nested = new THREE.Group();
  nested.add(landmark.clone());
  const glass = box(24, new THREE.MeshBasicMaterial({ transparent: true }));
  group.add(pool, glow, landmark, small, large, sign, opaque, instances, nested, glass);
  same(lod.classify(group), {
    near: [small, sign, opaque, nested, glass],
    keep: [pool, glow, landmark, large, instances],
  });
});

test('远景只合并静态不透明件，保留霓虹顶点色及强发光色', () => {
  const group = new THREE.Group();
  const sharedNeon = new THREE.MeshBasicMaterial({ vertexColors: true });
  const lit = new THREE.MeshStandardMaterial({ color: '#8c7654', map: new THREE.Texture({ width: 4, height: 4 }) });
  const basic = new THREE.MeshBasicMaterial({ color: '#fda421' });
  const emissive = new THREE.MeshStandardMaterial({ emissive: '#fff8c0', emissiveIntensity: 2 });
  const neonMaterial = neon('#22ffee', 2);
  const dynamic = box(2);
  dynamic.userData.dynamic = true;
  const withoutNormals = box(2, lit);
  withoutNormals.geometry.deleteAttribute('normal');
  group.add(withoutNormals, box(2, basic), box(2, emissive), box(2, neonMaterial), dynamic,
    box(2, new THREE.MeshBasicMaterial({ transparent: true })),
    box(2, new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending })),
    box(2, new THREE.MeshBasicMaterial({ depthWrite: false })));
  bake(group, sharedNeon);
  const far = lod.buildFar(group, lod.classify(group).near);
  assert.equal(far.children.length, 2);
  const [shaded, glowing] = far.children;
  assert.equal(shaded.geometry.attributes.normal.count, 36);
  assert.equal(shaded.material.type, 'MeshLambertMaterial');
  assert.equal(glowing.material.type, 'MeshBasicMaterial');
  for (const mesh of far.children) {
    assert.equal(mesh.material.transparent, false);
    assert.equal(mesh.material.fog, true);
    assert.equal(mesh.material.vertexColors, true);
    assert.equal(mesh.geometry.hasAttribute('uv'), false);
  }
  assert.equal(shaded.geometry.attributes.position.count, 36);
  assert.equal(glowing.geometry.attributes.position.count, 108);
  function vertexColor(mesh, index) {
    return new THREE.Color().fromBufferAttribute(mesh.geometry.attributes.color, index);
  }
  const colors = [lit.color, basic.color, emissive.emissive.clone().multiplyScalar(2), neonMaterial.color];
  const actual = [vertexColor(shaded, 0), ...[0, 36, 72].map(i => vertexColor(glowing, i))];
  for (const [index, color] of colors.entries()) {
    assert.ok(Math.max(...color.toArray().map((value, channel) => Math.abs(value - actual[index].toArray()[channel]))) < 1e-6);
  }
});

test('近远景按水平距离滞回切换，只改变容器且保留原有引用及位置', () => {
  const group = new THREE.Group(), parent = new THREE.Group();
  group.position.set(300, 0, -400);
  parent.position.x = 500;
  parent.add(group);
  const child = box(2), hidden = box(2), retained = box(2);
  child.userData.dynamic = true;
  hidden.visible = false;
  retained.userData.lodKeep = true;
  group.add(child, hidden, retained);
  bake(group);
  const position = child.getWorldPosition(new THREE.Vector3());
  const { near, far, update } = lod.createVenueLod('clock', group);
  same(near.children[0], child, '近景组应收纳子对象');
  same(retained.parent, group, '保留对象应留在原组');
  assert.ok(child.getWorldPosition(new THREE.Vector3()).equals(position));
  for (const [distance, isNear] of [[1150, true], [1250, true], [1300, true], [1301, false],
    [1250, false], [1150, false], [1250, false], [1100, false], [1099, true]]) {
    update(new THREE.Vector3(position.x + distance, 4000, position.z));
    assert.equal(near.visible, isNear);
    assert.equal(far.visible, !isNear);
    assert.equal(child.visible, true);
    assert.equal(hidden.visible, false);
    assert.equal(retained.visible, true);
  }
});

test('体育场沿用原外观', () => {
  const group = new THREE.Group(), child = box(2);
  group.add(child);
  assert.equal(lod.createVenueLod('stadium', group), undefined);
  same(group.children, [child], '组内应只剩该子对象');
});

test('装饰批次只在近景显示，保留原始切换范围与拾取面', async () => {
  const { dressExterior } = await import('../src/world/exterior-detail.js');
  const group = new THREE.Group();
  const original = new THREE.Mesh(new THREE.BoxGeometry(33, 14.3, 21), new THREE.MeshStandardMaterial());
  group.add(original);
  bake(group);
  const picked = group.children[0];
  dressExterior('apartments', group);
  const details = group.children[1];
  assert.ok(details.userData.exteriorDetail);
  assert.ok(details.children.length >= 1 && details.children.length <= 2);
  const intersections = [];
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 5, 35), new THREE.Vector3(0, 0, -1));
  group.updateMatrixWorld(true);
  assert.ok(ray.intersectObject(picked).length > 0);
  for (const mesh of details.children) mesh.raycast(ray, intersections);
  noHits(intersections, '外观细节不应参与射线拾取');
  const { near, far, update } = lod.createVenueLod('apartments', group);
  assert.ok(near.children.includes(details));
  assert.equal(far.children[0].geometry.attributes.position.count, 36);
  update(new THREE.Vector3(0, 4000, 1301));
  assert.equal(near.visible, false);
  update(new THREE.Vector3(0, 0, 1099));
  assert.equal(near.visible, true);
});
