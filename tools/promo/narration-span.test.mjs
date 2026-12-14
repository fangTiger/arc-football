import assert from 'node:assert/strict';
import test from 'node:test';
import { narrationTimeline } from './narration.mjs';

test('确有配套镜头的导览与电视模式共享四秒旁白窗口', () => {
  const line = { id: 'n1', segment: 'T:tour', through: 'T:tv', bar: 124, say: 'Take the tour. TV mode goes big.' };
  const [cue] = narrationTimeline([line], { n1: { say: line.say, dur: 3.25 } });
  assert.equal(cue.end, 251.25);
  assert.equal(cue.issue, null);
});

test('拒绝旁白借相邻内容的段落越过排定镜头', () => {
  const line = { id: 'n1', segment: 'T:tour', through: 'S10', bar: 124, say: 'Take the tour.' };
  assert.throws(() => narrationTimeline([line], {}), /旁白跨段无效/);
});
