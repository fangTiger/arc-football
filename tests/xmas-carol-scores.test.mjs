import assert from 'node:assert/strict';
import test from 'node:test';

import { SCORES, playlistForPhase } from '../src/season/xmas/audio/scores.js';

test('节日曲库覆盖白名单曲目并提供可循环的记谱小节', () => {
  for (const id of [
    'jingleBells', 'deckTheHalls', 'weWishYou', 'tannenbaum', 'silentNight', 'godRest',
    'wenceslas', 'hollyAndIvy', 'leiseRieselt', 'twelveDays', 'auldLangSyne', 'weThreeKings',
  ]) assert.ok(Object.hasOwn(SCORES, id), id);

  for (const { title, tonic, bars } of Object.values(SCORES)) {
    assert.ok(tonic >= 48 && tonic <= 71, title);
    assert.ok(bars.length >= 4, title);
    for (const { ticks, notes } of bars) {
      assert.ok([8, 12, 16].includes(ticks), title);
      assert.equal(notes.reduce((sum, [, length]) => sum + length, 0), ticks, title);
      for (const note of notes) {
        assert.equal(note.length, 2, title);
        const [pitch, length] = note;
        assert.ok(Number.isInteger(length) && length > 0, title);
        assert.ok(pitch === null || (Number.isInteger(pitch) && pitch >= 55 && pitch <= 84), title);
      }
    }
  }
});

test('按阶段选择首曲，而且跨阶段轮播仍只使用曲库', () => {
  for (const [phase, first] of [
    ['advent', 'tannenbaum'], ['christmasEve', 'silentNight'], ['christmas', 'weWishYou'],
    ['boxing-day', 'wenceslas'], ['twelve-days', 'twelveDays'], ['new-year', 'auldLangSyne'],
    ['epiphany', 'weThreeKings'], ['未知', 'tannenbaum'],
  ]) {
    const list = playlistForPhase(phase);
    assert.equal(list[0], first, phase);
    assert.ok(list.length > 1 && list.every(id => Object.hasOwn(SCORES, id)), phase);
  }
});

test('曲库保留早期谱本的可辨识乐句与 Austin 版的转调色彩', () => {
  assert.deepEqual(SCORES.hollyAndIvy.bars[0].notes, [[67, 2], [67, 2], [67, 4], [76, 4]]);
  assert.deepEqual(SCORES.leiseRieselt.bars[0].notes, [[71, 4], [71, 2], [69, 2], [71, 2], [69, 2]]);
  assert.deepEqual(SCORES.twelveDays.bars[2].notes, [[72, 8], [74, 2], [71, 6]]);
  assert.deepEqual(SCORES.twelveDays.bars[3].notes, [[72, 16]]);
});
