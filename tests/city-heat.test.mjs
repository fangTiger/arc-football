import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITY_BASELINE } from '../src/config.js';
import { updateHeat } from '../src/city/heat.js';

test('冷启动时种子覆盖没有活动的类型', () => {
  const start = updateHeat(undefined, [], 0);
  const next = updateHeat(start.state, [], 60_000);
  assert.deepEqual(next.heat['fx.settle'], { rate: 0, baseline: CITY_BASELINE['fx.settle'], ratio: 0, lastAt: null });
});

test('速率窗口保留六十秒边界且过期后保留最近发生时间', () => {
  const kind = 'fx.settle';
  const first = updateHeat(undefined, [{ kind }, { kind }], 50);
  const next = updateHeat(first.state, [{ kind }], 60_050);
  assert.equal(next.heat[kind].rate, 3);
  assert.equal(next.heat[kind].ratio, 3 / CITY_BASELINE[kind]);
  const after = updateHeat(next.state, [], 60_051);
  assert.equal(after.heat[kind].rate, 1);
  assert.equal(updateHeat(after.state, [], 120_051).heat[kind].lastAt, 60_050);
  // 第一轮只观测了不足 15 秒，按 15 秒折算：2 笔 × 4 = 8 笔/分
  assert.equal(first.heat[kind].rate, 8);
});

test('五分钟后才开始指数平滑，空闲三十分钟后基线减半', () => {
  const kind = 'usdc.transfer';
  const start = updateHeat(undefined, [], 0);
  const warm = updateHeat(start.state, [], 5 * 60_000);
  assert.equal(warm.heat[kind].baseline, CITY_BASELINE[kind]);
  const idle = updateHeat(warm.state, [], 35 * 60_000);
  assert.equal(idle.heat[kind].baseline, CITY_BASELINE[kind] / 2);
});

test('种子为零的种类仍可记录速率与最近时间', () => {
  const { heat } = updateHeat(undefined, [{ kind: '新类型' }], 30);
  assert.deepEqual(heat['新类型'], { rate: 4, baseline: 0, ratio: 0, lastAt: 30 });
});

test('页面打开不足一分钟时按已观测时长折算每分钟速率', () => {
  const kind = 'usdc.transfer';
  const start = updateHeat(undefined, [], 0);
  // 30 秒内读到 50 笔，折算为 100 笔/分，而不是 50 笔/分
  const half = updateHeat(start.state, Array.from({ length: 50 }, () => ({ kind })), 30_000);
  assert.equal(half.heat[kind].rate, 100);
  // 满一分钟后不再放大
  const full = updateHeat(half.state, [], 60_000);
  assert.equal(full.heat[kind].rate, 50);
});
