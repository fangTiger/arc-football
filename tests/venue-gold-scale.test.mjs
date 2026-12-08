import test from 'node:test';
import assert from 'node:assert/strict';
import { nextScaleState } from '../src/venue/gold/scale.js';

test('连续四笔实时成交只演第一笔，满 2500 毫秒后才重新开演', () => {
  const trade = { type: 'price' };
  assert.equal(nextScaleState(trade, true, 0, -Infinity), 'weighing');
  for (const now of [0, 500, 750, 2499]) {
    assert.equal(nextScaleState(trade, true, now, 0), 'blink');
  }
  assert.equal(nextScaleState(trade, true, 2500, 0, true), 'blink');
  assert.equal(nextScaleState(trade, true, 2500, 0), 'weighing');
});

test('60 笔回填、非前台成交和其他动作都不触发天平或成交灯', () => {
  for (let i = 0; i < 60; i++) {
    assert.equal(nextScaleState({ type: 'price', animate: false }, true, i, -Infinity), 'ignore');
  }
  assert.equal(nextScaleState({ type: 'price' }, false, 0, -Infinity), 'ignore');
  assert.equal(nextScaleState({ type: 'transfer' }, true, 0, -Infinity), 'ignore');
});
