// 路径的角度由等距采样序号确定，只需保存每点的量化高度。
const positive = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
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
    seen: positive(s.seen),
  };
  state.plugged &&= !!state.topper && state.lights.path.length === 120;
  state.bulbFixed &&= !!state.litAt;
  state.on &&= state.plugged && state.bulbFixed;
  return state;
}

export const readHouse = (store, date) => cleanHouse(store.get(date).house);
export const saveHouse = (store, date, state) => store.update(date, { house: cleanHouse(state) });
