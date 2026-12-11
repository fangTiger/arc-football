import { t } from '../i18n-city-common.js';

export function createAmbientEntry({ camera, controls, motion, canStart, placeForKind, lighthouse }) {
  const button = document.createElement('button');
  button.id = 'city-ambient-toggle';
  button.type = 'button';
  button.setAttribute('aria-keyshortcuts', 'N');
  const toolbar = document.getElementById('tools');
  toolbar.querySelector('.city-tour').after(button);
  const listeners = new AbortController();
  const { signal } = listeners;
  const desktop = matchMedia('(pointer: coarse), (max-width: 650px)');
  let session, fullscreenPending, fullscreenOwned = false;

  function localize() {
    button.textContent = t('cityAmbient');
    button.title = t('cityAmbientTitle');
    session?.mode?.localize();
  }

  function stop(restoreFocus = false) {
    if (!session) return;
    const current = session;
    session = null;
    current.mode?.dispose();
    if (restoreFocus && current.focus?.isConnected) current.focus.focus({ preventScroll: true });
    void exitFullscreen();
  }

  function exitFullscreen() {
    if (!fullscreenOwned) return;
    fullscreenOwned = false;
    if (document.fullscreenElement === document.documentElement) return document.exitFullscreen().catch(() => {});
  }

  function fullscreen() {
    if (fullscreenPending || document.fullscreenElement || !document.fullscreenEnabled) return;
    // 在点击或按键的同一调用栈内使用浏览器授予的全屏权限。
    fullscreenPending = document.documentElement.requestFullscreen().then(() => {
      fullscreenOwned = document.fullscreenElement === document.documentElement;
      if (!session) return exitFullscreen();
    }).catch(() => {}).finally(() => { fullscreenPending = null; });
  }

  function start(focus) {
    if (session || desktop.matches || !canStart() || document.querySelector('dialog[open]') ||
        document.body.classList.contains('lookup-open')) return false;
    const current = session = { focus };
    fullscreen();
    void import('./night-mode.js').then(({ createAmbientMode }) => {
      if (session !== current) return;
      current.mode = createAmbientMode({ camera, controls, motion, placeForKind, lighthouse, exit: () => stop(true) });
    }).catch(error => {
      if (session === current) stop(true);
      console.warn('夜景模式加载失败：', error);
    });
    return true;
  }

  button.onclick = () => start(button);
  window.addEventListener('keydown', event => {
    if (session) {
      if (event.key === 'Escape') stop(true);
      else {
        session.mode?.reveal();
        // 保留退出按钮自身的键盘激活。
        if (event.target?.id === 'city-ambient-exit' && ['Enter', ' '].includes(event.key)) return;
        if (event.key === 'Tab') session.mode?.focusExit();
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
        event.target?.closest?.('input, textarea, select, [contenteditable]') || event.key.toLowerCase() !== 'n') return;
    if (start(document.activeElement)) event.preventDefault();
  }, { capture: true, signal });
  document.addEventListener('fullscreenchange', () => {
    if (fullscreenOwned && !document.fullscreenElement) {
      fullscreenOwned = false;
      stop(true);
    }
  }, { signal });
  desktop.addEventListener('change', () => { if (desktop.matches) stop(); }, { signal });
  window.addEventListener('pagehide', () => stop(), { signal });
  localize();

  return {
    get running() { return Boolean(session?.mode); },
    update(now) { session?.mode?.update(now); },
    events(compound, whales) { session?.mode?.events(compound, whales); },
    localize, stop,
    dispose() { stop(); listeners.abort(); button.remove(); },
  };
}
