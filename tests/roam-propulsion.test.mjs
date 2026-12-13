import assert from 'node:assert/strict';
import test from 'node:test';
import { createTailThrust, driveThrust, flightThrust } from '../src/world/roam/propulsion.js';
import { indexRoads, roadSurfaceBelow } from '../src/world/roam/drive.js';

test('原版加速度公式只在踩油门且加速度超过阈值时增加推力', () => {
  assert.equal(driveThrust(28, true), 1);
  assert.equal(driveThrust(17, true), .5);
  assert.equal(driveThrust(6, true), 0);
  assert.equal(driveThrust(30, false), 0);
});

test('巡航和松油门滑行保留尾焰与低推进音，停车约半秒退焰', () => {
  const tail = createTailThrust();
  assert.deepEqual(tail.update(0, {}), { strength: 0, sound: 0 });
  assert.deepEqual(tail.update(.02, { throttle: true }), { strength: .42, sound: .20 });
  assert.deepEqual(tail.update(.25, { speed: 40 }), { strength: .42, sound: .20 });
  assert.deepEqual(tail.update(.25, { speed: 0 }), { strength: .21, sound: .10 });
  assert.deepEqual(tail.update(.25, { speed: 0 }), { strength: 0, sound: 0 });
});

test('加速度叠加到巡航尾焰，Shift 使用最高推力，起飞保留原喷焰', () => {
  const tail = createTailThrust();
  const step = options => tail.update(1 / 60, options);
  assert.ok(Math.abs(step({ speed: 20, throttle: true, acceleration: 17 }).strength - .71) < 1e-9);
  assert.equal(step({ speed: 20, throttle: true, boost: true }).strength, 1);
  assert.deepEqual(step({ speed: 20, throttle: true, boost: true, boostDetails: false }), { strength: .42, sound: 1 });
  assert.equal(step({ flightPower: .8 }).strength, .8);
  tail.reset();
  assert.deepEqual(step({ speed: .25 }), { strength: 0, sound: 0 });
});

test('空中升力前三秒收细，缓降托底，左右姿态喷口成对点火', () => {
  const atLaunch = flightThrust({ age: 0, firing: true, steer: -1 });
  const inAscent = flightThrust({ age: 3, firing: true, boosting: true });
  const descending = flightThrust({ age: 8, verticalSpeed: -8, steer: 1 });
  assert.equal(atLaunch.thrust, .8);
  assert.equal(atLaunch.lift, 1);
  assert.deepEqual(atLaunch.rcs, [0, .8, .8, 0]);
  assert.equal(inAscent.thrust, 1);
  assert.equal(inAscent.lift, .3);
  assert.equal(descending.thrust, 0);
  assert.equal(descending.lift, .4);
  assert.deepEqual(descending.rcs, [.8, 0, 0, .8]);
});

test('原版姿态混合在侧移时点亮同侧前后喷口，与转向叠加时限制最大推力', () => {
  const pose = { age: 6, verticalSpeed: 0 };
  assert.deepEqual(flightThrust({ ...pose, strafe: 1 }).rcs, [0, 1, 0, 1]);
  assert.deepEqual(flightThrust({ ...pose, strafe: -1 }).rcs, [1, 0, 1, 0]);
  assert.deepEqual(flightThrust({ ...pose, steer: -1, strafe: .65 }).rcs, [0, 1, .8, .65]);
});

test('候选路面托底信号同步驱动升力喷口，起飞仍沿用参考曲线', () => {
  assert.equal(flightThrust({ age: 8, verticalSpeed: -2, landingLift: .92 }).lift, .92);
  assert.equal(flightThrust({ age: 3, firing: true, verticalSpeed: 4, landingLift: .92 }).lift, .3);
});

test('地面光斑选择当前车辆下方的桥面或街面', () => {
  const path = { pts: [[-12, 0], [12, 0]], w: 9, cls: 1 };
  const index = indexRoads([path, { ...path, y: [10, 10] }]);
  assert.equal(roadSurfaceBelow(index, [0, 0], 11), 10 + .55 + .04);
  assert.equal(roadSurfaceBelow(index, [0, 0], 2), .59);
});
