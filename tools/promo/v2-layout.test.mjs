import assert from 'node:assert/strict';
import test from 'node:test';
import { barSeconds, beatmap, duration, segments } from './common.mjs';
import { labelLayout, matteWindow, subtitleY } from './overlay-layout.mjs';

const cut = id => segments.find(seg => seg.id === id);
const endAt = beatmap.endCardBar * barSeconds;

test('冷开场四个两秒镜头后接开场，全片 270 秒', () => {
  assert.equal(duration, 270);
  assert.deepEqual(segments.slice(0, 4).map(({ start, duration }) => [start, duration]), [[0, 2], [2, 2], [4, 2], [6, 2]]);
  assert.equal(cut('C0:mint').blackTail, .5);
  assert.equal(cut('S1').start, 8);
  assert.equal(endAt, 258);
});

test('连续冷开场共享遮幅边界，场所和数据面板保留全画幅', () => {
  assert.deepEqual(matteWindow(cut('C0:beam'), segments, endAt), { start: -2, end: 6 });
  assert.deepEqual(matteWindow(cut('S5'), segments, endAt), { start: 0, end: 24 });
  assert.deepEqual(matteWindow(cut('S10'), segments, endAt), { start: 0, end: 6.5 });
  assert.equal(matteWindow(cut('S6:mint'), segments, endAt), null);
  assert.equal(matteWindow(cut('S9:venue'), segments, endAt), null);
});

test('地址面板标签提早收起，字幕避开黑边与结束卡署名', () => {
  assert.equal(labelLayout('S9:search', 6, 2).until, 2);
  assert.equal(labelLayout('C0:beam', 2, 2), null);
  assert.equal(labelLayout('S10', 16, 2), null);
  assert.ok(subtitleY('S5', 81, endAt) + 100 <= 942);
  assert.ok(subtitleY('S10', 258, endAt) + 100 + 24 <= 980);
  assert.ok(subtitleY('S7:after', 193, endAt) + 100 <= 870);
});
