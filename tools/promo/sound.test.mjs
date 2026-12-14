import assert from 'node:assert/strict';
import test from 'node:test';
import { narrationTimeline } from './narration.mjs';
import { cueEffects, scoreSilences } from './music.mjs';
import { beatmap, barSeconds, segments } from './common.mjs';

const synthetic = (bar, segment, dur) => narrationTimeline([
  { id: 'n1', segment, bar, say: 'One line.' },
], { n1: { say: 'One line.', dur } })[0];

test('起飞及翻滚的留白按视频标记判断', () => {
  assert.equal(synthetic(38.5, 'S4', 1.05).issue, '侵入电影动作留白');
  assert.equal(synthetic(42.5, 'S5', .2).issue, '侵入电影动作留白');
  assert.equal(synthetic(46, 'S5', 1).issue, '侵入电影动作留白');
  assert.equal(synthetic(48, 'S5', 1).issue, null);
  assert.equal(synthetic(103.5, 'S7:arcade', 1.01).issue, '超时');
});

test('冷开场、切场所、翻滚及两个高潮按段落或小节排列效果', () => {
  const cues = cueEffects(beatmap, segments);
  for (const segment of segments.filter(item => /^(C0|S6|Q|S7):/.test(item.id))) {
    assert.ok(cues.some(cue => cue.at === segment.start && ['impact', 'whoosh'].includes(cue.kind)), segment.id);
  }
  for (const bar of [...beatmap.cueBars.rolls, beatmap.cueBars.finaleRoll]) {
    assert.ok(cues.some(cue => cue.at === bar * barSeconds && cue.kind === 'roll'));
  }
  for (const bar of [beatmap.cueBars.liftoff, beatmap.cueBars.grandDrop]) {
    assert.ok(cues.some(cue => cue.at === bar * barSeconds && cue.kind === 'impact'));
    assert.ok(cues.some(cue => cue.at === bar * barSeconds && cue.kind === 'subdrop'));
  }
});

test('冷开场最后半秒与两次高潮前切断配乐及音效', () => {
  const [endCold, first, second] = scoreSilences(beatmap, segments);
  assert.deepEqual(endCold, [7.5, 8]);
  assert.deepEqual(first, [79.875, 80]);
  assert.deepEqual(second, [251.875, 252]);
});

test('昼夜切换的下沉低频对齐该段第二小节', () => {
  const night = segments.find(cut => cut.id === 'N');
  assert.ok(cueEffects(beatmap, segments).some(cue => cue.kind === 'subdrop' && cue.at === night.start + barSeconds));
});
