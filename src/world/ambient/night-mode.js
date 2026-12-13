import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { t } from '../i18n-city-common.js';
import { createCutGate } from './events.js';
import { createAmbientLabels } from './labels.js';
import { createPatrol, createPatrolFocus } from './patrol.js';
import './style.css';

const entryDuration = 4000, cutDuration = 5000;
const highlightDuration = 4200, fadeDelay = 2500;
const turnRate = MathUtils.degToRad(30) / 1000;
const ease = (age, duration) => MathUtils.smootherstep(age, 0, duration);

export function createAmbientMode({ camera, controls, motion, placeForKind, places, labelComponents, tour, toggle, exit }) {
  const overlay = document.createElement('div');
  overlay.className = 'city-ambient-overlay';
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'city-ambient-exit';
  button.onclick = exit;
  const buttons = document.createElement('div');
  buttons.className = 'city-ambient-actions';
  buttons.append(tour, button);
  overlay.append(buttons);
  const labels = createAmbientLabels(overlay, places, labelComponents);
  document.body.append(overlay);
  document.body.classList.add('city-ambient');

  const view = () => ({ position: camera.position.clone(), target: controls.target.clone(), fov: camera.fov });
  const tourView = controls.touring ? view() : null;
  // 从正在播放的导览画面接手，退出时回到导览前的地图路由。
  if (tourView) controls.route({ focus: new URLSearchParams(location.search).get('focus') }, true);
  const saved = {
    ...view(), rotation: camera.quaternion.clone(), near: camera.near,
  };
  const resume = controls.pauseForAmbient();
  const listeners = new AbortController();
  const { signal } = listeners;
  const patrol = createPatrol(), select = createCutGate(placeForKind);
  const focus = createPatrolFocus(Object.values(places));
  const target = saved.target.clone();
  const look = new Matrix4(), heading = new Quaternion(), goal = new Quaternion();
  const entryView = tourView ?? saved;
  if (tourView && !motion.matches) {
    camera.position.copy(tourView.position);
    camera.lookAt(tourView.target);
  }
  let last = performance.now(), entry = 0, elapsed = 0, cut, pending, hide, lock, requesting;
  let focused, focusUntil, highlighted, lastEvent;

  function localize() {
    button.textContent = t('cityAmbientExit');
    labels.localize();
  }

  function reveal() {
    overlay.classList.add('show-exit');
    clearTimeout(hide);
    hide = setTimeout(() => {
      overlay.classList.remove('show-exit');
      if (buttons.contains(document.activeElement)) document.activeElement.blur();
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

  function aim(shot, rotation) {
    return rotation.setFromRotationMatrix(look.lookAt(shot.position, shot.target, camera.up));
  }

  function frame(dt, from, to = from, blend = 0, lift = 0) {
    camera.position.lerpVectors(from.position, to.position, blend);
    camera.position.y += lift * 4 * blend * (1 - blend);
    // 朝向独立于机位插值，避免跨越近处注视点时产生急转。
    aim(from, heading);
    if (to !== from) heading.slerp(aim(to, goal), blend);
    if (motion.matches) camera.quaternion.copy(heading);
    else camera.quaternion.rotateTowards(heading, turnRate * dt);
    const distance = MathUtils.lerp(from.position.distanceTo(from.target), to.position.distanceTo(to.target), blend);
    target.set(0, 0, -distance).applyQuaternion(camera.quaternion).add(camera.position);
    camera.fov = MathUtils.lerp(from.fov, to.fov, blend);
    camera.near = MathUtils.clamp(distance * .12, 3, 100);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function advance(dt) {
    elapsed += dt;
    return patrol(elapsed);
  }

  function moveCamera(dt) {
    const reduced = motion.matches;
    if (!reduced && entry < entryDuration) {
      entry += dt;
      frame(dt, entryView, advance(dt), ease(entry, entryDuration), 260);
      return;
    }
    if (pending) {
      const view = eventView(pending);
      const distance = camera.position.distanceTo(view.position);
      const rotation = camera.quaternion.angleTo(aim(view, goal));
      const travel = reduced ? 0 : Math.max(3400, distance * 3.2, 1.875 * rotation / turnRate);
      cut = { event: pending, view, travel, age: 0, lift: Math.min(620, distance * .18) };
      pending = null;
    }
    if (cut) {
      const { event, view, travel, lift } = cut;
      const age = cut.age += dt, end = travel + cutDuration;
      if (!reduced && age < travel) {
        frame(dt, advance(dt), view, ease(age, travel), lift);
        return;
      }
      if (age < end) {
        frame(dt, view);
        return event;
      }
      if (!reduced && age < end + travel) {
        frame(dt, view, advance(dt), ease(age - end, travel), lift);
        return;
      }
      cut = null;
    }
    frame(dt, reduced ? saved : advance(dt));
  }

  function updateLabels(now, event) {
    if (cut || now >= focusUntil) focused = null;
    if (!cut && (motion.matches || entry >= entryDuration)) {
      const place = focus(camera, target, now);
      if (place) {
        focused = place;
        focusUntil = now + highlightDuration;
      }
    }
    const id = event?.place ?? focused;
    if (id !== highlighted || event !== lastEvent) {
      labels.highlight(id, event);
      highlighted = id;
      lastEvent = event;
    }
    labels.update(camera, target, buttons, now);
  }

  window.addEventListener('pointermove', reveal, { passive: true, signal });
  document.addEventListener('visibilitychange', keepAwake, { signal });
  localize();
  void keepAwake();

  return {
    localize,
    handleKey(event) {
      reveal();
      if (event.key === 'Tab') {
        const next = document.activeElement === button ? tour : button;
        next.focus({ preventScroll: true });
      }
      // 保留两个模式按钮自身的键盘激活。
      return buttons.contains(event.target) && ['Enter', ' '].includes(event.key);
    },
    events(compound, whales) {
      if (cut || pending) return;
      pending = select([...whales.map(payload => ({ kind: 'whale', payload })), ...compound.filter(item => item.kind !== 'whale')], performance.now());
    },
    update(now) {
      const dt = MathUtils.clamp(now - last, 0, 100);
      last = now;
      updateLabels(now, moveCamera(dt));
    },
    dispose() {
      listeners.abort();
      clearTimeout(hide);
      void lock?.release().catch(() => {});
      const focusTour = document.activeElement === tour;
      toggle.before(tour);
      overlay.remove();
      document.body.classList.remove('city-ambient');
      if (focusTour) tour.focus({ preventScroll: true });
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
