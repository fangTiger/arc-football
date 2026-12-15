import { cleanPlaces } from './cards-state.js';
import { cleanCraft } from './craft/state.js';
import { cleanLetter } from './hearth/letter-state.js';
import { cleanMantel } from './hearth/mantel-state.js';

// 路径的角度由等距采样序号确定，只需保存每点的量化高度。
const positive = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const unique = (values,valid) => Array.isArray(values) ? [...new Set(values.filter(valid))] : [];
const stamps = (raw,pattern) => Object.fromEntries(Object.entries(raw ?? {}).filter(([key,n]) => pattern.test(key) && positive(n)));
function winter(s) {
  const crackers = stamps(s.crackers,/^(12-(2[5-9]|3[01])|01-0[1-5])$/);
  const {day,place} = s.crown ?? {};
  const {globe,musicBox,cylinder} = s.keepsakes ?? {};
  return {
    places:cleanPlaces(s.places), crackers, crown:Object.hasOwn(crackers,day) && ['cat','frame'].includes(place) ? {day,place} : null,
    keepsakes:{globe:!!globe,musicBox:!!musicBox,cylinder:positive(cylinder)<5 ? positive(cylinder) : 0},
    visits:unique(s.visits,d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)).slice(0,45),
    eveReplay:['playing','done'].includes(s.eveReplay) ? s.eveReplay : '',
    packed:unique(s.packed,id=> typeof id === 'string' && /^(h[0-9]{1,2}|sf[0-9]{1,2}|glass|practice|year|old(?:City|Glass|[0-9]{1,2}))$/.test(id)).slice(0,60),
    familyHung:stamps(s.familyHung,/^old(?:City|Glass|[0-9]|1[01])$/),
    takenDownAt:positive(s.takenDownAt),
  };
}
export function cleanHouse(raw) {
  const s = raw?.v === 1 ? raw : {};
  const path = s.lights?.path;
  const boxOpened = positive(s.boxOpened) & 0xffffff;
  const ornaments = [], occupied = new Set();
  for (const item of Array.isArray(s.ornaments) ? s.ornaments.slice(0, 60) : []) {
    if (!item || !Number.isInteger(item.id) || item.id < 1 || item.id > 24 || item.id === 23 ||
        !(boxOpened & 1 << (item.id - 1)) || !Number.isInteger(item.slot) || item.slot < 0 || item.slot >= 42 ||
        occupied.has(item.slot) || ornaments.some(o => o.id === item.id)) continue;
    ornaments.push({ id: item.id, slot: item.slot, at: positive(item.at) });
    occupied.add(item.slot);
  }
  const state = {
    v: 1, lights: {
      style: ['warm', 'vintage', 'bubble'].includes(s.lights?.style) ? s.lights.style : 'warm',
      path: Array.isArray(path) ? path.slice(0, 120).map(n => n & 255) : [],
    },
    boxOpened, ornaments, pawed: !!s.pawed,
    topper: ['straw', 'tin', 'glass'].includes(s.topper?.style) ?
      { style: s.topper.style, tilt: Math.min(.4, Math.max(-.4, +s.topper.tilt || 0)) } : null,
    litAt: positive(s.litAt), bulbFixed: !!s.bulbFixed, plugged: !!s.plugged, on: !!s.on,
    ...winter(s), seen: positive(s.seen), ...cleanCraft(s), ...cleanMantel(s), letter: cleanLetter(s.letter),
    storyRead: !!s.storyRead, bedAt: positive(s.bedAt),
    chestnuts: { batches: positive(s.chestnuts?.batches), bestGolden: Math.min(6, positive(s.chestnuts?.bestGolden)) },
  };
  const {presents,pickleAt,yearAt} = s.morning ?? {};
  state.morning.presents = unique(presents,id=>[0,1,2].includes(id));
  state.morning.pickleAt = positive(pickleAt);
  state.morning.yearAt = state.morning.presents.includes(2) ? positive(yearAt) : 0;
  state.plugged &&= !!state.topper && state.lights.path.length === 120;
  state.bulbFixed &&= !!state.litAt;
  state.on &&= state.plugged && state.bulbFixed;
  return state;
}

export const readHouse = (store, date) => cleanHouse(store.get(date).house);
export function saveHouse(store, date, state) {
  // 另一个标签页已寄出的信不可被旧草稿或其它站点的写入覆盖。
  const previous = cleanHouse(store.get(date).house);
  if (previous.letter.sentAt) state.letter = previous.letter;
  if (previous.takenDownAt && state.takenDownAt !== previous.takenDownAt) return;
  // 只合并单向进度。补过时要重新拆袜和看回信，不能一并恢复这些字段。
  const union = (a,b) => [...new Set([...a,...b])];
  state.morning.presents = union(previous.morning.presents,state.morning.presents);
  state.morning.pickleAt ||= previous.morning.pickleAt;
  state.morning.yearAt ||= previous.morning.yearAt;
  state.keepsakes.globe ||= previous.keepsakes.globe;
  state.keepsakes.musicBox ||= previous.keepsakes.musicBox;
  state.packed = union(previous.packed,state.packed);
  state.familyHung = { ...state.familyHung, ...previous.familyHung };
  state.places = { ...state.places, ...previous.places };
  state.crackers = { ...state.crackers, ...previous.crackers };
  state.visits = union(previous.visits,state.visits);
  store.update(date, { house: cleanHouse(state) });
}
