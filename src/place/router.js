import { CITY_ENABLED, HOME_PLACE } from '../config.js';

const PLACES = new Set('stadium fx mint vault gold exchange lending workshop launchpad dock lighthouse bazaar vending keys gallery agents council clock post apartments newsstand bridge arcade cinema xmas-house'.split(' '));

const STADIUM_PARAMS = ['addr', 'at', 'view', 'tv'];
const HOME_KEY = 'arc.home';
const localStorage = () => globalThis.localStorage;

export function readHomePreference(storage = localStorage) {
  try {
    const value = storage().getItem(HOME_KEY);
    return value === 'stadium' || value === 'map' ? value : null;
  } catch { return null; }
}

export function writeHomePreference(place, storage = localStorage) {
  try { storage().setItem(HOME_KEY, place === 'stadium' ? 'stadium' : 'map'); }
  catch { /* 存储不可用时忽略首页偏好。 */ }
}

export function parse(search, { cityEnabled = CITY_ENABLED, home = HOME_PLACE, preference, narrow, houseEnabled } = {}) {
  const params = new URLSearchParams(search);
  const requested = params.get('place');
  const capture = params.get('capture') === '1';
  const legacy = requested === null;
  let id = 'stadium';
  if (cityEnabled) {
    if (params.has('yule') && (legacy || requested === 'map')) id = 'xmas-house';
    else if (!legacy) id = requested;
    else if (!(params.has('capture') && !capture) && !STADIUM_PARAMS.some(key => params.has(key))
      && home !== 'stadium' && !narrow && preference !== 'stadium') id = 'map';
  }
  const unknown = id !== 'map' && !PLACES.has(id);
  const closed = id === 'xmas-house' && houseEnabled?.() === false;
  const place = unknown || closed ? 'map' : id;
  const focus = params.get('focus') === 'xmas-house' ? null : params.get('focus');
  return {
    place, legacy, params, capture, focus: place === 'map' && PLACES.has(focus) ? focus : null,
    ...(closed && { notice: 'house-closed' }),
    ...((unknown || (place === 'map' && focus && !PLACES.has(focus))) && { notice: 'unknown-place' }),
  };
}

export function serialize(state, search, options = {}) {
  const { cityEnabled = CITY_ENABLED, home = HOME_PLACE, previous } = options;
  const route = parse(search, options);
  const { params } = route;
  const place = cityEnabled ? state.place : 'stadium';
  if (place === (cityEnabled ? home : 'stadium') && !(place === 'map' && route.capture)) params.delete('place');
  else params.set('place', place);
  params.delete('lesson');
  if (place !== 'xmas-house') params.delete('yule');
  else if (state.fireside) params.set('yule', '');
  if (place === 'cinema' && state.lesson) params.set('ep', state.lesson);
  else params.delete('ep');
  if (place === 'map' && PLACES.has(state.focus)) params.set('focus', state.focus);
  else params.delete('focus');
  if (place === 'stadium' && state.addr) {
    params.set('addr', state.addr);
    params.delete('at');
    params.delete('view');
  } else if ((previous ?? route.place) === 'stadium' && place !== 'stadium') {
    for (const key of ['addr', 'view', 'at']) params.delete(key);
  }
  const query = params.toString();
  return query ? '?' + query : '';
}
