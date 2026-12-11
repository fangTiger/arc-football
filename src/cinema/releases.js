import { allEpisodes, isReleased, releaseTime } from './catalog.js';

export const LAST_CINEMA_VISIT = 'arc-cinema-last-visit-v1';

export function cinemaSchedule(episodes = allEpisodes, now = Date.now(), released = (ep, at) => isReleased(ep, undefined, at)) {
  let latest, next, latestAt = -Infinity, nextAt = Infinity;
  for (const ep of episodes) {
    const time = releaseTime(ep);
    if (released(ep, now) && (time ?? -Infinity) >= latestAt) {
      latest = ep;
      latestAt = time ?? -Infinity;
    }
    if (time != null && time > now && time < nextAt) {
      next = ep;
      nextAt = time;
    }
  }
  return { latest, next };
}

export function releaseDateLabel(ep, language) {
  const time = releaseTime(ep);
  return time == null ? '' : new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(time);
}

export function createCinemaVisit(storage = () => globalThis.localStorage, clock = Date.now) {
  let previous;
  function baseline(now) {
    if (previous !== undefined) return previous;
    previous = null;
    try {
      const raw = storage()?.getItem(LAST_CINEMA_VISIT);
      if (typeof raw === 'string' && /^[1-9]\d{0,15}$/.test(raw)) {
        const time = Number(raw);
        if (Number.isSafeInteger(time) && time <= now) previous = time;
      }
    } catch { /* 存储不可用时按首次访问处理。 */ }
    return previous;
  }
  return {
    isNew(ep, released = isReleased(ep)) {
      const now = clock(), time = releaseTime(ep), last = baseline(now);
      return released && last != null && time != null && last < time && time <= now;
    },
    leave() { previous = undefined; },
    enter() {
      const now = clock();
      baseline(now);
      try {
        storage()?.setItem(LAST_CINEMA_VISIT, String(now));
      } catch { /* 保存失败时仍可使用本次界面。 */ }
    },
  };
}

export const cinemaVisit = createCinemaVisit();
