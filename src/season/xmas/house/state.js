import { localShow } from '../clock-rules.js';
import { adventDoor, localDay, seasonPhase } from '../../calendar.js';

// 城市窗里的小树和屋内灯串共用一套玻璃灯色。
const strands = {
  warm: ['#ffe3b0'],
  vintage: ['#ff6041', '#62e2c1', '#ffce48', '#78abff', '#ff8b59'],
  bubble: ['#7fefdc', '#ffc372'],
};
export function bulbColor(style, i) {
  const palette = strands[style] ?? strands.warm;
  return palette[i % palette.length];
}

export const doors = adventDoor;
export const opened = (s, day) => Number.isInteger(day) && day >= 1 && day <= 24 && !!(s.boxOpened & 1 << (day - 1));
export const ready = s => s.lights.path.length === 120 && !!s.topper;

export function openDoor(s, day, date) {
  if (!Number.isInteger(day) || day < 1 || day > doors(date)) return false;
  s.boxOpened |= 1 << (day - 1);
  return true;
}

export function hang(s, id, slot, date) {
  if (!opened(s, id) || id === 23 || !Number.isInteger(slot) || slot < 0 || slot >= 42 ||
      s.ornaments.some(o => o.slot === slot && o.id !== id)) return false;
  const old = s.ornaments.find(o => o.id === id);
  if (old) old.slot = slot;
  else s.ornaments.push({ id, slot, at: +date });
  const paw = slot < 6 && !s.pawed;
  if (paw) s.pawed = true;
  return { paw };
}

export function plug(s) {
  if (!ready(s) || s.plugged) return false;
  s.plugged = true;
  s.on = s.bulbFixed;
  return true;
}

export function fix(s, date) {
  if (!s.plugged || s.bulbFixed) return false;
  s.bulbFixed = s.on = true;
  s.litAt = +date;
  return true;
}

// 清单由实际装饰进度推导。
export function treeList(s) {
  return [
    { id: 'lights', done: s.lights.path.length === 120 },
    { id: 'box', done: !!s.ornaments.length },
    { id: 'top', done: !!s.topper },
    { id: 'power', done: !!s.litAt && s.plugged },
  ];
}

export const morningReady = s => Boolean(s.bedAt || s.morning?.read || s.morning?.stockings?.length ||
  s.morning?.presents?.length || s.morning?.pickleAt || s.keepsakes?.globe || s.keepsakes?.musicBox);
export const crossedMidnight = (before, after) => {
  const show = localShow(after);
  return show?.kind === 'christmas' && show.elapsed >= 0 && before >= show.at - 10_000 && before < show.at;
};

// 与钟楼共用午夜窗口。调试日期在窗口内按实际耗时推进，改动日期即重新锚定。
export function houseClock() {
  let stamp, anchor;
  return (date, now) => {
    if (stamp !== +date) { stamp = +date; anchor = now; }
    return localShow(date)?.kind === 'christmas' ? new Date(stamp + Math.floor(now - anchor)) : date;
  };
}

export const canTakeDown = date => seasonPhase(date) !== 'off';
export const packingTree = s => s.packing || (s.packed?.length ?? 0) > 0;

export function visit(s,date) {
  const day = localDay(date);
  if (s.visits.includes(day)) return false;
  s.visits.push(day);
  return true;
}

export function checklist(s, date) {
  const morning = morningReady(s);
  const crackers = { id: 'crackers', done: Object.keys(s.crackers).length === 12 };
  const stockingsOpened = s.stockings.length
    ? s.stockings.every(sock => s.morning.stockings.includes(sock.hook))
    : s.morning.stockings.includes(0);
  return [
    ...(morning ? [
      { id: 'reply', done: s.morning.read },
      { id: 'unpack', done: stockingsOpened },
      { id: 'gifts', done: s.morning.presents.length === 3 && (!!s.morning.yearAt || !!s.takenDownAt) },
      ...(!s.takenDownAt ? [{ id: 'hunt', done: !!s.morning.pickleAt }] : []),
      crackers,
    ] : []),
    ...(!s.takenDownAt && !packingTree(s) ? treeList(s) : []),
    { id: 'craft', done: !!(s.practiced || s.snowflakes.length) },
    { id: 'letter', done: !!s.letter.sentAt },
    { id: 'stockings', done: !!s.stockings.length },
    { id: 'treats', done: !!s.treats },
    { id: 'bank', done: !!s.bankedAt },
    { id: 'story', done: s.storyRead },
    ...(!morning ? [{ id: 'bed', done: false }, crackers] : []),
    ...(canTakeDown(date) ? [
      { id: 'takedown', done: !!s.takenDownAt },
      { id: 'recap', done: !!s.takenDownAt },
    ] : []),
  ];
}
