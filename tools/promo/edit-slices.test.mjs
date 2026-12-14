import assert from 'node:assert/strict';
import test from 'node:test';
import { cutSlices, sourceFrame } from './edit-slices.mjs';

test('接受冷开场半速后恢复原速，黑场时长单独扣除', () => {
  const cut = { id: 'C0:roll', duration: 2 };
  const clips = [{ at: 8, duration: .5, speed: 1 }, { at: 8.5, duration: 1, speed: .5 },
    { at: 9, duration: .5, speed: 1 }];
  assert.deepEqual(cutSlices(cut, { slices: clips }), clips);
  assert.deepEqual(cutSlices({ id: 'C0:mint', duration: 2, blackTail: .5 }, { in: 4.25 }),
    [{ at: 4.25, duration: 1.5, speed: 1 }]);
});

test('拒绝成片时间未对齐帧或无法填满段落的分片', () => {
  const cut = { id: 'S5', duration: 24 };
  assert.throws(() => cutSlices(cut, { slices: [{ at: 0, duration: 23.5 }] }), /S5.*长度/);
  assert.throws(() => cutSlices(cut, { slices: [{ at: 0, duration: 24.001 }] }), /S5.*分片/);
  assert.throws(() => cutSlices(cut, { in: -1 }), /S5.*分片/);
});

test('同段可以在切点引用另一条本轮拍次，封面按分片寻址', () => {
  const slices = cutSlices({ id: 'S5', duration: 24 }, { slices: [
    { at: 0, duration: 20 }, { at: 7, duration: 4, take: 'v2-3' },
  ] });
  assert.equal(slices[1].take, 'v2-3');
  assert.equal(sourceFrame(slices, 20.5).at, 7.5);
  assert.equal(sourceFrame(slices, 20.5).slice.take, 'v2-3');
});
