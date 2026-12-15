import { SCORES } from './scores.js';

const bells = [60, 58, 56, 55, 53, 51];
// 威斯敏斯特正点使用后四句，移调到 C 大调。
const westminster = [
  [60, 64, 62, 55], [60, 62, 64, 60], [64, 60, 62, 55], [55, 62, 64, 60],
];

// 与颂歌共享合成器和发声预算，滚动调度避免整首曲子预占声部。
export function clockScore(event) {
  const notes = [];
  let at = 0;
  function bell(pitch, spacing, duration = 1.6) {
    notes.push({ at, instrument: 'churchBell', pitch, duration, volume: .22 });
    at += spacing;
  }
  if (event.type === 'ring') {
    for (const row of event.rows) for (const index of row) bell(bells[index], .19, .96);
  }
  if (event.type === 'new-year') {
    for (const phrase of westminster) {
      phrase.forEach((note, i) => bell(note, i === 3 ? 1.08 : .36));
    }
  }
  if (event.type === 'christmas' || event.type === 'new-year') {
    for (let i = 0; i < 12; i++) bell(event.type === 'new-year' ? 48 : 43, .82);
  }
  if (event.type === 'christmas') {
    at += .8;
    for (const bar of SCORES.silentNight.bars) {
      for (const [pitch, length] of bar.notes) {
        if (pitch != null) notes.push({ at, instrument: 'musicBox', pitch: pitch + 12, volume: .19,
          duration: Math.max(.18, length * .135 * .93) });
        at += length * .135;
      }
    }
  }
  return notes;
}
