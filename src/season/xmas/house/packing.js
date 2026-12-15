import { seasonWindow } from '../../calendar.js';
import { readHouse, saveHouse } from './save.js';
import { canTakeDown, packingTree } from './state.js';
import { cleanCraft } from './craft/state.js';

function cleanBox(raw) {
  const {snowflakes,bauble} = cleanCraft(raw);
  const names = Array.isArray(raw.stockings) ? raw.stockings.slice(0,6) : [];
  const stockings = names.filter(name => typeof name === 'string').map(name => [...name].slice(0,12).join(''));
  return { snowflakes, bauble, stockings, yearBall:!!raw.yearBall };
}

export function keepFamily(store,s,date) {
  if (!canTakeDown(date)) return false;
  const box = cleanBox({ snowflakes:s.snowflakes, bauble:s.bauble,
    stockings:s.stockings.map(sock => sock.name), yearBall:s.morning.presents.includes(2) });
  store.update('heirloom',{ years:{ ...store.get('heirloom').years, [seasonWindow(date).year]:box } });
  return true;
}

export function beginPacking(s,date) {
  if (!canTakeDown(date) || s.takenDownAt || packingTree(s)) return false;
  s.packing = true;
  return true;
}

export function closeBox(store,s,date) {
  // 另一个标签页已经收好树时，直接重看那次回顾，避免覆盖保留的原作。
  const saved = readHouse(store,date);
  if (saved.takenDownAt || saved.treeCycle !== s.treeCycle) {
    Object.assign(s,saved);
    return false;
  }
  if (!packingTree(s) || stage(s) !== 'close' || !keepFamily(store,s,date)) return false;
  s.takenDownAt = +date;
  s.plugged = s.on = false;
  saveHouse(store,date,s);
  return true;
}

export function rebuildTree(store,s,date) {
  const saved = readHouse(store,date);
  if (!canTakeDown(date) || !saved.takenDownAt) return false;
  const storeFlake = flake => flake?.place === 'tree' ? { ...flake, place: 'box' } : flake;
  Object.assign(s, saved, {
    treeCycle: saved.treeCycle + 1, takenDownAt: 0, packing: false, packed: [],
    ornaments: [], familyHung: {}, pawed: false, lights: { style: 'warm', path: [] },
    topper: null, litAt: 0, plugged: false, on: false, bulbFixed: false,
    morning: { ...saved.morning, yearAt: 0 }, baublePacked: !!saved.bauble,
    practiceFlake: storeFlake(saved.practiceFlake), snowflakes: saved.snowflakes.map(storeFlake),
  });
  saveHouse(store,date,s);
  return true;
}

export function boxedItems(s) {
  const items = s.snowflakes.flatMap((art,i) => art.place === 'box' ? [{id:'sf'+i,art}] : []);
  if (s.practiceFlake?.place === 'box') items.unshift({id:'practice',art:s.practiceFlake});
  if (s.baublePacked && s.bauble) items.push({id:'glass',art:s.bauble});
  return items;
}

export function hangBoxedItem(s,id,date) {
  if (s.takenDownAt || packingTree(s)) return false;
  const item = boxedItems(s).find(item => item.id === id);
  if (!item) return false;
  item.art.at = +date;
  if (id === 'glass') s.baublePacked = false;
  else item.art.place = 'tree';
  return true;
}

export function familyBox(store,date) {
  const year = seasonWindow(date).year - 1;
  const raw = store.get('heirloom').years?.[year];
  if (raw && typeof raw === 'object') return {year,...cleanBox(raw)};
}

export function familyItems(box) {
  if (!box) return [];
  const items = box.snowflakes.map((flake,i) => ({id:'old'+i,art:flake}));
  if (box.bauble) items.push({id:'oldGlass',art:box.bauble});
  if (box.yearBall) items.push({id:'oldCity',art:{color:2,hand:0,dots:[],text:'Night City · '+box.year}});
  return items;
}

// 归盒只记物件编号，保留原始作品与悬挂时间供回顾使用。练习纸不计入正式作品。
export function craftItems(s) {
  const items = [];
  if (s.bauble && !s.baublePacked) items.push({id:'glass',art:s.bauble});
  if (s.practiceFlake?.place === 'tree') items.push({id:'practice',art:s.practiceFlake});
  s.snowflakes.forEach((art,i) => { if (art.place === 'tree') items.push({id:'sf'+i,art}); });
  for (const item of familyItems(s.family)) if (s.familyHung[item.id]) items.push(item);
  return items.map(({id,art},i) => {
    // 先错落挂满中部，再向两侧铺开。每层随树冠收窄，避免从正面看悬在枝叶外。
    const row = i%6, column = Math.floor(i/6);
    const y = 1.72-row*.236 + (column%2 ? .055 : -.022);
    const radius = .76*(1-y/2.33)**.78;
    const x = radius*([-.27,.32,-.74,.76,.01][column] + (row%2 ? .065 : -.035));
    const z = Math.sqrt((radius+.135)**2 - x*x);
    return {id,art,at:s.familyHung[id] || art.at || 0,xyz:[x,y,z]};
  });
}

export function inventory(s) {
  const items = s.ornaments.map(o => ({id:'h'+o.id,slot:o.slot,number:o.id,at:o.at}));
  items.push(...craftItems(s));
  if (s.morning.yearAt) items.push({id:'year',at:s.morning.yearAt});
  return items;
}

export function packItem(s,id,date) {
  if (!canTakeDown(date) || !packingTree(s) || s.takenDownAt || s.packed.includes(id) || !inventory(s).some(item=>item.id===id)) return false;
  s.packed.push(id);
  return true;
}

export function stage(s) {
  if (s.takenDownAt) return 'recap';
  if (inventory(s).some(item=>!s.packed.includes(item.id))) return 'items';
  if (s.lights.path.length) return 'unwind';
  if (s.topper) return 'topper';
  return 'close';
}

export function recap(s) {
  return {visits:s.visits.length,heirlooms:s.ornaments.length,flakes:s.snowflakes.length,
    best:s.chestnuts.bestGolden,sentAt:s.letter.sentAt};
}
