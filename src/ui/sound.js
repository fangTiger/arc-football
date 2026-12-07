// 声音开关由所有场景共用。
import { createAudio } from '../audio/sound.js';
import { bus } from '../bus.js';
import { t } from '../i18n.js';

export let soundControls;

export function createSoundControls(options) {
  const ICON = {
    on: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    off: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    music: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 18V6l11-2v12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor"/><circle cx="17.5" cy="16" r="2.6" fill="currentColor"/></svg>',
  };
  function soundButtons(st = audio.state()) {
    document.getElementById('soundHint').hidden = !(st.enabled && !st.running);
    const sb = document.getElementById('soundBtn'), mb = document.getElementById('musicBtn');
    const on = st.enabled && st.running, armed = st.enabled && !st.running;
    sb.innerHTML = on || armed ? ICON.on : ICON.off; sb.setAttribute('aria-pressed', String(on)); sb.classList.toggle('armed', armed);
    sb.title = sb.ariaLabel = t(on ? 'soundOn' : 'soundOff');
    mb.innerHTML = ICON.music; mb.setAttribute('aria-pressed', String(st.music && on)); mb.classList.toggle('off', !st.music);
    mb.title = mb.ariaLabel = t(st.music ? 'musicOn' : 'musicOff') + (st.track ? ' · ♪ ' + st.track : '');
    const np = document.getElementById('nowPlaying'); const txt = on && st.music && st.track ? '♪ ' + st.track : '';
    if (np.textContent !== txt) np.textContent = txt;
    bus.emit('mute', !st.enabled);
  }
  const audio = soundControls = createAudio({ ...options, onChange: soundButtons });
  document.getElementById('soundBtn').addEventListener('click', () => audio.toggle());
  document.getElementById('musicBtn').addEventListener('click', () => audio.toggleMusic());
  document.getElementById('nowPlaying').addEventListener('click', () => audio.nextTrack());
  document.getElementById('soundHint').addEventListener('click', () => audio.enable(true));
  soundButtons();
  bus.on('lang', () => soundButtons());
  return audio;
}
