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

test('固定章节结构，铺垫后半段升一级且最后一小节加花，旋律八小节循环', () => {
  for (const [chapter, intro] of [[1, 4], [2, 2], [3, 2]]) {
    const song = buildSong(chapter);
    assert.deepEqual(song.map(({ section }) => section), [
      ...Array(intro).fill('intro'), ...Array(8).fill('verse'), ...Array(4).fill('build'),
      ...Array(8).fill('drop'), ...Array(2).fill('outro'),
    ]);
    assert.deepEqual(song.slice(intro + 8, intro + 12).map(({ level }) => level), [1, 1, 2, 2]);
    const [normal] = patternsFor(song[intro + 11], 0, false);
    const [hard] = patternsFor(song[intro + 11], 1, false);
    assert.equal(normal.steps.replaceAll('.', '').length, 6);
    assert.equal(hard.steps.replaceAll('.', '').length, 8);
  }
  for (let step = 0; step < 128; step++) {
    assert.ok(Number.isInteger(melodyAt(step)));
    assert.equal(melodyAt(step), melodyAt(step + 128));
  }
});
