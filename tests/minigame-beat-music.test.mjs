import test from 'node:test';
import assert from 'node:assert/strict';
import * as chart from '../src/minigames/beat/chart.js';
import { BAR, chordAt, lanePitch, layersAt, midiToHz } from '../src/minigames/beat/music.js';

test('Am–F–C–G 每小节换和弦，四小节后完整循环', () => {
  assert.deepEqual([0, BAR - .001, BAR, 2 * BAR, 3 * BAR, 4 * BAR - .001, 4 * BAR, 5 * BAR].map(time => chordAt(time).name),
    ['Am', 'Am', 'F', 'C', 'G', 'G', 'Am', 'F']);
  assert.equal(chordAt(29 * BAR).name, 'F');
  assert.equal(chordAt(39 * BAR).name, 'G');
});

test('中央轨取贝斯根音，其余四轨从低到高取和弦音，MIDI 音高可换算到赫兹', () => {
  for (const t of [0, BAR, 2 * BAR, 3 * BAR]) {
    const pitches = [0, 1, 3, 4].map(lane => lanePitch(lane, t));
    assert.ok(pitches.every((pitch, i) => Number.isInteger(pitch) && (!i || pitch > pitches[i - 1])));
    assert.equal(pitches[3] - pitches[0], 12);
    assert.equal(lanePitch(2, t), pitches[0] - 24);
  }
  assert.deepEqual([0, 1, 3, 4].map(lane => lanePitch(lane, 0)), [57, 60, 64, 69]);
  assert.equal(midiToHz(69), 440);
  assert.equal(midiToHz(81), 880);
});

test('前奏仅踩镲和贝斯，主段全开，最后四小节保留鼓组和和弦', () => {
  const length = 57;
  const first = chart.GRID_START;
  const phrase = 4 * BAR;
  const outro = length - phrase;
  assert.deepEqual(layersAt(first, length), new Set(['hihat', 'bass']));
  assert.deepEqual(layersAt(first + phrase - .001, length), new Set(['hihat', 'bass']));
  assert.deepEqual(layersAt(first + phrase, length), new Set(['kick', 'snare', 'hihat', 'bass', 'chords']));
  assert.deepEqual(layersAt(outro - .001, length), layersAt(first + phrase, length));
  assert.deepEqual(layersAt(outro, length), new Set(['kick', 'snare', 'hihat', 'chords']));
});

test('中央轨在小节线上触发重音和新和弦根音，尾奏淡出后可重开', async t => {
  const { createBeatAudio } = await import('../src/minigames/beat/audio.js');
  const previous = globalThis.AudioContext;
  const gains = [];
  const notes = [];
  const clock = {
    currentTime: 8.75,
    state: 'suspended',
    sampleRate: 1,
    destination: {},
    close: async () => {},
    createBuffer: () => ({ getChannelData: () => new Float32Array(1) }),
    createOscillator() {
      return {
        connect() {}, disconnect() {}, start() {}, stop() {},
        frequency: {
          setValueAtTime: value => notes.push(value),
          exponentialRampToValueAtTime() {},
        },
      };
    },
    createGain() {
      const events = [];
      gains.push(events);
      return {
        connect() {}, disconnect() {},
        gain: {
          cancelScheduledValues: at => events.push(['cancel', at]),
          setValueAtTime: (value, at) => events.push(['set', value, at]),
          linearRampToValueAtTime: (value, at) => events.push(['ramp', value, at]),
          exponentialRampToValueAtTime() {},
        },
      };
    },
  };
  globalThis.AudioContext = function () { return clock; };
  t.after(() => { globalThis.AudioContext = previous; });
  const signal = new AbortController().signal;
  const audio = createBeatAudio({ signal, muted: () => false, onMute: () => {} });
  t.after(() => audio.dispose());

  const startAt = 2.5;
  const end = startAt + chart.GRID_START + 3 * BAR;
  audio.start(startAt, 57);
  const [master, accompaniment] = gains;
  audio.hit(2, 18 * chart.GRID, false, true);
  assert.deepEqual(notes, [118, midiToHz(53 - 24)]);
  assert.equal(audio.fadeOutBar(), end);
  assert.deepEqual(master, []);
  assert.deepEqual(accompaniment.slice(-2), [['set', 1, 8.75], ['ramp', 0, end]]);
  clock.currentTime = end;
  audio.start(clock.currentTime, 57);
  assert.deepEqual(accompaniment.slice(-2), [['cancel', end], ['set', 1, end]]);
});
