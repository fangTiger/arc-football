import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene } from 'three';
import { createJetGround } from '../src/world/roam/jet-ground.js';

const point = [23, -11];

test('升力在五米内照亮路面，喷尘随离地高度逐渐减少', () => {
  const scene = new Scene(), effects = createJetGround({ scene, random: () => .5 });
  effects.update(.1, { point, height: .59, altitude: 2, heading: Math.PI / 2, lift: 1, time: 0 });
  const glow = scene.getObjectByName('roam-jet-ground-glow');
  assert.ok(Math.abs(effects.snapshot().opacity - .45) < 1e-5);
  assert.deepEqual(glow.position.toArray(), [23, .62, -11]);
  assert.equal(glow.rotation.y, Math.PI / 2);
  assert.equal(effects.snapshot().particles, 5);
  effects.update(.1, { point, height: .59, altitude: 7, lift: 1 });
  assert.equal(effects.snapshot().opacity, 0);
  assert.equal(effects.snapshot().particles, 5);
  effects.dispose();
  assert.equal(scene.children.length, 0);
});

test('触地脉冲复用一批粒子，尘环向外扩散后回收', () => {
  const scene = new Scene(), effects = createJetGround({ scene, random: () => .5 });
  const road = { point, height: .59, altitude: 0 };
  effects.update(0, { ...road, touchdown: true, impact: 9, landing: .8 });
  const ring = scene.getObjectByName('roam-jet-ground-dust');
  assert.equal(effects.snapshot().particles, 28);
  assert.equal(ring.geometry.instanceCount, 28);
  assert.equal(effects.snapshot().opacity, 0);
  const centers = ring.geometry.getAttribute('aCenter');
  const initialX = centers.getX(0);
  effects.update(.15, road);
  assert.ok(centers.getX(0) < initialX - 1.3);
  effects.update(1.3, road);
  assert.equal(effects.snapshot().particles, 0);
  effects.update(0, { ...road, touchdown: true, impact: 1.5 });
  assert.equal(effects.snapshot().particles, 14);
  effects.reset();
  assert.equal(effects.snapshot().particles, 0);
  effects.dispose();
});

test('超级加速复用车尾暖光斑，随离地高度衰减且不增加喷尘', () => {
  const scene = new Scene(), effects = createJetGround({ scene });
  const glow = scene.getObjectByName('roam-jet-ground-glow');
  const pose = { point, height: .59, heading: Math.PI / 2, boost: 1 };
  effects.update(0, pose);
  const ground = effects.snapshot().opacity;
  assert.ok(ground > .4 && glow.position.x < point[0] - 2);
  assert.equal(glow.material.uniforms.uTint.value.getHexString(), 'ffc24a');
  assert.equal(effects.snapshot().particles, 0);
  effects.update(0, { ...pose, altitude: 3 });
  assert.ok(effects.snapshot().opacity > 0 && effects.snapshot().opacity < ground);
  effects.update(0, { ...pose, altitude: 8 });
  assert.equal(effects.snapshot().opacity, 0);
  assert.equal(scene.children.length, 2);
  effects.dispose();
});
