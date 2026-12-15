import { episodesIn, isReleased, mediaUrls, seriesFor } from '../../cinema/catalog.js';
import { button, clearMovie, createMovie, el, local, markWatched, setTrackSource, venueButtons } from '../../cinema/ui.js';
import { playEpisodes } from '../../cinema/open.js';
import { soundControls } from '../../ui/sound.js';
import { lang } from '../../world/i18n-city.js';

const timestamp = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

export function createScreening(context, room, program) {
  const root = el('div', 'cinema-screen');
  const { movie, tracks } = createMovie('cinema-screen-video');
  const play = button('▶', () => {
    if (room) start();
    else playEpisodes([selected], { ...context, onSelect: select, onClose: program.refreshWatched });
  }, 'cinema-screen-play');
  const controls = el('div', 'cinema-screen-controls');
  const captions = el('div', 'cinema-screen-captions');
  const status = el('p', 'cinema-screen-status');
  const toggle = button('', () => {
    if (movie.paused) playMovie();
    else movie.pause();
  });
  const seek = el('input');
  seek.type = 'range';
  seek.min = '0';
  seek.step = '.1';
  seek.oninput = () => { movie.currentTime = Number(seek.value); };
  const time = el('span', 'cinema-screen-time');
  const previous = button('', () => changeEpisode(-1));
  const next = button('', () => changeEpisode(1));
  const subtitles = el('select');
  const links = el('div', 'cinema-links');
  const fullscreen = button('', () => {
    void movie.requestFullscreen().catch(() => {
      status.textContent = local('无法进入全屏。', 'Fullscreen is unavailable.');
    });
  });
  status.setAttribute('role', 'status');
  controls.append(toggle, seek, time, subtitles, previous, next, links, fullscreen);
  root.append(movie, play, captions, status, controls);

  let selected, active = false, language, videoLanguage, captionLanguage, nativeCaptions, idleTimer, request = 0;
  let visitEvents;

  function adjacent(offset) {
    if (!selected) return;
    const list = episodesIn(seriesFor(selected));
    return list[list.indexOf(selected) + offset];
  }

  function changeEpisode(offset) {
    select(adjacent(offset), true);
    start();
  }

  function select(ep, keepScreening = false) {
    if (!keepScreening) stop();
    selected = ep;
    room?.select(ep);
    program.highlight(ep);
    localize();
    play.hidden = !isReleased(ep) || active;
  }

  function paintProgress() {
    const duration = Number.isFinite(movie.duration) ? movie.duration : 0;
    seek.disabled = !duration;
    seek.max = String(duration);
    seek.value = String(movie.currentTime);
    time.textContent = timestamp(movie.currentTime) + ' / ' + timestamp(duration);
    toggle.textContent = movie.paused ? local('播放', 'Play') : local('暂停', 'Pause');
  }

  function paintCaptions() {
    const cues = active ? tracks.find(track => track.srclang === captionLanguage)?.track.activeCues : null;
    const text = Array.from(cues ?? [], cue => cue.text);
    captions.textContent = text.join('\n');
    captions.hidden = !text.length;
    if (document.fullscreenElement !== movie) return;
    // 浏览器全屏只显示视频元素，使用独立字幕轨显示当前语言的纯文本。
    nativeCaptions ??= movie.addTextTrack('subtitles', local('字幕', 'Captions'));
    for (const cue of Array.from(nativeCaptions.cues ?? [])) nativeCaptions.removeCue(cue);
    for (const cue of cues ?? []) {
      const plain = cue.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
      const caption = new VTTCue(cue.startTime, cue.endTime, plain);
      caption.snapToLines = false;
      caption.line = 86;
      nativeCaptions.addCue(caption);
    }
    nativeCaptions.mode = text.length ? 'showing' : 'hidden';
  }

  subtitles.onchange = () => setCaptions(subtitles.value);
  function setCaptions(value) {
    captionLanguage = value;
    for (const track of tracks) {
      track.track.mode = active && track.hasAttribute('src') && track.srclang === value ? 'hidden' : 'disabled';
    }
    paintCaptions();
  }

  function localize() {
    const currentLanguage = lang();
    if (language !== currentLanguage) {
      if (captionLanguage !== 'off') setCaptions(videoLanguage ?? currentLanguage);
      language = currentLanguage;
    }
    tracks[0].label = local('中文', 'Chinese');
    tracks[1].label = local('英语', 'English');
    play.setAttribute('aria-label', local('播放', 'Play'));
    controls.setAttribute('aria-label', local('放映控制', 'Screening controls'));
    seek.setAttribute('aria-label', local('播放进度', 'Playback position'));
    subtitles.setAttribute('aria-label', local('字幕', 'Captions'));
    subtitles.replaceChildren(new Option(local('字幕关闭', 'Captions off'), 'off'));
    if (videoLanguage !== 'en') subtitles.add(new Option(local('中文字幕', 'Chinese captions'), 'zh'));
    if (videoLanguage !== 'zh') subtitles.add(new Option(local('英语字幕', 'English captions'), 'en'));
    subtitles.value = captionLanguage;
    previous.textContent = local('上一集', 'Previous');
    previous.disabled = !isReleased(adjacent(-1));
    next.textContent = local('下一集', 'Next');
    next.disabled = !isReleased(adjacent(1));
    fullscreen.textContent = local('全屏', 'Fullscreen');
    fullscreen.hidden = !document.fullscreenEnabled;
    links.replaceChildren(...(selected ? venueButtons(selected, (...args) => context.go(...args)) : []));
    if (status.textContent) status.textContent = '';
    paintProgress();
  }

  function showControls() {
    controls.removeAttribute('data-idle');
    clearTimeout(idleTimer);
    if (active && !movie.paused) idleTimer = setTimeout(() => controls.setAttribute('data-idle', ''), 3000);
  }

  function playMovie() {
    const playing = request;
    void movie.play().catch(error => {
      if (active && request === playing && error.name !== 'AbortError') showError();
    });
  }

  function start() {
    const currentLanguage = lang();
    const urls = mediaUrls(selected, undefined, currentLanguage);
    if (!urls) return;
    request++;
    room.attachVideo(null);
    active = true;
    videoLanguage = urls.dub ? currentLanguage : undefined;
    program.setExpanded(false);
    soundControls?.setScreening(true);
    room.setScreening(true);
    play.hidden = true;
    controls.hidden = false;
    status.textContent = '';
    for (const track of tracks) setTrackSource(track, urls[track.srclang]);
    movie.src = urls.video;
    setCaptions(captionLanguage === 'off' ? 'off' : videoLanguage ?? captionLanguage);
    localize();
    playMovie();
    showControls();
    if (document.activeElement === document.body) toggle.focus({ preventScroll: true });
  }

  function stop() {
    if (!active) return false;
    active = false;
    request++;
    if (document.fullscreenElement === movie) void document.exitFullscreen().catch(() => {});
    movie.controls = false;
    if (nativeCaptions) nativeCaptions.mode = 'disabled';
    room.attachVideo(null);
    room.setScreening(false);
    soundControls?.setScreening(false);
    if (videoLanguage && captionLanguage !== 'off') captionLanguage = lang();
    videoLanguage = undefined;
    setCaptions(captionLanguage);
    clearMovie(movie);
    showControls();
    controls.hidden = true;
    play.hidden = false;
    status.textContent = '';
    return true;
  }

  function showError() {
    if (!active) return;
    stop();
    status.textContent = local('视频暂时无法播放。', 'This video is temporarily unavailable.');
    play.focus({ preventScroll: true });
  }

  tracks.forEach(track => track.track.addEventListener('cuechange', paintCaptions));
  for (const event of ['loadedmetadata', 'timeupdate', 'durationchange']) movie.addEventListener(event, paintProgress);
  for (const event of ['play', 'pause']) movie.addEventListener(event, () => { paintProgress(); showControls(); });
  movie.addEventListener('loadeddata', () => {
    if (active && movie.readyState >= movie.HAVE_CURRENT_DATA) room.attachVideo(movie);
  });
  movie.addEventListener('error', showError);
  movie.addEventListener('ended', () => {
    if (!active) return;
    markWatched(selected);
    program.refreshWatched();
  });
  controls.addEventListener('focusin', showControls);

  function bind(signal) {
    visitEvents?.abort();
    visitEvents = new AbortController();
    const options = { signal: visitEvents.signal };
    signal.addEventListener('abort', () => { stop(); visitEvents.abort(); }, options);
    for (const event of ['pointermove', 'pointerdown']) {
      addEventListener(event, () => { if (active) showControls(); }, options);
    }
    addEventListener('keydown', event => {
      if (event.key !== 'Escape' || (!active && !event.repeat)) return;
      event.stopImmediatePropagation();
      // 全屏时保留浏览器的原生 Esc，长按也不会跳过停止放映这一步。
      if (document.fullscreenElement === movie || event.repeat) return;
      event.preventDefault();
      stop();
      play.focus({ preventScroll: true });
    }, { ...options, capture: true });
    document.addEventListener('fullscreenchange', () => {
      movie.controls = document.fullscreenElement === movie;
      if (movie.controls) paintCaptions();
      else if (nativeCaptions) nativeCaptions.mode = 'disabled';
      showControls();
    }, options);
  }

  controls.hidden = captions.hidden = play.hidden = true;
  return { root, select, playEpisode(ep) { stop(); select(ep); start(); }, localize, bind, dispose: () => { stop(); visitEvents?.abort(); } };
}
