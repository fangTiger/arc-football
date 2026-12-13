import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Quaternion, Vector3 } from 'three';
import { createThrust } from '../src/world/roam/thrust.js';

const rounded = value => Math.round(value * 1000) / 1000;

function setup() {
  const car = new Group();
  const thrust = createThrust({ car });
  assert.equal(car.children.length, 1);
  return { car, thrust, flame: car.children[0] };
}

test('四尾、四升力与四姿态喷口各有蓝锥和白芯，共用一次绘制', () => {
  const { car, thrust, flame } = setup();
  const { position, aNozzle, aPlume } = flame.geometry.attributes;
  assert.equal(flame.geometry.instanceCount, 24);
  assert.equal(new Set(Array.from({ length: aNozzle.count }, (_, i) =>
    [aNozzle.getX(i), aNozzle.getY(i), aNozzle.getZ(i)].join(','))).size, 12);
  assert.deepEqual(Array.from({ length: 24 }, (_, i) => rounded(aPlume.getY(i))),
    [...Array(4).fill([1.4, .55]).flat(), ...Array(4).fill([2.6, 1]).flat(), ...Array(4).fill([1.3, .55]).flat()]);
  assert.equal(position.count > 20, true);
  assert.equal(flame.material.forceSinglePass, true);
  let disposed = 0;
  flame.geometry.addEventListener('dispose', () => disposed++);
  flame.material.addEventListener('dispose', () => disposed++);
  thrust.dispose();
  assert.equal(car.children.length, 0);
  assert.equal(disposed, 2);
});

test('尾焰、升力和姿态可独立点火，升力随离地距离裁切', () => {
  const { thrust, flame } = setup();
  const u = flame.material.uniforms;
  flame.onBeforeRender();
  thrust.update();
  assert.equal(flame.visible, false);
  thrust.update({ thrust: .7, lift: .8, rcs: [0, .9, .9, 0], liftClip: .26, time: 2.4 });
  assert.equal(flame.visible, true);
  assert.equal(u.uTail.value, .7);
  assert.equal(u.uLift.value, .8);
  assert.equal(u.uClip.value, .26);
  assert.equal(u.uTime.value, 2.4);
  assert.deepEqual(u.uRcs.value.toArray(), [0, .9, .9, 0]);
  thrust.reset();
  assert.equal(flame.visible, false);
  thrust.update({ rcs: [0, 0, .63, 0] });
  assert.equal(flame.visible, true);
  assert.equal(u.uTail.value, 0);
  assert.equal(u.uLift.value, 0);
  thrust.dispose();
});

test('尾部喷口在 +Z 车头坐标中对齐 GLB 归一化后的车尾', () => {
  const car = new Group(), model = new Group();
  model.name = 'roam-roadster';
  model.scale.setScalar(1.1);
  model.position.set(.08, .03, -.15);
  car.add(model);
  const thrust = createThrust({ car });
  const nozzles = car.children[1].geometry.attributes.aNozzle;
  assert.deepEqual([nozzles.getX(0), nozzles.getY(0), nozzles.getZ(0)].map(rounded), [.63, .418, -2.57]);
  thrust.dispose();
});

test('四道尾焰升温并短暂爆燃，松开 Shift 后在 0.3 秒内恢复', () => {
  const { car, thrust, flame } = setup();
  const boostUniform = flame.material.uniforms.uBoost;
  thrust.update({ boost: true, dt: 1 / 60, thrust: 1 });
  const [color, detail, flash] = boostUniform?.value.toArray() ?? [];
  assert.ok(color > 0 && detail > 0 && flash > .8, 'Shift 当帧点火');
  thrust.update({ boost: true, dt: .15, thrust: 1 });
  assert.deepEqual(boostUniform.value.toArray(), [1, 1, 0]);
  thrust.update({ dt: .15, thrust: .5 });
  assert.deepEqual(boostUniform.value.toArray(), [.5, .5, 0]);
  thrust.update({ dt: .15, thrust: .5 });
  assert.deepEqual(boostUniform.value.toArray(), [0, 0, 0]);
  thrust.update({ boost: true, boostDetails: false, dt: .15, thrust: .5 });
  assert.deepEqual(boostUniform.value.toArray(), [1, 0, 0]);
  assert.equal(car.children.length, 1);
  thrust.reset();
  assert.deepEqual(boostUniform.value.toArray(), [0, 0, 0]);
  thrust.dispose();
});

test('四个升力出口从轮胎内侧的底板朝下喷，四个姿态喷口保持源坐标向车外喷', () => {
  const { thrust, flame } = setup();
  const { aNozzle, aOrientation } = flame.geometry.attributes;
  const vector = (attribute, index) => new Vector3().fromBufferAttribute(attribute, index).toArray().map(rounded);
  const direction = index => new Vector3(0, 1, 0).applyQuaternion(new Quaternion().fromBufferAttribute(aOrientation, index));
  assert.deepEqual([8, 10, 12, 14].map(index => vector(aNozzle, index)), [
    [.52, .11, 1.45], [-.52, .11, 1.45], [.52, .13, -1.3], [-.52, .13, -1.3],
  ]);
  assert.ok([8, 10, 12, 14].every(index => direction(index).y < -.99));
  assert.deepEqual([16, 18, 20, 22].map(index => vector(aNozzle, index)), [
    [.97, .58, 1.2], [-.97, .58, 1.2], [.97, .58, -1.35], [-.97, .58, -1.35],
  ]);
  assert.ok([16, 18, 20, 22].every(index => direction(index).x * aNozzle.getX(index) > .96));
  thrust.dispose();
});
