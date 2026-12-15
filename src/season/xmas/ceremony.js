import { Object3D } from 'three';
import { bus } from '../../bus.js';
import { lang } from '../../i18n.js';
import { createCeremonyCountdown } from './countdown.js';

const smooth = n => { const t = Math.max(0, Math.min(1, n)); return t * t * (3 - 2 * t); };

export function createCeremony({ mode, date, tree, camera, pause, feed, stats }) {
  const root = document.createElement('section');
  root.className = 'xmas-ceremony';
  root.dataset.mode = mode;
  root.setAttribute('aria-label', lang() === 'zh' ? '圣诞树点灯仪式' : 'Christmas tree lighting');
  const panel = document.createElement('div');
  panel.className = 'xmas-ceremony-panel';
  const title = document.createElement('h2'), note = document.createElement('p'), number = document.createElement('div');
  const action = document.createElement('button'), skip = document.createElement('button');
  action.type = skip.type = 'button';
  action.className = 'xmas-switch-on';
  skip.className = 'xmas-ceremony-skip';
  number.className = 'xmas-countdown';
  note.setAttribute('aria-live', 'polite');
  panel.append(title, number, note, action);
  root.append(panel, skip);
  document.body.append(root);
  document.body.classList.add('xmas-staging');
  const resume = pause();
  const origin = camera.position.clone(), rotation = camera.quaternion.clone();
  const close = origin.clone().lerp(tree.target, .65);
  close.y = Math.max(tree.target.y + 90, close.y);
  const shot = new Object3D();
  const emit = (type, payload) => bus.emit('season:ceremony', { type, ...payload });
  const start = performance.now();
  let finished = false, armed = false, litAt, countdown, lastTick;
  const greeting = [24, 25].includes(date.getDate()) && date.getMonth() === 11;
  tree.reveal(0);

  function localize() {
    const zh = lang() === 'zh';
    action.textContent = zh ? '点亮全城' : 'Switch on the lights';
    skip.textContent = zh ? '跳过' : 'Skip';
    if (litAt != null) {
      title.textContent = greeting ? (zh ? '圣诞快乐 · 节日快乐' : 'Merry Christmas & Happy Holidays')
        : (zh ? '不夜城 · 节日快乐' : 'Happy Holidays from Night City');
      const best = stats()?.largest;
      const amount = best && new Intl.NumberFormat(zh ? 'zh' : 'en', { maximumFractionDigits: 6 }).format(best.amount);
      note.textContent = amount
        ? (zh ? `近一小时已观测最大额 · 一笔 ${amount} USDC 转账` : `Largest observed in the past hour · A ${amount} USDC transfer`)
        : (zh ? '每盏新亮的灯都是 Arc 上真实的一笔 USDC 转账。' : 'Every new light is a real USDC transfer on Arc.');
    } else {
      title.textContent = mode === 'short' ? '' : (zh ? '和链一起点灯' : 'Light the city with Arc');
      note.textContent = countdown?.seconds ? (zh ? '正在等待 Arc… 按整秒倒数' : 'Waiting for Arc… counting seconds')
        : lastTick?.block ? '#' + lastTick.block.toLocaleString(zh ? 'zh' : 'en')
        : mode === 'short' ? '' : (zh ? '和接下来 10 个 Arc 区块一起倒数' : 'Countdown with the next 10 Arc blocks');
    }
  }

  function finish(type) {
    if (finished) return;
    finished = true;
    tree.reveal(1);
    camera.position.copy(origin);
    camera.quaternion.copy(rotation);
    camera.updateMatrixWorld();
    resume();
    root.remove();
    document.body.classList.remove('xmas-staging');
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('click', onClick, true);
    emit(type);
  }
  function onKey(event) {
    if (event.target === action && !action.hidden && (event.key === ' ' || event.key === 'Enter')) return;
    if (event.target === skip && (event.key === ' ' || event.key === 'Enter')) return;
    // 音频已有的用户手势处理仍能收到事件。
    event.preventDefault();
    finish('skip');
  }
  function onClick(event) {
    if (event.target !== action) finish('skip');
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('click', onClick, true);
  action.hidden = true;
  action.onclick = () => {
    if (!armed || countdown) return;
    const latest = feed();
    countdown = createCeremonyCountdown({ head: latest?.head, now: performance.now(),
      connected: latest?.rpcOk !== false && Number.isSafeInteger(latest?.head) && latest.head > 0 });
    action.hidden = true;
    number.hidden = false;
    localize();
  };
  number.hidden = true;
  const light = now => {
    litAt = now;
    root.dataset.lit = '';
    number.hidden = true;
    localize();
    emit('lit');
  };
  localize();

  return {
    get active() { return !finished; },
    update(now) {
      if (finished) return;
      const elapsed = now - start;
      if (mode === 'short' && litAt == null && elapsed >= 250) light(now);
      if (mode === 'full' && !armed && elapsed >= 1500) {
        armed = true;
        action.hidden = false;
        emit('armed');
      }
      if (countdown && litAt == null) {
        countdown.feed(feed() ?? {}, now);
        const tick = countdown.next(now);
        if (tick) {
          lastTick = { ...tick, at: now };
          number.textContent = tick.n;
          emit('tick', { n: tick.n, block: tick.block });
        }
        localize();
        if (lastTick?.n === 1 && now - lastTick.at >= 390) light(now);
      }
      const after = litAt == null ? 0 : now - litAt;
      const pull = mode === 'full' ? smooth(elapsed / 3650) * (1 - smooth((after - 1950) / 3250)) : 0;
      if (pull > 0) {
        camera.position.copy(origin).lerp(close, pull);
        shot.position.copy(camera.position);
        shot.lookAt(tree.target);
        // Object3D 的前向与相机相反。
        shot.rotateY(Math.PI);
        camera.quaternion.copy(rotation).slerp(shot.quaternion, pull);
        camera.updateMatrixWorld();
      }
      root.style.setProperty('--xmas-dark', String((mode === 'full' ? .7 : .42) * (1 - smooth(after / 1700))));
      if (litAt != null) {
        tree.reveal(smooth(after / 1500));
        if (after > (mode === 'short' ? 2750 : 5300)) finish('done');
      }
      if (elapsed > 30_000 && !countdown && mode === 'full') finish('skip');
    },
    localize,
    stop() { finish('skip'); },
  };
}
