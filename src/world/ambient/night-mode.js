import { MathUtils, Vector3 } from 'three';
import { lang, t } from '../i18n-city-common.js';
import { createCutGate } from './events.js';
import { createAmbientLabels } from './labels.js';
import { createPatrol, createPatrolFocus } from './patrol.js';
import './style.css';

const entryDuration = 4000, cutDuration = 5000, returnDuration = 3000;
const captionDuration = 4200;
const fadeDelay = 2500;

export function createAmbientMode({ camera, controls, motion, placeForKind, places, layoutLabels, exit }) {
  const overlay = document.createElement('div');
  overlay.className = 'city-ambient-overlay';
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'city-ambient-exit';
  button.onclick = exit;
  const caption = document.createElement('p');
  caption.hidden = true;
  caption.className = 'city-ambient-caption';
  caption.setAttribute('role', 'status');
  const title = document.createElement('strong');
  const district = document.createElement('span');
  const amount = document.createElement('span');
  amount.className = 'city-ambient-amount';
  caption.append(title, district, amount);
  overlay.append(button, caption);
  const labels = createAmbientLabels(overlay, places, layoutLabels);
  document.body.append(overlay);
  document.body.classList.add('city-ambient');

  const saved = {
    position: camera.position.clone(), rotation: camera.quaternion.clone(), target: controls.target.clone(),
    fov: camera.fov, near: camera.near,
  };
  const resume = controls.pauseForAmbient();
  const listeners = new AbortController();
  const { signal } = listeners;
  const patrol = createPatrol(), select = createCutGate(placeForKind);
  const focus = createPatrolFocus(Object.values(places));
  const target = saved.target.clone();
  let last = performance.now(), entry = 0, elapsed = 0, cut, subtitle, hide, lock, requesting;

  function captionText({ place, amount: value, symbol }) {
    const area = places[place]?.district;
    title.textContent = place === 'sea' ? (lang() === 'zh' ? '外海' : 'Open Sea') : t('cityPlace_' + place);
    district.textContent = area ? ' · ' + t(area === 'center' ? 'cityDistrictCenter' : 'cityPlace_' + area) : '';
    amount.textContent = symbol ? new Intl.NumberFormat(lang(), { maximumFractionDigits: 2 }).format(value) + ' ' + symbol : '';
    amount.hidden = !symbol;
  }

  function localize() {
    button.textContent = t('cityAmbientExit');
    labels.localize();
    if (subtitle) captionText(subtitle);
  }

  function reveal() {
    overlay.classList.add('show-exit');
    clearTimeout(hide);
    hide = setTimeout(() => {
      overlay.classList.remove('show-exit');
      button.blur();
    }, fadeDelay);
  }

  async function keepAwake() {
    if (signal.aborted || document.hidden || requesting || lock && !lock.released) return;
    requesting = true;
    try {
      const next = await navigator.wakeLock?.request('screen');
      if (signal.aborted || document.hidden) await next?.release();
      else lock = next;
    } catch { /* 浏览器可拒绝常亮，巡游仍可继续。 */ }
    finally { requesting = false; }
  }

  function eventView(event) {
    if (event.place === 'sea') {
      const landing = new Vector3(...event.position);
      const lighthouse = places.lighthouse.at;
      const heading = landing.clone().sub(lighthouse).setY(0);
      const span = heading.length();
      heading.normalize();
      // 从光束的侧面把灯塔、海面落点和港湾收进同一画面。
      const target = landing.clone().lerp(lighthouse, .43);
      const position = target.clone().addScaledVector(heading, .3 * span)
        .addScaledVector(new Vector3(-heading.z, 0, heading.x), .95 * span + 220);
      position.y += 110 + .33 * span;
      return { position, target, fov: 46 };
    }
    const view = controls.pose(event.place, { ambient: true });
    return { position: new Vector3(...view.pos), target: new Vector3(...view.target), fov: view.fov };
  }

  function frame(from, to = from, blend = 0, lift = 0) {
    camera.position.lerpVectors(from.position, to.position, blend);
    camera.position.y += lift * Math.sin(Math.PI * blend);
    target.lerpVectors(from.target, to.target, blend);
    camera.fov = MathUtils.lerp(from.fov, to.fov, blend);
    camera.near = MathUtils.clamp(camera.position.distanceTo(target) * .12, 3, 100);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function moveCamera(now, dt) {
    const reduced = motion.matches;
    if (cut) {
      const age = now - cut.at;
      if (age < cutDuration) {
        frame(cut.view);
        return;
      }
      if (!reduced && age < cutDuration + returnDuration) {
        frame(cut.view, cut.from, MathUtils.smoothstep(age, cutDuration, cutDuration + returnDuration), 240);
        return;
      }
      cut = null;
    }
    if (reduced) frame(saved);
    else {
      if (entry < entryDuration) entry += dt;
      else elapsed += dt;
      frame(saved, patrol(elapsed), MathUtils.smoothstep(entry, 0, entryDuration), 260);
    }
  }

  function updateCaption(now) {
    if (subtitle && now >= subtitle.at + subtitle.duration) subtitle = null;
    if (!subtitle && !cut && (motion.matches || entry >= entryDuration)) {
      const place = focus(camera, target, now);
      if (place) {
        subtitle = { place, at: now, duration: captionDuration };
        captionText(subtitle);
      }
    }
    caption.hidden = !subtitle;
    if (!subtitle) return;
    const age = now - subtitle.at;
    caption.style.opacity = motion.matches ? 1
      : MathUtils.smoothstep(age, 0, 420) * (1 - MathUtils.smoothstep(age, subtitle.duration - 700, subtitle.duration));
  }

  window.addEventListener('pointermove', reveal, { passive: true, signal });
  document.addEventListener('visibilitychange', keepAwake, { signal });
  localize();
  void keepAwake();

  return {
    localize, reveal,
    focusExit() { button.focus({ preventScroll: true }); },
    events(compound, whales) {
      const event = select([...whales.map(payload => ({ kind: 'whale', payload })), ...compound.filter(item => item.kind !== 'whale')], performance.now());
      if (!event) return;
      cut = { ...event, view: eventView(event), at: performance.now(),
        from: { position: camera.position.clone(), target: target.clone(), fov: camera.fov } };
      subtitle = { ...event, at: cut.at, duration: cutDuration };
      captionText(subtitle);
    },
    update(now) {
      const dt = Math.min(100, now - last);
      last = now;
      moveCamera(now, dt);
      updateCaption(now);
      labels.update(camera, target, caption, button);
    },
    dispose() {
      listeners.abort();
      clearTimeout(hide);
      void lock?.release().catch(() => {});
      overlay.remove();
      document.body.classList.remove('city-ambient');
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.rotation);
      camera.fov = saved.fov;
      camera.near = saved.near;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      resume();
    },
  };
}
