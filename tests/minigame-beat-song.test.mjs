import test from 'node:test';
import assert from 'node:assert/strict';
import { PATTERNS, buildSong, melodyAt, patternsFor } from '../src/minigames/beat/song.js';

test('五档节奏库包含十六分网格，L1 起保留第 1、3 拍', () => {
  for (const [level, patterns] of PATTERNS.entries()) {
    assert.ok(patterns.length >= 4);
    for (const { steps } of patterns) {
      assert.match(steps, /^[.xXh]{16}$/);
      const count = steps.replaceAll('.', '').length;
      assert.ok(level === 4 ? count >= 10 && count <= 12 : count === 2 * (level + 1));
      if (level) assert.ok(steps[0] !== '.' && steps[8] !== '.');
    }
  }
});

test('段落按四小节边界收束，铺垫最后一小节加花，旋律八小节循环', () => {
  const song = buildSong(32);
  assert.deepEqual(song.filter(({ bar }) => bar % 4 === 0).map(({ section }) => section),
    ['intro', 'verse', 'verse', 'build', 'drop', 'drop', 'verse', 'outro']);
  assert.deepEqual(song.slice(12, 16).map(({ level }) => level), [2, 2, 3, 3]);
  const [normal] = patternsFor(song[15], 0, false);
  const [hard] = patternsFor(song[15], 1, false);
  assert.equal(normal.steps.replaceAll('.', '').length, 8);
  assert.match(hard.steps.slice(-8), /^[xX]{8}$/);
  for (let step = 0; step < 128; step++) {
    assert.ok(Number.isInteger(melodyAt(step)));
    assert.equal(melodyAt(step), melodyAt(step + 128));
  }
});
