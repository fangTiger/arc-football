import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoamRoll } from '../src/world/roam/roll.js';

test('贴地不启动翻滚，刚起飞或已进入飞行时按各自门槛启动', () => {
  const roll = createRoamRoll();
  assert.equal(roll.start({ air: null, clearance: 2, steer: 0 }), false);
  assert.equal(roll.start({ air: { airborne: false }, clearance: 1.2, steer: 0 }), false);
  assert.equal(roll.start({ air: { airborne: false }, clearance: 1.21, steer: 0 }), true);
  assert.equal(roll.start({ air: { airborne: true }, clearance: 2, steer: 1 }), false);
  roll.reset();
  assert.equal(roll.state, null);
  assert.equal(roll.start({ air: { airborne: true }, clearance: .35, steer: 1 }), true);
  assert.equal(roll.state.direction, -1);
});

test('翻滚用参考方向和五次曲线满 1.15 秒归位', () => {
  const roll = createRoamRoll();
  const air = { airborne: true };
  assert.equal(roll.start({ air, clearance: 4, steer: 0 }), true);
  roll.update(1.15 / 4);
  assert.equal(roll.state.direction, 1);
  assert.ok(Math.abs(roll.state.angle - .103515625 * Math.PI * 2) < 1e-12);
  roll.update(1.15 / 2);
  assert.ok(Math.abs(roll.state.angle - .896484375 * Math.PI * 2) < 1e-12);
  roll.update(1.15 / 4);
  assert.equal(roll.state, null);
  assert.equal(roll.start({ air, clearance: 4, steer: 1 }), true);
  roll.update(1.15 / 2);
  assert.ok(Math.abs(roll.state.angle + Math.PI) < 1e-12);
});

test('开始和收尾用参考的相反侧姿态喷气', () => {
  const roll = createRoamRoll();
  roll.start({ air: { airborne: true }, clearance: 4, steer: -1 });
  roll.update(1.15 * .175);
  assert.ok(Math.abs(roll.state.strafe - 1) < 1e-12);
  roll.update(1.15 * (.84 - .175));
  assert.ok(Math.abs(roll.state.strafe + .8) < 1e-12);
});
