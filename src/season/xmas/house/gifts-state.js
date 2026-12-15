import { seasonPhase } from '../../calendar.js';
import { SCORES } from '../audio/scores.js';
import { morningReady, packingTree } from './state.js';

export const yearSpot = [0, 1.22, .64];
export const cylinders = ['tannenbaum', 'deckTheHalls', 'silentNight', 'weWishYou', 'hollyAndIvy'];
export const showPaper = s => s.morning.presents.length > 0;

export function giftTag(s, id, language) {
  const name = s.stockings[id % s.stockings.length]?.name;
  return language === 'zh' ? '给' + (name || '你') : 'For ' + (name || 'you');
}

export function openGift(s, id, date) {
  if (!morningReady(s) || seasonPhase(date) === 'off' || ![0, 1, 2].includes(id) || s.morning.presents.includes(id)) return false;
  s.morning.presents.push(id);
  if (id === 0) s.keepsakes.globe = true;
  if (id === 1) s.keepsakes.musicBox = true;
  return true;
}

export function hangYear(s, date) {
  if (!morningReady(s) || seasonPhase(date) === 'off' || s.takenDownAt || packingTree(s) || !s.morning.presents.includes(2) || s.morning.yearAt) return false;
  s.morning.yearAt = +date;
  return true;
}

// 保留原寻物路线的第一处藏点，避开普通挂钩。
export function pickleSpot() {
  const index = 8;
  const y = .66 + .094 * index, angle = (index % 5 - 2) * .22;
  const r = .76 * (1 - y / 2.33) ** .78 + .13;
  return [r * Math.sin(angle), y, r * Math.cos(angle)];
}

export const warmth = distance => Math.max(0, 1 - distance);

export function findPickle(s, date) {
  if (!morningReady(s) || seasonPhase(date) === 'off' || s.takenDownAt || packingTree(s) || s.morning.pickleAt) return false;
  s.morning.pickleAt = +date;
  return true;
}

export const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// 不预排整首曲子，每帧按当前角速度推进十六分音符，松手后减速直至停住。
export function createMovement(id) {
  const notes = SCORES[id].bars.flatMap(bar => bar.notes);
  let speed = 0, index = 0, left = 0, phase = 0;
  return {
    get speed() { return speed; },
    get phase() { return phase; },
    turn(delta, seconds) {
      const rate = Math.min(2.2, Math.abs(delta) / Math.max(seconds, .008) / 6);
      speed += (rate - speed) * .34;
    },
    advance(dt, play) {
      if (!speed) return;
      phase += dt * speed;
      left -= dt * speed * 8;
      while (left <= 0) {
        const [pitch, ticks] = notes[index];
        if (pitch != null) play(pitch);
        left += ticks;
        index = (index + 1) % notes.length;
      }
      speed = Math.max(0, speed - dt * (.12 + speed * .29));
    },
  };
}
