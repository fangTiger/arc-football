import { lang, t } from '../world/i18n-city.js';

export const placeName = id => t('cityPlace_' + id);
export const local = (zh, en) => lang() === 'zh' ? zh : en;
export const duration = ep => Math.floor(ep.seconds / 60) + ':' + String(ep.seconds % 60).padStart(2, '0');

export function el(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = value;
  return node;
}

export function button(value, action, className) {
  const control = el('button', className, value);
  control.type = 'button';
  control.onclick = action;
  return control;
}

export function createMovie(className, native = false) {
  const movie = el('video', className);
  movie.preload = 'none';
  movie.playsInline = true;
  movie.crossOrigin = 'anonymous';
  const tracks = ['zh', 'en'].map(language => {
    const track = el('track');
    track.kind = 'subtitles';
    track.srclang = language;
    track.label = language === 'zh' ? local('中文', 'Chinese') : local('英语', 'English');
    track.default = native && language === lang();
    movie.append(track);
    return track;
  });
  return { movie, tracks };
}

export function clearMovie(movie) {
  movie.pause();
  movie.removeAttribute('src');
  for (const track of movie.querySelectorAll('track')) track.removeAttribute('src');
  movie.load();
}

export function venueButtons(ep, go, { full = false } = {}) {
  return ep.venues.map(id => button(full ? local('去' + placeName(id) + '看看', 'Visit ' + placeName(id)) : placeName(id),
    () => go('map', { focus: id }), 'cinema-chip'));
}

const watchedKey = 'arc.cinema.watched';
export function watched() {
  try {
    const entries = JSON.parse(localStorage.getItem(watchedKey));
    return new Set(Array.isArray(entries) ? entries : []);
  } catch { return new Set(); }
}

export function markWatched(ep) {
  const entries = watched().add(ep.slug);
  try { localStorage.setItem(watchedKey, JSON.stringify([...entries])); }
  catch { /* 本机存储不可用时仍可继续播放。 */ }
}

export function badge(ep, released, seen) {
  if (!released) return t('cinemaComing');
  if (seen.has(ep.slug)) return local('已看过', 'Watched');
  const age = Date.now() - Date.parse(ep.releasedAt);
  if (age >= 0 && age < 7 * 86_400_000) return local('新', 'New');
  return local('已上映', 'Released');
}
