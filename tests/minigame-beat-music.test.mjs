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

test('尾奏按音频时钟淡出到小节边界，重开会恢复伴奏音量', async t => {
  const { createBeatAudio } = await import('../src/minigames/beat/audio.js');
  const previous = globalThis.AudioContext;
  const gains = [];
  const clock = {
    currentTime: 8.75,
    state: 'suspended',
    sampleRate: 1,
    destination: {},
    close: async () => {},
    createBuffer: () => ({ getChannelData: () => new Float32Array(1) }),
    createGain() {
      const events = [];
      gains.push(events);
      return {
        connect() {}, disconnect() {},
        gain: {
          cancelScheduledValues: at => events.push(['cancel', at]),
          setValueAtTime: (value, at) => events.push(['set', value, at]),
          linearRampToValueAtTime: (value, at) => events.push(['ramp', value, at]),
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
  audio.start(startAt, 90);
  const [master, accompaniment] = gains;
  assert.equal(audio.fadeOutBar(), 10.5);
  assert.deepEqual(master, []);
  assert.deepEqual(accompaniment.slice(-2), [['set', 1, 8.75], ['ramp', 0, 10.5]]);
  clock.currentTime = 10.5;
  audio.start(clock.currentTime, 90);
  assert.deepEqual(accompaniment.slice(-2), [['cancel', 10.5], ['set', 1, 10.5]]);
});
