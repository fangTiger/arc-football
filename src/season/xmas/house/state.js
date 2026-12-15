import { localShow } from '../clock-rules.js';
import { adventDoor, localDay, seasonPhase, seasonWindow, twelfthDay } from '../../calendar.js';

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
export const locked = date => date >= new Date(seasonWindow(date).year, 11, 24, 23);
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

// 新阶段只需追加有开放条件的任务，勾选状态始终由存档推导。
export function treeList(s, date) {
  const today = doors(date);
  return [
    { id: 'lights', done: s.lights.path.length === 120 },
    ...(today ? [{ id: 'box', done: today === 23 ? opened(s, 23) : s.ornaments.some(o => o.id === today || localDay(new Date(o.at)) === localDay(date)) }] : []),
    { id: 'top', done: !!s.topper },
    { id: 'power', done: !!s.litAt && s.plugged },
  ];
}

export const isEve = date => seasonPhase(date) === 'christmas-eve' && date.getHours() >= 18;
export const morningReady = date => date >= new Date(seasonWindow(date).year, 11, 25) && date < seasonWindow(date).end;
export const crossedMidnight = (before, after) => isEve(before) && morningReady(after) && localShow(after)?.kind === 'christmas';

// 与钟楼共用午夜窗口。调试日期在窗口内按实际耗时推进，改动日期即重新锚定。
export function houseClock() {
  let stamp, anchor;
  return (date, now) => {
    if (stamp !== +date) { stamp = +date; anchor = now; }
    return localShow(date)?.kind === 'christmas' ? new Date(stamp + Math.floor(now - anchor)) : date;
  };
}

export function canTakeDown(date) {
  const {year,end} = seasonWindow(date);
  return date >= new Date(year + 1,0,5,18) && date < end;
}

export function visit(s,date) {
  const day = localDay(date);
  if (s.visits.includes(day)) return false;
  s.visits.push(day);
  return true;
}

export function canReplay(s,date) {
  // 旧存档尚无到访日列表，沿用能确定到访日期的寄信、亮灯和挂饰记录。
  const afterChristmas = new Date(seasonWindow(date).year,11,26);
  if ([s.letter.sentAt,s.litAt,...s.ornaments.map(o=>o.at)].some(at=>at && at < afterChristmas)) return false;
  const first = s.visits[0] || localDay(date);
  return !s.eveReplay && !s.takenDownAt && !s.packed.length && !s.bedAt && !s.treats &&
    !s.stockings.length && first > seasonWindow(date).year + '-12-25' && twelfthDay(date) >= 2;
}

export function startReplay(s,date) {
  if (!canReplay(s,date)) return false;
  s.eveReplay = 'playing';
  return true;
}

// 补过只改变室内道具的时间。城市、归档年份与十二日进度始终使用真实的节日日历。
export function roomDate(s,date) {
  return s.eveReplay === 'playing' && twelfthDay(date) >= 2 ? new Date(seasonWindow(date).year,11,24,20) : date;
}

export function finishReplay(s,date) {
  if (s.eveReplay !== 'playing') return;
  s.eveReplay = 'done';
  s.bedAt = +date;
  s.morning.read = false;
  s.morning.stockings = [];
}

export function checklist(s, date, midnight = false, replayed = false) {
  const bed = { id: 'bed', done: !!s.bedAt };
  if (midnight) return [{ ...bed, done: false }];
  if (s.takenDownAt || canTakeDown(date)) return [{ id:'takedown', done:!!s.takenDownAt }];
  if (morningReady(date)) {
    const rows = [];
    if (canReplay(s,date)) rows.push({id:'replay',done:false});
    const day = twelfthDay(date);
    if (day === 1 || replayed) rows.push(
      { id: 'reply', done: s.morning.read },
      { id: 'unpack', done: s.morning.stockings.length === Math.max(1, s.stockings.length) });
    if (day === 1 || s.morning.presents.length < 3 || !s.morning.yearAt)
      rows.push({ id:'gifts', done:s.morning.presents.length === 3 && !!s.morning.yearAt });
    if (day === 1 || !s.morning.pickleAt) rows.push({ id:'hunt', done:!!s.morning.pickleAt });
    rows.push({id:'crackers',done:!!s.crackers[localDay(date).slice(5)]});
    if (day === 2 && s.keepsakes.globe) rows.push({id:'globe',done:false});
    return rows;
  }
  const stockings = { id: 'stockings', done: !!s.stockings.length };
  if (isEve(date)) return [stockings, { id: 'treats', done: !!s.treats }, { id: 'story', done: s.storyRead },
    { id: 'bank', done: !!s.bankedAt }, bed];
  return [...treeList(s, date), { id: 'craft', done: !!(s.practiced || s.snowflakes?.length) },
    { id: 'letter', done: !!s.letter.sentAt }, stockings];
}
