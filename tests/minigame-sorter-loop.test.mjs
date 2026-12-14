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

const pool = Array.from({ length: 30 }, (_, at) => ({ bag: 'EUR', tier: 'small', at }));

test('击翻只冻结画面七十毫秒，大龙与自身翻车按墙钟减速', () => {
  const loop = driver.createStepper(() => steps++);
  let steps = 0;
  loop.frame(0);
  loop.impact({ type: 'crash', victim: 1, by: 0, letters: 24 });
  for (let i = 1; i <= 4; i++) {
    loop.frame(i * 1000 / 60);
    assert.equal(loop.visual.dt, 0);
  }
  assert.equal(steps, 1);
  loop.frame(500);
  assert.ok(loop.visual.dt > 0 && loop.visual.slowLeft === 0);
  loop.impact({ type: 'crash', victim: 0, by: 1, letters: 3 });
  assert.equal(loop.visual.slowLeft, .4);
  assert.equal(loop.visual.hitstopLeft, 0);
  loop.reset();
  loop.impact({ type: 'crash', victim: 0, by: 1, letters: 3 }, true);
  assert.equal(loop.visual.slowLeft, 0);
});

test('进攻自动驾驶用本局信件存分，并参与真实翻车', () => {
  let state = createRun({ seed: 1, pool });
  const drive = driver.createAutopilot();
  let delivered = false, crashed = false;
  while (!state.over && !(delivered && crashed)) {
    const result = advance(state, drive(state));
    state = result.state;
    for (const event of result.events) {
      drive.event?.(event, state.tick);
      delivered ||= event.type === 'deliver' && event.id === 0;
      crashed ||= event.type === 'crash' && (event.by === 0 || event.victim === 0);
    }
  }
  assert.ok(delivered && crashed);
});

test('满载实景八车各四十封、地面六十封，击翻与翻车由真实碰撞产生', async () => {
  const { loadTestRun, prepareCapture } = await import('../src/minigames/sorter/capture.js');
  const start = createRun({ seed: 1, pool });
  const load = loadTestRun(start);
  assert.equal(load.letters.length, 60);
  assert.ok([load.player, ...load.rivals].every(c => c.tail.length === 40));
  let frame = load;
  for (let i = 0; i < 31; i++) {
    frame = advance(frame).state;
    assert.equal(frame.letters.length, 60, '满载采样的前半秒应持续有六十封地面信');
  }
  for (const kind of ['kill', 'crash']) {
    const { events, state } = advance(prepareCapture(start, kind));
    const hit = events.find(e => e.type === 'crash' && (kind === 'kill' ? e.by === 0 : e.victim === 0));
    assert.ok(hit?.letters >= 20);
    assert.ok(state.scattered.length >= 20);
  }
  assert.equal(start.player.tail.length, 3);
});

test('跳转后长龙在街面沿车后方展开', async () => {
  const { prepareCapture } = await import('../src/minigames/sorter/capture.js');
  const { street, distance2, MAILBOXES } = await import('../src/minigames/sorter/world.js');
  const start = createRun({ seed: 1, pool });
  for (const kind of ['drive', 'drift', 'threat', 'kill', 'crash', 'delivery']) {
    for (const box of MAILBOXES) {
      const s = prepareCapture({ ...start, hotBox: box.id }, kind);
      for (const car of [s.player, ...s.rivals]) {
        for (const [i, p] of car.tail.entries()) {
          assert.ok(street(p.x, p.z, .35), kind + ' 长龙应位于街面');
          assert.ok(car.tail.slice(0, i).every(q => distance2(p, q) > .4 ** 2), kind + ' 长龙不能折叠');
          assert.ok(distance2(car, p) > 1, kind + ' 长龙不能盘回车身');
        }
      }
    }
  }
});
