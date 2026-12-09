import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as effects from '../src/venue/vending/effects.js';

test('出货口灯从真实出货时刻起短暂亮起，随后平滑熄灭', () => {
  for (const age of [-Infinity, -.01, .72, 1, Infinity, NaN]) {
    assert.equal(effects.dispenseGlow(age), 0);
  }
  assert.equal(effects.dispenseGlow(0), 1);
  assert.equal(effects.dispenseGlow(.36), .25);
});
