import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, createRun, advance } from '../src/minigames/sorter/rules.js';
import { loadTestRun } from '../src/minigames/sorter/capture.js';
import * as driver from '../src/minigames/sorter/driver.js';

test('120 Hz 每半步更新插值，长帧最多八步，暂停后不补时间', () => {
  let steps = 0;
  const loop = driver.createStepper(() => { steps++; });
  loop.frame(0);
  assert.ok(Math.abs(loop.frame(STEP * 500) - .5) < 1e-6);
  assert.equal(steps, 0);
  assert.ok(loop.frame(STEP * 1000) < 1e-6);
  assert.equal(steps, 1);
  loop.frame(3000);
  assert.equal(steps, 9);
  loop.reset();
  loop.frame(8000);
  assert.equal(steps, 9);
});

const pool = Array.from({ length: 30 }, (_, at) => ({ bag: 'EUR', tier: 'small', at }));

test('自动驾驶只向前方八米内能切最多货物的位置冲刺', () => {
  const state = createRun({ pool });
  const car = state.player;
  car.x = car.z = car.heading = 0;
  state.letters = [{ x: 0, z: 3 }];
  const bot = driver.createAutopilot();
  const rival = state.rivals[0];
  rival.tail = Array.from({ length: 5 }, (_, i) => ({ x: 7 - i, z: 0 }));
  assert.deepEqual(bot(state), { dash: true, steer: { x: 7, z: 0 } });
  rival.eliminated = true;
  assert.deepEqual(bot(state), { dash: false, steer: { x: 0, z: 3 } });
});

test('进攻机器人实际完成投递与截胡', () => {
  let state = createRun({ seed: 1, pool });
  const drive = driver.createAutopilot();
  while (!state.over && !(state.delivered && state.stats.steals)) {
    state = advance(state, drive(state)).state;
  }
  assert.ok(state.delivered > 0 && state.stats.steals > 0);
});

test('满载拍摄保留六种驾驶身份，每辆车二十四格，街上三十封', () => {
  const state = createRun({ seed: 1, pool });
  const full = loadTestRun(state);
  assert.equal(full.letters.length, 30);
  assert.deepEqual(full.rivals.map(c => c.name), state.rivals.map(c => c.name));
  assert.ok([full.player, ...full.rivals].every(c => c.tail.length === 24 && !c.eliminated));
  assert.ok(advance(full).state.tick > 0);
});

test('拍摄夹具让碰撞和下岗散信由下一步规则判定', async () => {
  const { prepareCapture } = await import('../src/minigames/sorter/capture.js');
  assert.equal(typeof prepareCapture, 'function');
  const start = createRun({ seed: 1, pool });
  const threat = advance(prepareCapture(start, 'threat'));
  assert.ok(threat.events.some(e => e.type === 'scatter' && e.victim === 0 && e.attacker === 2));
  assert.equal(threat.state.rivals[1].target, 0);
  const bump = advance(prepareCapture(start, 'bump'));
  assert.ok(bump.events.some(e => e.type === 'bump' && e.stunned));
  const scramble = advance(prepareCapture(start, 'scramble'));
  assert.ok(scramble.events.some(e => e.type === 'eliminate' && e.id === 5));
  assert.ok(scramble.state.scattered.length > 0);
  assert.equal(start.shift, 1);
  assert.ok(start.rivals.every(c => c.cargo.length === 0));
});
