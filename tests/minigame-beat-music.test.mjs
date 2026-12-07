import test from 'node:test';
import assert from 'node:assert/strict';
import { chordAt, lanePitch, layersAt, midiToHz } from '../src/minigames/beat/music.js';

test('Am–F–C–G 每小节换和弦，四小节后完整循环', () => {
  assert.deepEqual([0, 1.999, 2, 4, 6, 7.999, 8, 10].map(time => chordAt(time).name),
    ['Am', 'Am', 'F', 'C', 'G', 'G', 'Am', 'F']);
});

test('四轨分别取根、三、五和高八度，MIDI 音高可换算到赫兹', () => {
  for (const t of [0, 2, 4, 6]) {
    const pitches = [0, 1, 2, 3].map(lane => lanePitch(lane, t));
    assert.ok(pitches.every((pitch, i) => Number.isInteger(pitch) && (!i || pitch > pitches[i - 1])));
    assert.equal(pitches[3] - pitches[0], 12);
  }
  assert.deepEqual([0, 1, 2, 3].map(lane => lanePitch(lane, 0)), [57, 60, 64, 69]);
  assert.equal(midiToHz(69), 440);
  assert.equal(midiToHz(81), 880);
});

test('前奏仅踩镲和贝斯，主段全开，最后四小节保留鼓组和和弦', () => {
  assert.deepEqual(layersAt(0, 90), new Set(['hihat', 'bass']));
  assert.deepEqual(layersAt(7.999, 90), new Set(['hihat', 'bass']));
  assert.deepEqual(layersAt(8, 90), new Set(['kick', 'snare', 'hihat', 'bass', 'chords']));
  assert.deepEqual(layersAt(81.999, 90), layersAt(8, 90));
  assert.deepEqual(layersAt(82, 90), new Set(['kick', 'snare', 'hihat', 'chords']));
});
