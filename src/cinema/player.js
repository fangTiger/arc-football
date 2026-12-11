import { lang } from '../world/i18n-city.js';
import { episodesIn, isReleased, mediaUrls, seriesFor } from './catalog.js';
import { lesson, posterImage } from './poster.js';
import { button, clearMovie, createMovie, duration, el, local, markWatched, setTrackSource, venueButtons } from './ui.js';
import { soundControls } from '../ui/sound.js';
import './player.css';

let activeClose;

export function openPlayer(episodes, { id, place, go, signal, onClose, onSelect, autoplay }) {
  activeClose?.();
  const opener = document.activeElement;
  const dialog = el('dialog', 'cinema-player');
  const body = el('div', 'cinema-player-body');
  const closeButton = button('×', close, 'cinema-close');
  closeButton.setAttribute('aria-label', local('关闭', 'Close'));
  closeButton.autofocus = true;
  dialog.setAttribute('aria-label', local('夜校放映', 'Screening player'));
  dialog.append(closeButton, body);
  document.body.append(dialog);
  dialog.showModal();
  const resume = place.pauseRendering();
  const events = new AbortController();
  const options = { signal: events.signal };
  let video, current;

  function stopVideo() {
    if (!video) return;
    clearMovie(video);
    if (id === 'cinema') soundControls?.setScreening(false);
    video = null;
  }

  function close() {
    if (events.signal.aborted) return;
    events.abort();
    activeClose = undefined;
    current = null;
    stopVideo();
    dialog.close();
    dialog.remove();
    resume();
    if (!signal?.aborted) opener?.focus({ preventScroll: true });
    onClose?.();
  }

  activeClose = close;
  signal?.addEventListener('abort', close, options);
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.stopImmediatePropagation();
    if ((video && document.fullscreenElement === video) || event.repeat) return;
    event.preventDefault();
    close();
  }, { ...options, capture: true });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); }, options);
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); }, options);

  function visit(id, params) {
    close();
    go(id, params);
  }

  function show(ep, start = false) {
    if (!isReleased(ep)) return;
    current = ep;
    stopVideo();
    onSelect?.(ep);
    const frame = el('div', 'cinema-frame');
    const { movie, tracks } = createMovie('');
    video = movie;
    const cover = posterImage(ep);
    cover.loading = 'eager';
    const syncPoster = () => { if (current === ep && cover.naturalWidth) movie.poster = cover.src; };
    cover.addEventListener('load', syncPoster);
    syncPoster();
    const status = el('p', 'cinema-player-error');
    status.setAttribute('role', 'status');
    status.hidden = true;
    const play = button('▶', () => {
      const language = lang();
      const urls = mediaUrls(ep, undefined, language);
      if (!urls) return;
      play.hidden = true;
      cover.hidden = true;
      movie.controls = true;
      if (id === 'cinema') soundControls?.setScreening(true);
      movie.src = urls.video;
      for (const track of tracks) {
        const source = urls[track.srclang];
        setTrackSource(track, source);
        if (source == null) track.remove();
        else track.track.mode = track.srclang === language ? 'showing' : 'disabled';
      }
      movie.focus();
      void movie.play().catch(() => {});
    }, 'cinema-play');
    play.setAttribute('aria-label', local('播放', 'Play'));
    movie.addEventListener('error', () => {
      if (video !== movie) return;
      status.textContent = local('视频暂时无法播放。', 'This video is temporarily unavailable.');
      status.hidden = false;
    });
    movie.addEventListener('ended', () => markWatched(ep), { once: true });
    frame.append(movie, cover, play);
    const details = el('div', 'cinema-player-details');
    details.append(el('small', 'cinema-kicker', lesson(ep) + ' · ' + duration(ep)),
      el('h2', '', ep.title[lang()]));
    const links = el('div', 'cinema-links');
    links.append(...venueButtons(ep, visit, { full: true }));
    const navigation = el('div', 'cinema-player-nav');
    const list = episodesIn(seriesFor(ep));
    const index = list.indexOf(ep);
    for (const [offset, label] of [[-1, local('← 上一集', '← Previous')], [1, local('下一集 →', 'Next →')]]) {
      const item = list[index + offset];
      const link = button(label, () => show(item), 'cinema-chip');
      link.disabled = !item || !isReleased(item);
      navigation.append(link);
    }
    details.append(links, navigation, status);
    body.replaceChildren(frame, details);
    if (start) play.click();
  }

  if (episodes.length === 1) show(episodes[0], autoplay);
  else {
    const menu = el('div', 'cinema-player-details');
    menu.append(el('h2', '', local('看讲解', 'Watch explainer')));
    for (const ep of episodes) menu.append(button(lesson(ep) + ' · ' + ep.title[lang()], () => show(ep), 'cinema-chip'));
    body.append(menu);
  }
}
