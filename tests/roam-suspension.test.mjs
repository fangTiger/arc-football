import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { buildRoamCar } from '../src/world/roam/visuals.js';

test('触地冲量压下车壳并回弹，轮胎与接触阴影留在路面', () => {
  const scene = new Group();
  const wheelsY = new Vector3(), shadowY = new Vector3();
  const car = buildRoamCar(scene);
  const pose = { point: [0, 0], road: { cls: 1 }, y: 0, heading: 0, speed: 0 };
  car.update(pose, 1 / 60);
  const wheels = scene.getObjectByName('roam-car-wheels');
  const shadow = scene.getObjectByName('roam-car-contact');
  assert.ok(wheels && shadow);
  wheels.getWorldPosition(wheelsY);
  shadow.getWorldPosition(shadowY);

  car.update(pose, 1 / 60, null, 6);
  assert.ok(car.suspension.compression > .025 && car.suspension.compression <= .12);
  assert.ok(car.group.position.y < -.025);
  assert.equal(wheels.getWorldPosition(new Vector3()).y, wheelsY.y);
  assert.equal(shadow.getWorldPosition(new Vector3()).y, shadowY.y);
  let rebound = 0;
  for (let i = 0; i < 60; i++) {
    car.update(pose, 1 / 60);
    rebound = Math.min(rebound, car.suspension.compression);
  }
  assert.ok(rebound < -.015 && rebound >= -.07);
  assert.ok(Math.abs(car.suspension.compression) < .005);
  car.dispose();
});

test('车壳、附件和轮胎一起绕参考纵轴转动，车身中心不平移', () => {
  const scene = new Group(), car = buildRoamCar(scene);
  const pose = { point: [4, 5], y: 8, heading: 0, speed: 3, pitch: 0, roll: 0 };
  const wheels = scene.getObjectByName('roam-car-wheels');
  car.update(pose, 0, pose);
  const axis = car.group.localToWorld(new Vector3(0, .62, 0));
  const axle = wheels.localToWorld(new Vector3(.78, .31, 0));
  car.update(pose, 0, pose, 0, Math.PI);
  assert.ok(car.group.localToWorld(new Vector3(0, .62, 0)).distanceTo(axis) < 1e-10);
  const inverted = wheels.localToWorld(new Vector3(.78, .31, 0));
  assert.ok(Math.abs(inverted.x + axle.x - 2 * axis.x) < 1e-10);
  assert.ok(Math.abs(inverted.y + axle.y - 2 * axis.y) < 1e-10);
  car.update(pose, 0, pose, 0, Math.PI / 2);
  assert.ok(car.group.localToWorld(new Vector3(0, 1.1, 0)).x > axis.x);
  car.dispose();
});
