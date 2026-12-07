import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeSummary, pulseLabel, pulseValues } from '../src/world/readouts.js';
import { createTowerClock } from '../src/world/tower-clock.js';

test('场所速率固定一位小数，汇率保留五位', () => {
  assert.equal(placeSummary({ id: 'mint' }, { heat: { mint: { rate: 2.43 }, burn: { rate: 1 } } }), '2.4 mints/min · 1.0 burns/min');
  assert.equal(placeSummary({ id: 'fx' }, { settle: { rate: 1.082359 } }), '1 EURC ≈ 1.08236 USDC');
});

test('脉搏副标题用当前分钟数，十分钟后回到固定窗口', () => {
  assert.equal(pulseLabel('cityEvents', 0, 180_000), 'City events · last 3 minutes');
  assert.equal(pulseLabel('cityEvents', 0, 600_000), 'City events · 10 minutes');
  assert.equal(pulseLabel('cityVolume', 0, 10_000), 'Volume · less than a minute');
});

test('钟楼按实测出块时间逐格补走，并忽略重复的链头', () => {
  const clock = createTowerClock();
  assert.equal(clock.update({ head: 100 }, 0), false);
  // 3 秒一轮、出块约 0.5 秒，每轮约积压 6 块。
  const feed = { head: 106, blockTime: .5 };
  for (let i = 0; i < 6; i++) {
    const now = 3000 + i * 500;
    assert.equal(clock.update(feed, now), true);
    assert.equal(clock.height, 101 + i);
    assert.equal(clock.update(feed, now + 499), false);
  }
  assert.equal(clock.update(feed, 6_000), false);
});

test('积压块在下一轮前匀速补完，每帧至多一格', () => {
  const clock = createTowerClock();
  clock.update({ head: 100 }, 0);
  for (let i = 0; i < 30; i++) {
    assert.equal(clock.update({ head: 130, blockTime: .5 }, 1000 + i * 190, 5700), true);
    assert.equal(clock.height, 101 + i);
  }
  assert.equal(clock.update({ head: 140, blockTime: .5 }, 20_000), true);
  assert.equal(clock.height, 131);
  assert.equal(clock.update({ head: 140, blockTime: .5 }, 20_000), false);
});

test('减少动态效果时钟楼直接更新数字且不触发心跳，恢复后从最新高度继续', () => {
  const clock = createTowerClock();
  clock.update({ head: 100 }, 0);
  assert.equal(clock.update({ head: 112 }, 6000, 6000, true), false);
  assert.equal(clock.height, 112);
  assert.equal(clock.update({ head: 112 }, 6500), false);
  assert.equal(clock.update({ head: 124 }, 12_000), true);
  assert.equal(clock.height, 113);
});

test('热度小于一时全城偏静，体育场使用地图上的名称', () => {
  const pulse = center => pulseValues({ status: { windowEvents: 1 }, heatMap: { districts: { center, finance: .5 } } })[2];
  assert.equal(pulse(.7), 'Citywide quiet');
  assert.equal(pulse(1.4), 'Central Stadium · 1.40×');
});
