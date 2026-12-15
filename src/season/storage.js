import { localDay, seasonWindow } from './calendar.js';

const prefix = 'arc-xmas-', version = 1;
const empty = () => ({ v: version, ceremonySeen: false, ceremonyDay: '' });

export function createSeasonStorage({ storage = () => globalThis.localStorage, now = () => new Date() } = {}) {
  const memory = new Map();
  const keyFor = date => prefix + seasonWindow(date).year;
  function prune() {
    try {
      const area = storage();
      // 当前、前一季和调试写入的其他季节适用相同的保留期限。
      const year = now().getFullYear();
      const keys = new Set([...memory.keys(), prefix + (year - 1), prefix + (year - 2)]);
      for (let i = 0; i < area.length; i++) keys.add(area.key(i));
      for (const key of keys) {
        if (!/^arc-xmas-\d{4}$/.test(key ?? '')) continue;
        const expires = new Date(Number(key.slice(prefix.length)) + 1, 0, 37);
        if (now() < expires) continue;
        memory.delete(key);
        area.removeItem(key);
      }
    } catch { /* 本地存储不可用时，本页仍可记录。 */ }
  }
  function read(key) {
    if (memory.has(key)) return memory.get(key);
    try {
      const data = JSON.parse(storage().getItem(key));
      if (data?.v === version && typeof data.ceremonySeen === 'boolean' && typeof data.ceremonyDay === 'string') return data;
    } catch { /* 损坏的记录按首次使用处理。 */ }
    return memory.get(key) ?? empty();
  }
  function write(key, data) {
    try {
      storage().setItem(key, JSON.stringify(data));
      memory.delete(key);
    } catch { memory.set(key, data); }
  }
  function update(date, patch) {
    const key = keyFor(date);
    write(key, { ...read(key), ...patch });
  }
  return {
    prune, update,
    get: date => read(keyFor(date)),
    mode(date) {
      const data = read(keyFor(date));
      if (!data.ceremonySeen) return 'full';
      return data.ceremonyDay === localDay(date) ? 'short' : null;
    },
    mark(date) { update(date, { ceremonySeen: true, ceremonyDay: localDay(date) }); },
  };
}
