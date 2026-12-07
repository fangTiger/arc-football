import { BEAT, CENTER_LANE, GRID_START } from './chart.js';

export const BAR = 4 * BEAT;
const CHORDS = Object.freeze([
  Object.freeze({ name: 'Am', pitches: Object.freeze([57, 60, 64, 69]) }),
  Object.freeze({ name: 'F', pitches: Object.freeze([53, 57, 60, 65]) }),
  Object.freeze({ name: 'C', pitches: Object.freeze([60, 64, 67, 72]) }),
  Object.freeze({ name: 'G', pitches: Object.freeze([55, 59, 62, 67]) }),
]);
const PHRASE = BAR * CHORDS.length;
const DRUMS = ['kick', 'snare', 'hihat'];

export function chordAt(time) {
  const elapsed = Math.max(0, time);
  const nearest = Math.round(elapsed / BAR);
  // 直接比较小节边界，避免除法向下舍入到上一小节。
  const bar = elapsed < nearest * BAR ? nearest - 1 : nearest;
  return CHORDS[bar % CHORDS.length];
}

export function lanePitch(lane, time) {
  const { pitches } = chordAt(time);
  if (lane === CENTER_LANE) return pitches[0] - 24;
  return pitches[lane < CENTER_LANE ? lane : lane - 1];
}

export function layersAt(time, totalSeconds) {
  if (time < GRID_START + PHRASE) return new Set(['hihat', 'bass']);
  if (time >= totalSeconds - PHRASE) return new Set([...DRUMS, 'chords']);
  return new Set([...DRUMS, 'bass', 'chords']);
}

export function midiToHz(n) {
  return 440 * 2 ** ((n - 69) / 12);
}
