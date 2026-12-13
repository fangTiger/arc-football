import { BEAT, CENTER_LANE } from './chart.js';

export const WINDOWS = Object.freeze({ perfect: 0.06, great: 0.11, good: 0.16 });
export const BASE = Object.freeze({ perfect: 300, great: 200, good: 100 });
export const KEYMAP = Object.freeze({
  KeyD: 0, KeyF: 1, Space: CENTER_LANE, KeyJ: 3, KeyK: 4,
  ArrowLeft: 0, ArrowDown: 1, ArrowUp: 3, ArrowRight: 4,
});

export const APPROACH = Object.freeze({ easy: 3.0, normal: 2.6, hard: 2.0 });
// 长按尾部按已按住比例结算：达到 80% 判 Perfect，60%–80% 判 Great。
export const HOLD_TAIL = Object.freeze({ perfect: 0.8, great: 0.6 });
const CALIBRATION_LIMIT = 0.25;
const clampCalibration = seconds => Math.max(-CALIBRATION_LIMIT, Math.min(CALIBRATION_LIMIT, seconds));
let calibration = 0;

export function laneForKey({ code, key }) {
  if (Object.hasOwn(KEYMAP, code)) return KEYMAP[code];
  if (key === ' ') return KEYMAP.Space;
  const fallback = key?.length === 1 ? 'Key' + key.toUpperCase() : key;
  return Object.hasOwn(KEYMAP, fallback) ? KEYMAP[fallback] : undefined;
}

export function createJudge(chart) {
  let notes = [];
  let total = 0;
  function append(batch) {
    notes.push(...batch.map(note => ({ ...note, state: 'pending' })));
    notes.sort((a, b) => a.t - b.t || a.id - b.id);
    total += batch.length + batch.filter(note => note.hold > 0).length;
  }
  append(chart.notes);
  const counts = { perfect: 0, great: 0, good: 0, miss: 0 };
  let score = 0, combo = 0, maxCombo = 0, baseEarned = 0, judged = 0;
  let ticks = 0;
  const isOver = () => judged === total;

  function addScore(note, base) {
    const multiplier = Math.min(4, 1 + Math.floor(combo / 20));
    score += base * multiplier * (note.whale ? 2 : 1);
  }

  function record(note, grade, delta, keepCombo = false) {
    const base = BASE[grade] ?? 0;
    addScore(note, base);
    baseEarned += base;
    counts[grade]++;
    judged++;

    // Miss 不再清零，连击减半，降低一次失误的挫败感。
    if (!keepCombo) combo = grade === 'miss' ? Math.floor(combo / 2) : combo + 1;
    maxCombo = Math.max(maxCombo, combo);
    return { grade, noteId: note.id, delta, score, combo, whale: note.whale };
  }

  function recordTick(note) {
    addScore(note, 50);
    ticks++;
    note.nextTick++;
    maxCombo = Math.max(maxCombo, ++combo);
    return { grade: 'tick', noteId: note.id, score, combo, whale: note.whale };
  }

  function holdTicks(note, time) {
    const due = [];
    const end = Math.min(time, note.t + note.hold);
    for (let i = note.nextTick; note.t + i * BEAT / 2 <= end; i++) {
      due.push({ note, deadline: note.t + i * BEAT / 2, isTick: true });
    }
    return due;
  }

  function finishHold(note, time) {
    note.state = 'done';
    const end = note.t + note.hold;
    const ratio = (Math.min(time, end) - note.t) / note.hold;
    const grade = ratio >= HOLD_TAIL.perfect ? 'perfect' : ratio >= HOLD_TAIL.great ? 'great' : 'miss';
    return record(note, grade, time - end);
  }

  return {
    append,
    press(lane, time) {
      if (isOver()) return;
      const note = notes.find(note => note.lane === lane && note.state === 'pending'
        && time >= note.t - WINDOWS.good && time <= note.t + WINDOWS.good);
      if (!note) return;

      // 用窗口端点比较，避免先做减法时的舍入误差影响边界判定。
      const grade = Object.keys(WINDOWS).find(grade =>
        time >= note.t - WINDOWS[grade] && time <= note.t + WINDOWS[grade]);
      note.state = note.hold > 0 ? 'held' : 'done';
      note.nextTick = 1;
      return record(note, grade, time - note.t);
    },

    release(lane, time) {
      if (isOver()) return;
      const note = notes.find(note => note.lane === lane && note.state === 'held');
      if (!note) return;
      const pending = holdTicks(note, time).map(() => recordTick(note));
      const tail = finishHold(note, time);
      return pending.length ? { ...tail, pending } : tail;
    },

    tick(time) {
      if (isOver()) return [];
      const due = [];
      for (const note of notes) {
        if (note.state === 'held') {
          due.push(...holdTicks(note, time));
          if (time >= note.t + note.hold) due.push({ note, deadline: note.t + note.hold });
        } else if (note.state === 'pending' && time > note.t + WINDOWS.good) {
          due.push({ note, deadline: note.t + WINDOWS.good });
        }
      }
      due.sort((a, b) => a.deadline - b.deadline);

      const results = [];
      for (const { note, deadline, isTick } of due) {
        if (isTick) {
          results.push(recordTick(note));
        } else if (note.state === 'held') {
          results.push(finishHold(note, deadline));
        } else {
          note.state = 'done';
          results.push(record(note, 'miss', time - note.t));
          // 头部漏按时，长按已无法成立，尾部一并结算；同一个音符只减半一次连击。
          if (note.hold > 0) results.push(record(note, 'miss', time - note.t - note.hold, true));
        }
      }
      notes = notes.filter(note => note.state !== 'done');
      return results;
    },

    result({ playedOnly = false } = {}) {
      const count = playedOnly ? judged : total;
      const accuracy = count === 0 ? 0 : baseEarned / (BASE.perfect * count);
      const grade = accuracy >= 0.95 ? 'S' : accuracy >= 0.85 ? 'A' : accuracy >= 0.70 ? 'B' : 'C';
      return { score, maxCombo, counts: { ...counts }, accuracy, grade, total: count, ticks };
    },

    get score() { return score; },
    get combo() { return combo; },
    get maxCombo() { return maxCombo; },
    get over() { return isOver(); },
  };
}

export function calibrate(taps, beats) {
  const timeline = beats.filter(Number.isFinite).sort((a, b) => a - b);
  const samples = [];
  for (const tap of taps) {
    if (!Number.isFinite(tap)) continue;
    let closest = Infinity;
    for (const beat of timeline) {
      const delta = tap - beat;
      if (Math.abs(delta) < Math.abs(closest)) closest = delta;
    }
    if (Math.abs(closest) <= CALIBRATION_LIMIT) samples.push(closest);
  }
  if (samples.length < 4) return null;

  samples.sort((a, b) => a - b);
  const middle = Math.floor(samples.length / 2);
  const median = samples.length % 2 ? samples[middle] : (samples[middle - 1] + samples[middle]) / 2;
  return clampCalibration(median);
}

export function getCalibration() {
  return calibration;
}

export function setCalibration(seconds) {
  if (Number.isFinite(seconds)) calibration = clampCalibration(seconds);
}
