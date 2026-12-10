import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { same } from './helpers/same.mjs';

const load = () => import('../src/minigames/shared/u-teacher.js');
const triangles = geometry => (geometry.index?.count ?? geometry.attributes.position.count) / 3;

function mockCanvas(t) {
  const original = globalThis.document;
  t.after(() => { globalThis.document = original; });
  const strokes = [];
  const context = {
    beginPath() {}, moveTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
    fill() {}, stroke() {}, setLineDash() {}, save() {}, restore() {},
    translate() {}, scale() {},
    fillText(text) { strokes.push(text); },
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  return strokes;
}

test('角色在两种朝向下都有完整部件并满足面数预算', async t => {
  const strokes = mockCanvas(t);
  const { createUTeacher } = await load();
  for (const facing of ['forward', 'camera-up']) {
    const teacher = createUTeacher({ facing, scale: 2 });
    t.after(teacher.dispose);
    const { group } = teacher;
    let count = 0;
    group.traverse(node => { if (node.isMesh) count += triangles(node.geometry); });
    assert.ok(count > 0 && count < 3000, '角色三角面数为 ' + count);
    for (const name of ['face-glasses', 'coin-back', 'neon-arc', 'neon-glow', 'hand-left', 'hand-right', 'foot-left', 'foot-right']) {
      assert.ok(group.getObjectByName(name), '缺少部件 ' + name);
    }
    assert.equal(group.scale.x, 2);
    const face = group.getObjectByName('face-glasses');
    const normal = new Vector3(0, 0, 1).applyQuaternion(face.getWorldQuaternion(face.quaternion.clone()));
    assert.ok(facing === 'camera-up' ? normal.y > .57 && normal.y < .72 : Math.abs(normal.y) < .001);
    assert.ok(group.getObjectByName('coin-back').material.map);
  }
  assert.ok(strokes.includes('$'));
});

test('切换表情复用贴图，受击闪白后恢复当前表情', async t => {
  mockCanvas(t);
  const { createUTeacher } = await load();
  const teacher = createUTeacher();
  t.after(teacher.dispose);
  const face = teacher.group.getObjectByName('face-glasses');
  const idle = face.material.map;
  const seen = new Set([idle]);
  for (const mood of ['happy', 'surprised', 'hurt']) {
    teacher.setMood(mood);
    assert.ok(face.material.map && !seen.has(face.material.map));
    seen.add(face.material.map);
  }
  teacher.setMood('idle');
  same(face.material.map, idle);
  teacher.flash();
  assert.ok(!face.material.map);
  teacher.setMood('happy');
  teacher.update(.2, { speed: 1, firing: true });
  assert.ok(face.material.map && seen.has(face.material.map) && face.material.map !== idle);
  assert.ok(teacher.group.getObjectByName('hand-left').rotation.x !== 0);
});

test('小币兵支持单材质实例化，头像画布为 128×128', async t => {
  mockCanvas(t);
  const { createCoinSoldierGeometry, createCoinSoldierMaterial, createUTeacherBadge } = await load();
  const geometry = createCoinSoldierGeometry(), material = createCoinSoldierMaterial();
  t.after(() => { geometry.dispose(); material.dispose(); });
  assert.ok(triangles(geometry) < 200);
  assert.ok(material.vertexColors && geometry.attributes.color);
  const badge = createUTeacherBadge();
  assert.equal(badge.width, 128);
  assert.equal(badge.height, 128);
});

test('角色释放所有共享几何、材质和缓存贴图各一次', async t => {
  mockCanvas(t);
  const { createUTeacher } = await load();
  const teacher = createUTeacher();
  new Scene().add(teacher.group);
  const resources = new Map();
  function track(resource) {
    if (!resource || resources.has(resource)) return;
    resources.set(resource, 0);
    resource.addEventListener('dispose', () => resources.set(resource, resources.get(resource) + 1));
  }
  teacher.group.traverse(node => {
    if (!node.isMesh) return;
    track(node.geometry);
    track(node.material);
    track(node.material.map);
  });
  for (const mood of ['happy', 'surprised', 'hurt']) {
    teacher.setMood(mood);
    track(teacher.group.getObjectByName('face-glasses').material.map);
  }
  teacher.flash();
  track(teacher.group.getObjectByName('face-glasses').material);
  teacher.dispose();
  teacher.dispose();
  assert.ok(teacher.group.parent === null, '已释放的角色不能留在场景中');
  assert.ok(resources.size > 10);
  assert.ok([...resources.values()].every(count => count === 1));
});
