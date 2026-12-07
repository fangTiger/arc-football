import test from 'node:test';
import assert from 'node:assert/strict';
import { PATTERNS, buildSong, patternsFor } from '../src/minigames/beat/song.js';

test('五档节奏库包含十六分网格，L1 起保留第 1、3 拍', () => {
  for (const [level, patterns] of PATTERNS.entries()) {
    assert.ok(patterns.length >= 4);
    for (const { steps } of patterns) {
      assert.match(steps, /^[.xXh]{16}$/);
      const count = steps.replaceAll('.', '').length;
      if (level === 0) assert.ok(count >= 2 && count <= 3);
      else if (level === 4) assert.ok(count >= 10 && count <= 12);
      else assert.equal(count, 2 * (level + 1));
      assert.ok(steps[0] !== '.' && steps[8] !== '.');
    }
  }
});

test('L0 只在少数节奏型内预置一个至多 6 格的长按，其余是正拍单点', () => {
  let notes = 0, holds = 0;
  for (const { steps, holds: lengths } of PATTERNS[0]) {
    assert.match(steps, /^(?:[.xh]\.\.\.){4}$/);
    assert.ok(Object.keys(lengths).length <= 1);
    assert.ok(Object.values(lengths).every(length => length <= 6));
    notes += steps.replaceAll('.', '').length;
    holds += Object.keys(lengths).length;
  }
  assert.ok(holds > 0 && holds < PATTERNS[0].length / 2);
  assert.ok(holds / notes <= .25);
});

test('固定章节结构，铺垫后半段升一级且最后一小节加花', () => {
  for (const [chapter, intro] of [[1, 4], [2, 2], [3, 2]]) {
    const song = buildSong(chapter);
    assert.deepEqual(song.map(({ section }) => section), [
      ...Array(intro).fill('intro'), ...Array(8).fill('verse'), ...Array(4).fill('build'),
      ...Array(8).fill('drop'), ...Array(2).fill('outro'),
    ]);
    assert.deepEqual(song.slice(intro + 8, intro + 12).map(({ level }) => level), [1, 1, 2, 2]);
    const [normal] = patternsFor(song[intro + 11], 0);
    const [hard] = patternsFor(song[intro + 11], 1);
    assert.equal(normal.steps.replaceAll('.', '').length, 6);
    assert.equal(hard.steps.replaceAll('.', '').length, 8);
  }
});

test('L0 至 L2 的单点、双押和长按都从偶数格开始，预置长按长度为偶数', () => {
  for (const patterns of PATTERNS.slice(0, 3)) {
    for (const { steps, holds } of patterns) {
      assert.ok([...steps].every((type, step) => step % 2 === 0 || type === '.'), steps);
      assert.ok(Object.values(holds).every(length => length % 2 === 0), steps);
    }
  }
});
