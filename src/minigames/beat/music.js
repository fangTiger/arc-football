import { BAR, SECTIONS } from './song.js';

export { BAR } from './song.js';

const CHORDS = [
  { name: 'Am', pitches: [57, 60, 64, 69] },
  { name: 'F', pitches: [53, 57, 60, 65] },
  { name: 'C', pitches: [60, 64, 67, 72] },
  { name: 'G', pitches: [55, 59, 62, 67] },
];

export function chordAt(time) {
  const bar = Math.floor(Math.max(0, time) / BAR + 1e-10);
  return CHORDS[bar % CHORDS.length];
}

export function sectionAt(time, sections) {
  return sections.find(({ start, end }) => time >= start - 1e-9 && time < end - 1e-9);
}

const clamp = n => Math.max(0, Math.min(1, n));

export function layersAt(time, sections) {
  const { intro, verse, build, drop, outro } = SECTIONS;
  const segment = sectionAt(time, sections);
  const section = segment?.section;
  const bar = segment ? Math.max(0, (time - segment.start) / BAR) : 0;
  const fade = section === outro;
  return {
    section,
    chords: fade ? clamp((4 - bar) / 2) : 1,
    hihat: fade ? clamp(3 - bar) : 1,
    kick: fade ? clamp(1 - bar) : section === intro ? 0 : 1,
    bass: fade ? clamp(2 - bar) : section === intro ? 0 : 1,
    snare: section === verse || section === drop,
    roll: section === build ? bar < 2 ? 8 : bar < 2.5 ? 4 : bar < 3 ? 2 : 1 : 0,
    noise: section === build ? .04 + bar * .026 : 0,
    duck: section === drop,
    arp: section === drop,
    cutoff: section === intro ? 800 : section === build ? 800 * 7 ** (bar / 4) : 5600,
  };
}

export function midiToHz(n) {
  return 440 * 2 ** ((n - 69) / 12);
}
