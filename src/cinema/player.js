import { lang } from '../world/i18n-city.js';
import { episodesIn, isReleased, mediaUrls, seriesFor } from './catalog.js';
import { lesson, posterImage } from './poster.js';
import { button, duration, el, local, markWatched, venueButtons } from './ui.js';
import './player.css';

let activeClose;

export function openPlayer(episodes, { place, go, signal, onClose, onSelect }) {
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
    video.pause();
    video.removeAttribute('src');
    for (const track of video.querySelectorAll('track')) track.removeAttribute('src');
    video.load();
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
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }, { ...options, capture: true });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); }, options);
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); }, options);

  function visit(id, params) {
    close();
    go(id, params);
  }

  function show(ep) {
    const urls = mediaUrls(ep);
    if (!urls) return;
    current = ep;
    stopVideo();
    onSelect?.(ep);
    const frame = el('div', 'cinema-frame');
    const movie = video = el('video');
    movie.preload = 'none';
    movie.playsInline = true;
    movie.crossOrigin = 'anonymous';
    const cover = posterImage(ep);
    cover.loading = 'eager';
    const syncPoster = () => { if (current === ep && cover.naturalWidth) movie.poster = cover.src; };
    cover.addEventListener('load', syncPoster);
    syncPoster();
    const tracks = ['zh', 'en'].map(language => {
      const track = el('track');
      track.kind = 'subtitles';
      track.srclang = language;
      track.label = language === 'zh' ? '中文' : 'English';
      track.default = language === lang();
      movie.append(track);
      return track;
    });
    const status = el('p', 'cinema-player-error');
    status.setAttribute('role', 'status');
    status.hidden = true;
    const play = button('▶', () => {
      play.hidden = true;
      cover.hidden = true;
      movie.controls = true;
      movie.src = urls.video;
      for (const track of tracks) track.src = urls[track.srclang];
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
      el('h2', '', ep.title[lang()]), el('p', '', ep.title[local('en', 'zh')]));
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
  }

  if (episodes.length === 1) show(episodes[0]);
  else {
    const menu = el('div', 'cinema-player-details');
    menu.append(el('h2', '', local('看讲解', 'Watch explainer')));
    for (const ep of episodes) menu.append(button(lesson(ep) + ' · ' + ep.title[lang()], () => show(ep), 'cinema-chip'));
    body.append(menu);
  }
}
