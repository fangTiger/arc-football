import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import './yule-entry.css';

let pending, queryUsed = false;

export function requestYuleFromCinema(back) {
  pending = { back, expires: performance.now() + 20_000 };
}

function frameCity(camera, target, phone, pause) {
  const resume = pause();
  const position = camera.position.clone(), quaternion = camera.quaternion.clone();
  const fov = camera.fov, view = camera.view ? { ...camera.view } : null;
  camera.position.set(target.x + 318, 180, target.z + 480);
  camera.lookAt(target);
  camera.fov = 35;
  function fit() {
    camera.setViewOffset(innerWidth, innerHeight, phone ? 0 : -innerWidth * .31,
      phone ? innerHeight * .23 : innerHeight * .08, innerWidth, innerHeight);
  }
  fit();
  window.addEventListener('resize', fit);
  return () => {
    window.removeEventListener('resize', fit);
    camera.position.copy(position);
    camera.quaternion.copy(quaternion);
    camera.fov = fov;
    if (view?.enabled) camera.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX, view.offsetY, view.width, view.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    resume();
  };
}

export function mountYuleEntry({ net, feed, canOpen, camera, target, phone, pause, audio }) {
  const text = () => lang() === 'zh' ? '链上壁炉' : 'Yule Log';
  const button = document.createElement('button'), night = document.createElement('button');
  const toolbar = document.getElementById('tools');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let visit, mode, disposed, nextUi = 0;
  button.type = night.type = 'button';
  button.id = 'city-yule-entry';
  button.className = 'city-yule-entry';
  toolbar?.append(button);
  function localize() { button.textContent = night.textContent = text(); }
  localize();
  const off = bus.on('lang', localize);

  function stop(returnToCinema = false) {
    const current = visit;
    visit = undefined;
    mode?.dispose();
    mode = undefined;
    current?.restore?.();
    if (returnToCinema && current?.back) current.back();
    else if (current?.focus?.isConnected) current.focus.focus({ preventScroll: true });
  }

  function open(focus, back) {
    if (disposed || visit || !canOpen()) return;
    const current = visit = { focus, back };
    audio?.citySfxOutput?.(true, 'yule');
    void import('./yule.js').then(({ mountYule }) => {
      if (visit !== current || !canOpen()) {
        if (visit === current) stop();
        return;
      }
      current.restore = frameCity(camera, target, phone, pause);
      mode = mountYule({ net, feed, audio, motion, close: () => stop(true) });
    }).catch(error => {
      console.warn('链上壁炉加载失败：', error);
      if (visit === current) stop(true);
    });
  }
  button.onclick = () => open(button);
  night.onclick = () => open(button);
  const pagehide = () => stop();
  window.addEventListener('pagehide', pagehide);
  return {
    get running() { return !!mode; },
    update(now) {
      if (now < nextUi) return;
      nextUi = now + 160;
      const available = canOpen();
      button.disabled = !available;
      const ambient = document.querySelector('.city-ambient-actions');
      if (ambient && night.parentNode !== ambient) ambient.append(night);
      if (!available) return;
      if (pending && now >= pending.expires) pending = undefined;
      if (pending) {
        const { back } = pending;
        pending = undefined;
        open(button, back);
      } else if (!queryUsed && new URLSearchParams(location.search).has('yule')) {
        queryUsed = true;
        open(button);
      }
    },
    stop,
    dispose() {
      disposed = true;
      stop();
      off();
      window.removeEventListener('pagehide', pagehide);
      button.remove();
      night.remove();
    },
  };
}
