import assert from 'node:assert/strict';
import test from 'node:test';
import { chaseDuration, createChase } from '../src/world/roam/chase-state.js';

const departure = { point: [0, 0], y: 0 };
const gold = { id: 'gold', point: [1100, 0], y: 0 };
const vault = { id: 'vault', point: [0, 1100], y: 5 };
const event = (place, tier) => ({ place, tier });
const major = event('gold', 'major');
const medium = event('vault', 'medium');

test('追光限时按直线距离计算，上下限为 20 和 45 秒', () => {
  assert.equal(chaseDuration(0), 20_000);
  assert.equal(chaseDuration(1100), 30_000);
  assert.equal(chaseDuration(3500), 45_000);
  const chase = createChase(0);
  const target = chase.offer(major, gold, 100, { point: [0, 0], y: 825 });
  assert.equal(target.until, 35_100);
});

test('连续 60 秒无追光后中事兜底，大事只替换中事', () => {
  const chase = createChase(500);
  assert.equal(chase.offer(medium, vault, 60_499, departure), null);
  assert.equal(chase.offer(medium, vault, 60_500, departure)?.entry.place, 'vault');
  assert.equal(chase.offer(medium, vault, 60_501, departure), null);
  assert.equal(chase.offer(major, gold, 60_502, departure)?.entry.place, 'gold');
  assert.equal(chase.offer(event('vault', 'major'), vault, 60_503, departure), null);
  assert.equal(chase.target.entry.place, 'gold');
});

test('每次结束后冷却 8 秒，兜底间隔从上次开启目标算起', () => {
  const chase = createChase(0);
  chase.offer(major, gold, 5000, departure);
  assert.equal(chase.update(6000, gold)?.kind, 'hit');
  assert.equal(chase.offer(major, gold, 13_999, departure), null);
  assert.equal(chase.offer(major, gold, 14_000, departure)?.entry.tier, 'major');
  chase.update(15_000, gold);
  assert.equal(chase.offer(medium, vault, 73_999, departure), null);
  assert.equal(chase.offer(medium, vault, 74_000, departure)?.entry.tier, 'medium');
});

test('地面与飞行共用 22 米到达半径，飞行必须低于柱顶', () => {
  const chase = createChase(0);
  const target = chase.offer(major, gold, 0, departure);
  assert.equal(chase.update(200, { ...gold, point: [1122.01, 0] }), null);
  assert.equal(chase.update(300, { ...gold, y: target.top }, true), null);
  assert.equal(chase.update(400, { ...gold, y: target.top - 1 }, true)?.kind, 'hit');
  chase.offer(major, gold, 8400, departure);
  assert.equal(chase.update(9100, { ...gold, point: [1122, 0] })?.elapsed, 700);
  assert.equal(chase.count, 2);
});

test('限时到点时光柱超时，超时没有得分', () => {
  const chase = createChase(0);
  const target = chase.offer(major, gold, 0, departure);
  assert.equal(chase.update(target.until - 1, departure), null);
  assert.equal(chase.update(target.until, gold)?.kind, 'expired');
  assert.equal(chase.target, null);
  assert.equal(chase.count, 0);
});

test('大事到来的同一帧若中事已超时，先完成超时与冷却', () => {
  const chase = createChase(0);
  const target = chase.offer(medium, vault, 60_000, departure);
  assert.equal(chase.offer(major, gold, target.until, departure), null);
  assert.equal(chase.update(target.until, departure)?.kind, 'expired');
  assert.equal(chase.offer(major, gold, target.until + 7999, departure), null);
});

test('N 键穿梭取消不同目标，同站在实际停靠时成功', () => {
  const chase = createChase(0);
  chase.offer(major, gold, 0, departure);
  assert.equal(chase.beginWarp('vault', 500)?.kind, 'cancelled');
  assert.equal(chase.arriveWarp(1000), null);
  assert.equal(chase.offer(major, gold, 8499, departure), null);
  const target = chase.offer(major, gold, 8500, departure);
  assert.equal(chase.beginWarp('gold', target.until - 100), null);
  assert.equal(chase.update(target.until, departure), null);
  assert.equal(chase.count, 0);
  assert.equal(chase.arriveWarp(target.until + 300)?.kind, 'hit');
  assert.equal(chase.count, 1);
});

test('开关默认开启，关闭期间拒绝目标，关闭后沿用冷却', () => {
  const chase = createChase(0);
  assert.ok(chase.enabled);
  chase.offer(major, gold, 0, departure);
  assert.equal(chase.toggle(1000)?.kind, 'cancelled');
  assert.equal(chase.enabled, false);
  assert.equal(chase.offer(major, gold, 20_000, departure), null);
  chase.toggle(3000);
  assert.equal(chase.offer(major, gold, 8999, departure), null);
  assert.ok(chase.offer(major, gold, 9000, departure));
});
