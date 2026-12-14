import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeSummary, pulseKeys, pulseLabel, pulseValues } from '../src/world/readouts.js';
import { setLang, t } from '../src/i18n.js';
import { createTowerClock } from '../src/world/tower-clock.js';

test('场所速率固定一位小数，汇率保留五位', () => {
  assert.equal(placeSummary({ id: 'mint' }, { heat: { mint: { rate: 2.43 }, burn: { rate: 1 } } }), '2.4 mints/min · 1.0 burns/min');
  assert.equal(placeSummary({ id: 'fx' }, { settle: { rate: 1.082359 } }), '1 EURC ≈ 1.08236 USDC');
});

test('脉搏时间窗口独立于五个固定标签，并随语言切换', () => {
  setLang('en');
  assert.deepEqual(pulseKeys.map(key => t(key)), ['Volume', 'City events', 'Hottest district', 'Block time', 'Cross-chain']);
  assert.equal(pulseLabel(0, 10_000), 'Under 1 min');
  assert.equal(pulseLabel(0, 180_000), 'First 3 min');
  assert.equal(pulseLabel(0, 600_000), 'Last 10 min');
  setLang('zh');
  assert.equal(pulseLabel(0, 10_000), '不足 1 分钟');
  assert.equal(pulseLabel(0, 60_000), '已统计 1 分钟');
  assert.equal(pulseLabel(0, 180_000), '已统计 3 分钟');
  assert.equal(pulseLabel(0, 600_000), '近 10 分钟');
  setLang('en');
});

test('实时脉搏分开显示完整数值与单位，并区分零与缺少读数', () => {
  setLang('zh');
  assert.deepEqual(pulseValues({}), Array.from({ length: 5 }, () => ({ value: '—', muted: true })));
  assert.deepEqual(pulseValues({
    feed: { lastBlock: 1, blockTime: .5, window: { volume: 12_345_678.9 } },
    status: { windowEvents: 12_345 },
    heatMap: { districts: { harbor: 12.34, civic: 100 } },
  }), [
    { value: '12,345,678.90', unit: 'USDC' },
    { value: '12,345', unit: '笔' },
    { value: '港口区', unit: '12.34×', district: 'harbor' },
    { value: '0.50', unit: 's' },
    { value: '0.0', unit: '笔/分' },
  ]);
  assert.deepEqual(pulseValues({ feed: { lastBlock: 1, window: { volume: 0 } }, status: { windowEvents: 0 } }).slice(1, 3),
    [{ value: '0', unit: '笔' }, { value: '偏静', muted: true }]);
  setLang('en');
  const feed = { lastBlock: 1 };
  assert.equal(pulseValues({ feed, status: { windowEvents: 1 } })[1].unit, 'event');
  assert.equal(pulseValues({ feed, status: { windowEvents: 2 } })[1].unit, 'events');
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
  assert.deepEqual(pulse(.7), { value: 'Quiet', muted: true });
  assert.deepEqual(pulse(1.4), { value: 'Central Stadium', unit: '1.40×', district: 'center' });
});
