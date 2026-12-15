import { episodeBySlug, episodesForVenue, isReleased } from './catalog.js';
import { bus } from '../bus.js';
import { t } from '../world/i18n-city-common.js';

export function playEpisodes(episodes, context) {
  const signal = context.place.signal;
  void import('./player.js').then(({ openPlayer }) => {
    if (!signal?.aborted) openPlayer(episodes, { ...context, signal });
  }).catch(error => console.warn('放映层加载失败：', error));
}

export function openEpisodeRoute(slug, context) {
  const ep = episodeBySlug(slug);
  if (ep && isReleased(ep)) playEpisodes([ep], context);
  else context.go('cinema', { lesson: ep?.slug });
}

export function cinemaTool(id, context, signal) {
  const episodes = episodesForVenue(id).filter(ep => isReleased(ep));
  if (!episodes.length) return null;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'venue-cinema-tool';
  const localize = () => { button.textContent = t('cinemaWatch'); };
  localize();
  const unsubscribe = bus.on('lang', localize);
  signal.addEventListener('abort', () => { unsubscribe(); button.remove(); }, { once: true });
  button.onclick = () => playEpisodes(episodes, context);
  return button;
}

export function mountCinemaTool(id, context, signal, overlay) {
  if (signal.aborted) return;
  const tool = cinemaTool(id, context, signal);
  if (tool) overlay.append(tool);
}
