import assert from 'node:assert/strict';
import test from 'node:test';
import { createSkyTimeline, epiphanyFrame, treeWithdrawal } from '../src/season/xmas/sky-state.js';

const advent = new Date(2026, 11, 17, 20);
const volume = amount => ({ kind: 'record.volume', payload: { amount } });
const transfer = (hash, amount) => ({ hash, amount });

test('极光只由有效的实时单分钟纪录触发，并在四十秒时结束', () => {
  const sky = createSkyTimeline();
  assert.ok(!sky.record({ ...volume(5_000_000), backfilled: true }, 1000));
  assert.ok(!sky.record({ kind: 'whale', payload: { amount: 5_000_000 } }, 1200));
  assert.ok(!sky.record(volume(Infinity), 1500));
  assert.equal(sky.update(1999, advent).aurora, null);

  assert.ok(sky.record(volume(5_300_000.125), 2000));
  const { aurora } = sky.update(3000, advent);
  assert.equal(aurora.amount, 5_300_000.125);
  assert.equal(aurora.remainingMs, 39_000);
  assert.ok(aurora.opacity > 0);
  assert.equal(sky.update(42_000, advent).aurora, null);
});

test('更高转账取代已有树顶星时以旧星为流星，首次点亮及金额回落不触发', () => {
  const sky = createSkyTimeline();
  const first = transfer('first', 125);
  assert.equal(sky.update(100, advent, first).meteor, null);
  assert.equal(sky.update(200, advent, transfer('tie', 125)).meteor, null);
  const stronger = transfer('stronger', 245);
  const { meteor } = sky.update(300, advent, stronger);
  assert.ok(meteor?.transfer.amount === 125);
  assert.ok(meteor?.transfer.hash === 'tie');
  assert.equal(meteor.progress, 0);
  assert.equal(sky.update(6_000, advent, transfer('lower', 22)).meteor, null);
});

test('主显节金星在当地午夜升起，横移后停到当地下一天', () => {
  assert.equal(epiphanyFrame(new Date(2027, 0, 5, 23, 59, 59)), null);
  const start = epiphanyFrame(new Date(2027, 0, 6));
  assert.equal(start.phase, 'rise');
  assert.equal(start.progress, 0);
  assert.equal(epiphanyFrame(new Date(2027, 0, 6, 0, 0, 12)).phase, 'travel');
  const noon = epiphanyFrame(new Date(2027, 0, 6, 12));
  assert.equal(noon.phase, 'arrived');
  assert.equal(noon.progress, 1);
  assert.equal(epiphanyFrame(new Date(2027, 0, 7)), null);
});

test('三王金星移动期间不会重复生成旧星流星', () => {
  const sky = createSkyTimeline();
  sky.update(100, advent, transfer('old', 125));
  const frame = sky.update(1000, new Date(2027, 0, 6), transfer('new', 225));
  assert.equal(frame.epiphany.phase, 'rise');
  assert.equal(frame.meteor, null);
});

test('第十二夜从当地十八时起每两秒熄灭一圈树灯', () => {
  assert.equal(treeWithdrawal(new Date(2027, 0, 5, 17, 59, 59)), 0);
  assert.equal(treeWithdrawal(new Date(2027, 0, 5, 18, 0, 2)), 1 / 30);
  assert.equal(treeWithdrawal(new Date(2027, 0, 5, 18, 0, 58)), 29 / 30);
  assert.equal(treeWithdrawal(new Date(2027, 0, 5, 18, 1)), 1);
  assert.equal(treeWithdrawal(new Date(2027, 0, 6)), 1);
});
