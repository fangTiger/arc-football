import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, createRun, advance } from '../src/minigames/sorter/rules.js';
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

test('攒五封的自动驾驶通过实际拾取和进圈投递得分、续时', () => {
  const pool = Array.from({ length: 24 }, (_, at) => ({ bag: 'EUR', tier: 'small', at }));
  let state = createRun({ seed: 1, pool });
  const drive = driver.createAutopilot();
  while (!state.over && !state.score) {
    const before = state;
    state = advance(state, drive(state)).state;
    if (state.score) {
      assert.ok(state.delivered >= 5);
      assert.ok(state.clock > before.clock);
    }
  }
  assert.ok(state.score > 0);
});
