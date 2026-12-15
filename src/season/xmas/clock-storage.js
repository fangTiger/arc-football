import { daysMoment } from './days-rules.js';
import { adventDoor } from '../calendar.js';

export function createClockStorage(storage) {
  function doors(date) {
    const { doors: days } = storage.get(date);
    return Array.isArray(days) ? days.filter(day => Number.isInteger(day) && day >= 1 && day <= 24) : [];
  }
  function twelve(date) {
    const { twelve: days } = storage.get(date);
    return Array.isArray(days) ? days.filter(day => Number.isInteger(day) && day >= 1 && day <= 12) : [];
  }
  return {
    doors, twelve,
    openTwelve(date, day) {
      if (!Number.isInteger(day) || day < 1 || day > daysMoment(date).twelve) return false;
      storage.update(date, { twelve: [...new Set([...twelve(date), day])].sort((a, b) => a - b) });
      return true;
    },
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
