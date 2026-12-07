export const BPM = 128;
export const BEAT = 60 / BPM;
export const GRID = BEAT / 4;
export const BAR = 4 * BEAT;
export const LEAD_IN = 2;
export const SECTIONS = Object.freeze({
  intro: 'intro', verse: 'verse', build: 'build', drop: 'drop', outro: 'outro',
});

// x 是单音，X 是可双押的强拍，h 是长按起点。holds 以十六分格记录期望长度。
function pattern(positions, doubles = [], holds = {}) {
  const steps = Array.from({ length: 16 }, (_, step) => {
    if (!positions.includes(step)) return '.';
    if (holds[step]) return 'h';
    return doubles.includes(step) ? 'X' : 'x';
  }).join('');
  return { steps, holds };
}

const quarters = [0, 4, 8, 12];
const eighths = [0, 2, 4, 6, 8, 10, 12, 14];
export const PATTERNS = [
  [
    pattern([0, 8], [], { 0: 7, 8: 7 }),
    pattern([0, 8], [], { 0: 6, 8: 7 }),
    pattern([0, 8], [], { 0: 7, 8: 6 }),
    pattern([0, 8], [], { 0: 6, 8: 6 }),
  ],
  [
    pattern(quarters, [0]), pattern(quarters, [8]), pattern(quarters, [4]), pattern(quarters, [12]),
    pattern([0, 5, 8, 12], [8], { 0: 4 }),
    pattern([0, 3, 8, 12], [0], { 3: 4 }),
    pattern([0, 4, 8, 13], [0], { 8: 4 }),
    pattern([0, 4, 8, 11], [8], { 11: 4 }),
  ],
  [
    pattern([0, 2, 4, 8, 11, 12], [0, 8]),
    pattern([0, 4, 6, 8, 12, 14], [0, 8]),
    pattern([0, 3, 4, 8, 10, 12], [0, 8]),
    pattern([0, 4, 7, 8, 12, 15], [0, 8]),
    pattern([0, 5, 6, 8, 12, 14], [8], { 0: 4 }),
    pattern([0, 3, 8, 10, 12, 14], [0, 8], { 3: 4 }),
    pattern([0, 1, 2, 8, 12, 14], [0, 8], { 2: 5 }),
    pattern([0, 2, 4, 8, 13, 15], [0], { 8: 4 }),
    pattern([0, 2, 4, 6, 8, 13], [0], { 8: 4 }),
    pattern([0, 2, 4, 6, 8, 11], [0, 8], { 11: 4 }),
  ],
  [
    pattern(eighths, [0, 8]),
    pattern([0, 2, 4, 7, 8, 10, 12, 15], [0, 8]),
    pattern([0, 1, 4, 6, 8, 9, 12, 14], [0, 8]),
    pattern([0, 3, 4, 6, 8, 11, 12, 14], [0, 8]),
    pattern([0, 5, 6, 7, 8, 10, 12, 14], [8], { 0: 4 }),
    pattern([0, 3, 8, 9, 10, 12, 13, 14], [0, 8], { 3: 4 }),
    pattern([0, 2, 3, 8, 9, 10, 12, 14], [0, 8], { 3: 4 }),
    pattern([0, 1, 2, 3, 8, 10, 12, 14], [0, 8], { 3: 4 }),
    pattern([0, 2, 4, 6, 8, 13, 14, 15], [0], { 8: 4 }),
    pattern([0, 2, 4, 6, 8, 9, 14, 15], [0, 8], { 9: 4 }),
    pattern([0, 2, 4, 6, 8, 9, 10, 15], [0, 8], { 10: 4 }),
    pattern([0, 2, 4, 6, 8, 9, 10, 11], [0, 8], { 11: 4 }),
  ],
  [
    pattern([0, 1, 2, 4, 6, 8, 9, 10, 12, 14], [0, 4, 8, 12]),
    pattern([0, 2, 3, 4, 6, 8, 10, 11, 12, 14], [0, 4, 8, 12]),
    pattern([0, 2, 4, 5, 6, 8, 10, 12, 13, 14], [0, 4, 8, 12]),
    pattern([0, 2, 4, 6, 7, 8, 10, 12, 14, 15], [0, 4, 8, 12]),
  ],
];

const BUILD_FILL = {
  2: pattern([0, 4, 8, 10, 12, 14], [0, 8]),
  3: PATTERNS[3][0],
  4: pattern([0, 2, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15], [0, 4, 8, 12]),
};

// 稀疏数据优先用第一拍长音，结束后接切分音，保留第 1、3 拍。
const HOLD_PATTERN = pattern([0, 7, 8, 12], [], { 0: 6 });

export function buildSong(chapter = 1) {
  const { intro, verse, build, drop, outro } = SECTIONS;
  const introBars = chapter === 1 ? 4 : 2;
  return Array.from({ length: introBars + 22 }, (_, bar) => {
    const offset = bar - introBars;
    if (offset < 0) return { bar, section: intro, level: 1 };
    if (offset < 8) return { bar, section: verse, level: 1 };
    if (offset < 12) return { bar, section: build, level: offset < 10 ? 1 : 2, fill: offset === 11 };
    if (offset < 20) return { bar, section: drop, level: 2 };
    return { bar, section: outro, level: 1 };
  });
}

export function chapterStartBar(chapter) {
  return chapter === 1 ? 0 : 26 + (chapter - 2) * 24;
}

export function patternsFor(bar, shift, preferHolds) {
  const level = Math.max(0, Math.min(4, bar.level + shift));
  if (preferHolds) {
    if (level === 1) return [HOLD_PATTERN];
    const sustained = PATTERNS[level].filter(({ holds }) => Object.keys(holds).length);
    if (sustained.length) return sustained;
  }
  if (bar.fill && BUILD_FILL[level]) return [BUILD_FILL[level]];
  return PATTERNS[level];
}

const MELODY = [
  [69, 72, 76, 74, 72, 69, 67, 69],
  [69, 72, 77, 76, 72, 69, 67, 65],
  [67, 72, 76, 79, 76, 74, 72, 76],
  [74, 71, 67, 69, 71, 74, 76, 71],
  [72, 76, 81, 79, 76, 72, 74, 76],
  [77, 76, 72, 69, 72, 74, 72, 69],
  [67, 72, 76, 74, 76, 79, 81, 79],
  [74, 76, 79, 74, 71, 74, 71, 67],
];

export function melodyAt(step) {
  return MELODY[Math.floor(step / 16) % MELODY.length][Math.floor(step % 16 / 2)];
}
