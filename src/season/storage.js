import { getSeasonState } from './state.js';
import { seasonWindow } from './calendar.js';

const prefix = 'arc-xmas-', version = 1;

export function createSeasonStorage({ storage = () => globalThis.localStorage, now = () => new Date() } = {}) {
  const memory = new Map();
  // 跨季盒与每季记录共用损坏回退及内存存储，但不参与按年份清理。
  const keyFor = date => prefix + (date === 'heirloom' ? date : seasonWindow(date).year);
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
        if (now() < expires) { read(key); continue; }
        memory.delete(key);
        area.removeItem(key);
      }
    } catch { /* 本地存储不可用时，本页仍可记录。 */ }
  }
  function read(key) {
    if (memory.has(key)) return memory.get(key);
    try {
      const data = JSON.parse(storage().getItem(key));
      if (data?.v === version) {
        // 旧版开场标记已废弃，保留日历、雪人和统计等既有数据。
        if (Object.hasOwn(data, 'ceremonySeen') || Object.hasOwn(data, 'ceremonyDay')) {
          delete data.ceremonySeen;
          delete data.ceremonyDay;
          write(key, data);
        }
        return data;
      }
    } catch { /* 损坏的记录按首次使用处理。 */ }
    return { v: version };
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
  };
}

// 直达场所时城市可能尚未创建。全页复用同一份存储，禁用本地存储也能在本页收卡。
export const seasonStorage = createSeasonStorage({ now: () => getSeasonState().date });
