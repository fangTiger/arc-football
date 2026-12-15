import { adventDoor } from '../calendar.js';

export function createClockStorage(storage) {
  function doors(date) {
    const { doors: days } = storage.get(date);
    return Array.isArray(days) ? days.filter(day => Number.isInteger(day) && day >= 1 && day <= 24) : [];
  }
  return {
    doors,
    openDoor(date, day) {
      if (!Number.isInteger(day) || day < 1 || day > adventDoor(date)) return false;
      storage.update(date, { doors: [...new Set([...doors(date), day])].sort((a, b) => a - b) });
      return true;
    },
    midnight(date, id) { return storage.get(date).almanac?.[id]; },
    markMidnight(date, id, blocks) {
      const records = Object.entries({ ...storage.get(date).almanac, [id]: blocks }).slice(-12);
      storage.update(date, { almanac: Object.fromEntries(records) });
    },
  };
}
