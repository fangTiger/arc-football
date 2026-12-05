import { CITY_ENABLED } from '../config.js';

const PLACES = new Set('stadium fx mint vault gold lighthouse courier bazaar vending keys clock post apartments bridge'.split(' '));

export function parse(search, { cityEnabled = CITY_ENABLED } = {}) {
  const params = new URLSearchParams(search);
  const requested = params.get('place');
  const legacy = requested === null;
  const id = cityEnabled && !legacy ? requested : 'stadium';
  const unknown = id !== 'map' && !PLACES.has(id);
  const place = unknown ? 'map' : id;
  const focus = params.get('focus');
  return {
    place, legacy, params, focus: place === 'map' && PLACES.has(focus) ? focus : null,
    ...(unknown && { notice: 'unknown-place' }),
  };
}

export function serialize(state, search, { cityEnabled = CITY_ENABLED } = {}) {
  const { place: previous, params } = parse(search, { cityEnabled });
  const place = cityEnabled ? state.place : 'stadium';
  if (place === 'stadium') params.delete('place');
  else params.set('place', place);
  if (place === 'map' && PLACES.has(state.focus)) params.set('focus', state.focus);
  else params.delete('focus');
  if (previous === 'stadium' && place !== 'stadium') {
    for (const key of ['addr', 'view', 'at']) params.delete(key);
  }
  const query = params.toString();
  return query ? '?' + query : '';
}
