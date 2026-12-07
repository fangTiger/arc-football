import { BPM } from './chart.js';

export const BAR = 4 * 60 / BPM;
const CHORDS = Object.freeze([
  Object.freeze({ name: 'Am', pitches: Object.freeze([57, 60, 64, 69]) }),
  Object.freeze({ name: 'F', pitches: Object.freeze([53, 57, 60, 65]) }),
  Object.freeze({ name: 'C', pitches: Object.freeze([60, 64, 67, 72]) }),
  Object.freeze({ name: 'G', pitches: Object.freeze([55, 59, 62, 67]) }),
]);
const PHRASE = BAR * CHORDS.length;
const DRUMS = ['kick', 'snare', 'hihat'];

export function chordAt(time) {
  return CHORDS[Math.floor(Math.max(0, time) / BAR) % CHORDS.length];
}

export function lanePitch(lane, time) {
  return chordAt(time).pitches[lane];
}

export function layersAt(time, totalSeconds) {
  if (time < PHRASE) return new Set(['hihat', 'bass']);
  if (time >= totalSeconds - PHRASE) return new Set([...DRUMS, 'chords']);
  return new Set([...DRUMS, 'bass', 'chords']);
}

export function midiToHz(n) {
  return 440 * 2 ** ((n - 69) / 12);
}
