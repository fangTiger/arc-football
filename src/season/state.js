import { bus } from '../bus.js';
import { seasonPhase } from './calendar.js';

const offKey = 'arc-xmas-off';

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d(?:T.+)?$/.test(value)) return;
  // 日期输入的简写也采用当地午夜。
  const date = new Date(value.length === 10 ? value + 'T00:00:00' : value);
  if (Number.isFinite(+date)) return date;
}

export function createSeasonState({ search = '', now = () => new Date(), storage = () => globalThis.sessionStorage,
  publish = () => {} } = {}) {
  const params = new URLSearchParams(search);
  const urlMode = params.get('xmas'), urlDate = parseDate(params.get('season-date'));
  let override = urlDate, off = false, previous;
  try { off = storage().getItem(offKey) === '1'; } catch { /* 当前页面仍可切换。 */ }

  function get() {
    const date = new Date(override ?? now());
    const phase = seasonPhase(date);
    const eligible = phase !== 'off' || urlMode === '1';
    return { enabled: urlMode !== '0' && eligible && !off, phase, date, eligible, locked: urlMode === '0' };
  }
  function refresh(force = false) {
    const { eligible, locked, ...state } = get();
    const key = [state.enabled, state.phase, eligible, state.date.toDateString()].join(':');
    if (force || key !== previous) {
      previous = key;
      publish(state);
    }
    return { ...state, eligible, locked };
  }

  return {
    get, refresh,
    get preview() { return override == null ? undefined : +override; },
    start: () => refresh(true),
    toggle() {
      const state = get();
      if (!state.eligible || state.locked) return state;
      off = !off;
      try {
        if (off) storage().setItem(offKey, '1');
        else storage().removeItem(offKey);
      } catch { /* 当前页面仍保留可用的开关。 */ }
      return refresh();
    },
    debug(value) {
      if (value === 'auto' || value === null) override = undefined;
      else if (parseDate(value)) override = parseDate(value);
      else return get();
      return refresh(true);
    },
  };
}

let controller;
function current() {
  return controller ??= createSeasonState({
    search: globalThis.location?.search,
    publish: state => {
      const root = globalThis.document?.documentElement;
      if (root && state.enabled) {
        root.dataset.season = 'xmas';
        void import('./xmas/gift-tag.css').catch(() => {});
      } else if (root) delete root.dataset.season;
      bus.emit('season:state', state);
    },
  });
}

export const getSeasonState = () => {
  const { enabled, phase, date } = current().get();
  return { enabled, phase, date };
};

export function startSeason() {
  const season = current();
  const debug = window.__debug ??= {};
  debug.season = season.debug;
  season.start();
  return season;
}
