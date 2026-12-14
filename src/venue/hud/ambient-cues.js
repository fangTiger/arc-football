import { Vector3 } from 'three';
import { t } from '../../world/i18n-city.js';

const seenKey = 'arc-venue-ambient-hint';
let seen = false;

export function createAmbientCues(overlay, select, hintDetail) {
  const markers = [];
  const layer = document.createElement('div');
  layer.className = 'venue-transaction-markers';
  overlay.querySelector('.venue-hud').before(layer);
  const projected = new Vector3();
  const desktop = matchMedia('(min-width: 900px) and (min-height: 600px)');
  const capture = document.documentElement.dataset.promoCapture === '';
  let hint, timeout, used = 0, painted = 0, active = false, checked = false;

  function stopHint() {
    clearTimeout(timeout);
    hint?.remove();
    hint = undefined;
  }

  function localize() {
    if (hint) hint.textContent = [t('venueAmbientHint'), hintDetail?.()].filter(Boolean).join('\n');
    for (const { button } of markers) button.setAttribute('aria-label', t('venueTransactionMarker'));
  }

  function createMarker() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'venue-transaction-marker';
    button.setAttribute('aria-label', t('venueTransactionMarker'));
    const marker = { button, point: new Vector3(), action: null, diameter: 0 };
    button.onclick = () => select(marker.action);
    layer.append(button);
    return marker;
  }

  function showHint() {
    if (capture || !desktop.matches || seen || checked) return;
    checked = true;
    try { if (localStorage.getItem(seenKey) === 'seen') return; } catch { /* 禁用存储时用本页状态 */ }
    hint = document.createElement('p');
    hint.className = 'venue-ambient-hint';
    hint.setAttribute('role', 'status');
    overlay.append(hint);
    localize();
    seen = true;
    try { localStorage.setItem(seenKey, 'seen'); } catch { /* 禁用存储时用本页状态 */ }
    timeout = setTimeout(stopHint, 6500);
  }

  return {
    resume() { active = true; },
    mark(action, point, diameter = 66, lift = 0) {
      if (!active || !desktop.matches || !action?.ref) return;
      const marker = markers[used] ??= createMarker();
      used++;
      if (capture && marker.action !== action) {
        marker.button.dataset.promoTx = action.ref.tx ?? '';
        marker.button.dataset.promoEvent = JSON.stringify(window.__debug?.promoDescribe?.(action) ?? null);
      }
      marker.action = action;
      if (marker.diameter !== diameter) {
        marker.diameter = diameter;
        marker.button.style.width = marker.button.style.height = diameter + 'px';
      }
      marker.point.copy(point).y += lift;
    },
    paint(camera, canvas, transitioning) {
      if (!active) return;
      if (!transitioning) showHint();
      const count = transitioning ? 0 : used;
      const width = count ? canvas.clientWidth / 2 : 0, height = count ? canvas.clientHeight / 2 : 0;
      if (count) camera.updateMatrixWorld();
      for (let i = 0; i < count; i++) {
        const { button, point } = markers[i];
        projected.copy(point).project(camera);
        button.hidden = Math.abs(projected.x) > .98 || Math.abs(projected.y) > .98 || Math.abs(projected.z) > 1;
        if (button.hidden) continue;
        button.style.transform = `translate(${(1 + projected.x) * width}px, ${(1 - projected.y) * height}px) translate(-50%, -50%)`;
      }
      for (let i = count; i < painted; i++) markers[i].button.hidden = true;
      painted = count;
      used = 0;
    },
    localize,
    suspend() {
      active = false;
      used = painted = 0;
      stopHint();
      for (const { button } of markers) button.hidden = true;
    },
  };
}
