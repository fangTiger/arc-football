import { lang, t } from '../i18n-city-common.js';
import { layoutLabels } from '../label-layout.js';
import { createMapLabels, localizeMapLabel } from '../map-labels.js';
import { createSpectacleLabels } from '../spectacle-labels.js';

const seenKey = 'arc-city-ambient-seen';
// 由地图传入共用标注，夜景分块无需回引地图入口。
const labelComponents = { layoutLabels, createMapLabels, localizeMapLabel, createSpectacleLabels };

export function createAmbientEntry({ camera, controls, motion, canStart, placeForKind, places, hud, getSpectacles }) {
  const button = document.createElement('button');
  button.id = 'city-ambient-toggle';
  button.type = 'button';
  button.setAttribute('aria-keyshortcuts', 'N');
  const icon = document.createElement('span');
  icon.className = 'city-ambient-icon';
  icon.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  button.append(icon, label);
  const toolbar = document.getElementById('tools');
  const tour = toolbar.querySelector('.city-tour');
  const startTour = tour.onclick;
  tour.onclick = () => { stop(); startTour(); };
  tour.after(button);
  const hint = document.createElement('aside');
  hint.className = 'city-ambient-hint city-glass';
  hint.hidden = true;
  const invite = document.createElement('button');
  invite.type = 'button';
  invite.onclick = () => start(button);
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = '×';
  dismiss.onclick = () => {
    hideHint();
    button.focus({ preventScroll: true });
  };
  hint.append(invite, dismiss);
  hud.attachAmbientHint(hint);
  const listeners = new AbortController();
  const { signal } = listeners;
  const desktop = matchMedia('(pointer: coarse), (max-width: 650px)');
  let session, fullscreenPending, fullscreenOwned = false, hintTimer;
  let seen = document.documentElement.dataset.promoCapture === '';
  try { seen ||= localStorage.getItem(seenKey) === 'seen'; } catch { /* 仍可在当前页面记住。 */ }

  function remember() {
    if (seen) return;
    seen = true;
    try { localStorage.setItem(seenKey, 'seen'); } catch { /* 仍可在当前页面记住。 */ }
  }

  function hideHint() {
    hint.hidden = true;
    clearTimeout(hintTimer);
  }

  function positionHint() {
    if (hint.hidden) return;
    const anchor = button.getBoundingClientRect();
    const left = Math.max(12, Math.min(anchor.left, innerWidth - hint.offsetWidth - 12));
    hint.style.left = left + 'px';
    hint.style.top = anchor.bottom + 10 + 'px';
  }

  const unavailable = () => desktop.matches || !canStart() ||
    document.querySelector('dialog[open]') || document.body.classList.contains('lookup-open');

  function offerHint() {
    if (seen || session || !hud.guideComplete || hud.tv() || document.hidden || unavailable() ||
        document.querySelector('#city-boot:not([data-phase="ready"])') || !button.offsetWidth) return;
    remember();
    hint.hidden = false;
    positionHint();
    hintTimer = setTimeout(hideHint, 8000);
  }

  function localize() {
    const zh = lang() === 'zh';
    label.textContent = t('cityAmbient');
    button.title = t('cityAmbientTitle');
    invite.textContent = zh ? '试试夜景：自动巡城，适合挂着看 · 按 N'
      : 'Try night mode for an automatic city tour · Press N';
    dismiss.setAttribute('aria-label', zh ? '关闭夜景提示' : 'Dismiss night mode tip');
    positionHint();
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
    if (session || unavailable()) return false;
    const current = session = { focus };
    fullscreen();
    void import('./night-mode.js').then(({ createAmbientMode }) => {
      if (session !== current) return;
      current.mode = createAmbientMode({ camera, controls, motion, placeForKind, places, labelComponents: { ...labelComponents, getSpectacles },
        tour, toggle: button, exit: () => stop(true) });
      remember();
      hideHint();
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
      else if (session.mode?.handleKey(event)) return;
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
  window.addEventListener('resize', positionHint, { signal });
  window.addEventListener('pagehide', () => stop(), { signal });
  localize();

  return {
    get running() { return Boolean(session?.mode); },
    update(now) { offerHint(); session?.mode?.update(now); },
    events(compound, whales) { session?.mode?.events(compound, whales); },
    localize, stop,
    dispose() { stop(); hideHint(); listeners.abort(); tour.onclick = startTour; button.remove(); hint.remove(); },
  };
}
