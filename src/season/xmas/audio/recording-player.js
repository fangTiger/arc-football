import { isNewYearPhase, newYearRecording, recordingPlaylistForPhase } from './recordings.js';

const QUIET_TIME = 3000;
const PLAY_GESTURES = ['pointerdown', 'pointerup', 'click', 'keydown'];

export function createRecordingPlayer(onFallback, saved = {}) {
  let { queue, newYear = false, track, position = 0 } = saved;
  const { failed = new Set() } = saved;
  let loadedTrack;
  let media, source, destination, output, fadeTimer;
  let unsupported = false, blocked = false, attempt = 0;

  function pause(fade = false) {
    output = undefined;
    blocked = false;
    attempt++;
    clearTimeout(fadeTimer);
    if (fade && media && !media.paused) {
      fadeTimer = setTimeout(() => media?.pause(), QUIET_TIME);
    } else media?.pause();
  }

  function disconnect() {
    pause();
    if (destination) source.disconnect();
    destination = undefined;
  }

  function release() {
    disconnect();
    if (!media) return;
    media.removeEventListener('ended', onEnded);
    media.removeEventListener('error', onError);
    media.removeAttribute('src');
    media.load();
    media = source = loadedTrack = undefined;
  }

  function next() {
    track = loadedTrack = undefined;
    position = 0;
    selectTrack();
    if (output) resume(output);
  }

  function selectTrack() {
    if (track || unsupported) return;
    track = queue?.shift();
    if (track && track !== newYearRecording) queue.push(track);
  }

  function failTrack() {
    if (!track) return;
    failed.add(track);
    queue = queue.filter(recording => recording !== track);
    next();
  }

  function onEnded() { if (loadedTrack === track && media.ended) next(); }
  function onError() { if (loadedTrack === track && media.error) failTrack(); }

  function play() {
    const id = ++attempt;
    void media.play().catch(error => {
      // 换曲、暂停和卸载都可能取消仍在等待的播放请求。
      if (id !== attempt || !output || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') blocked = true;
      else failTrack();
    });
  }

  function resume(mix) {
    clearTimeout(fadeTimer);
    output = mix;
    selectTrack();
    if (!track) {
      release();
      onFallback();
      return;
    }
    if (!media) {
      try {
        media = new Audio();
        source = mix.context.createMediaElementSource(media);
      } catch {
        // 浏览器无法为任何录音建立 WebAudio 连接时启用合成后备。
        unsupported = true;
        track = undefined;
        release();
        onFallback();
        return;
      }
      media.preload = 'auto';
      media.addEventListener('ended', onEnded);
      media.addEventListener('error', onError);
    }
    if (destination !== mix.dryDestination) {
      destination = mix.dryDestination;
      source.connect(destination);
    }
    if (loadedTrack !== track || media.ended) {
      loadedTrack = track;
      media.src = track.src;
      if (position > 0) {
        media.currentTime = position;
        position = 0;
      }
      play();
    } else if (media.paused) play();
  }

  function retryBlocked() {
    if (!blocked || !output) return;
    blocked = false;
    play();
  }

  const gestures = globalThis.window;
  for (const type of PLAY_GESTURES) gestures?.addEventListener(type, retryBlocked, true);

  return {
    get track() { return track; },
    get playing() { return !!media && !media.paused && !media.ended && media.readyState >= 2; },
    setPhase(phase, restart = false) {
      const enteringNewYear = isNewYearPhase(phase);
      const replace = !queue || (enteringNewYear && (!newYear || restart));
      if (replace) {
        queue = recordingPlaylistForPhase(phase).filter(recording => !failed.has(recording));
        track = loadedTrack = undefined;
        position = 0;
      } else if (!enteringNewYear && newYear) {
        queue = queue.filter(recording => recording !== newYearRecording);
      }
      newYear = enteringNewYear;
      return replace;
    },
    resume, pause, disconnect, next,
    dispose(preservePosition) {
      // 场景回收后只保留歌单数据和时间，回城时再创建媒体元素。
      const playback = preservePosition && track ? {
        queue, newYear, track, failed, position: media && loadedTrack === track ? media.currentTime : position,
      } : undefined;
      release();
      track = undefined;
      for (const type of PLAY_GESTURES) gestures?.removeEventListener(type, retryBlocked, true);
      return playback;
    },
  };
}
