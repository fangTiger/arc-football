import { bus } from '../bus.js';
import { getSeasonState } from '../season/state.js';

// 会话切到节日后再加载室内总入口，关季期间只监听已有状态。
export function dressVenueForSeason(id, context, connect) {
  const { signal } = context;
  if (signal.aborted) return;
  const off = bus.on('season:state', ({ enabled }) => { if (enabled) load(); });
  function load() {
    off();
    void import('./holiday-interior.js').then(({ startHolidayInterior }) => {
      if (!signal.aborted) connect(startHolidayInterior(id, context));
    }).catch(error => console.warn('场所节日入口加载失败：', error));
  }
  signal.addEventListener('abort', off, { once: true });
  if (getSeasonState().enabled) load();
}
