import { lang } from '../../../i18n.js';
import './loading.css';

const words = {
  zh: {
    title: '圣诞小屋', modules: '抖掉鞋上的雪…', window: '擦亮窗玻璃…',
    room: '往炉子里添柴…', shaders: '给灯串通电…', frames: '留一盏灯等你…',
    error: '小屋暂时打不开，请先回城。', back: '回到城市',
  },
  en: {
    title: 'The Christmas House', modules: 'Brushing snow off your boots…', window: 'Polishing the windowpanes…',
    room: 'Adding a log to the hearth…', shaders: 'Switching on the fairy lights…', frames: 'Leaving a light on for you…',
    error: 'The house couldn’t open. You can return to the city.', back: 'Return to the city',
  },
};

const stages = { modules: 8, window: 24, room: 46, shaders: 68, frames: 88 };
const door = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 200" aria-hidden="true" class="house-loading-etching">
    <defs>
      <pattern id="house-door-grain" width="9" height="17" patternUnits="userSpaceOnUse">
        <path d="M2 1v7m3 2v6m1-15v4" stroke="#f1d6ac" opacity=".32" stroke-width=".7"/>
      </pattern>
      <g id="house-door-sprig">
        <path d="M0-28Q-6-33-7-38Q-2-38 0-33Q1-39 6-40Q7-34 1-29" fill="#45624c"/>
        <path d="M0-28Q-7-26-10-31Q-6-35 0-30Q5-36 10-33Q8-27 0-28" fill="#263d36"/>
      </g>
    </defs>
    <path d="M13 171Q32 157 57 163Q83 163 94 170Q144 164 165 168Q198 158 235 177Q199 190 104 185Q51 187 13 171Z" fill="#d9d4bc"/>
    <g fill="none" stroke="#394553" stroke-width="1.2" opacity=".65">
      <path d="M41 152l-4-32-10 16 11-3-18 17 20-7 14 5-10-12 7 3-14-19m171 34 4-42 11 18-11-5 16 22-17-8-14 7 10-13-7 1 12-22"/>
      <path d="M39 164l-1-15m174 17v-20M22 174l43 6m118 3 30-6"/>
    </g>
    <path d="M63 163V79a61 61 0 0 1 122 0v84Z" fill="#b58a5f" transform="translate(3 2)"/>
    <path d="M63 163V79a61 61 0 0 1 122 0v84Z" fill="#3e302c" stroke="#3e302c" stroke-width="3"/>
    <path d="M73 165V80a51 51 0 0 1 102 0v85Z" fill="#864434" stroke="#dcc098" stroke-width="2"/>
    <path d="M73 165V80a51 51 0 0 1 102 0v85Z" fill="url(#house-door-grain)"/>
    <path d="M82 153V81a42 42 0 0 1 84 0v72Zm15 0V52m17 101V42m19 111V42m19 111V52" fill="none" stroke="#412f29" stroke-width="1.3"/>
    <path d="M112 44Q124 39 136 44V58H112Z" fill="#eec77f" class="house-loading-lamplight"/>
    <path d="M123 41v17m-12-7h26M108 59h32" fill="none" stroke="#3e302c" stroke-width="1.5"/>
    <g transform="translate(124 95)">
      <circle r="29" fill="none" stroke="#b39862" stroke-width="6" transform="translate(2 1)"/>
      <circle r="28" fill="none" stroke="#304b3b" stroke-width="10"/>
      ${Array.from({ length: 12 }, (_, n) => '<use href="#house-door-sprig" transform="rotate(' + n * 30 + ')"/>').join('')}
      <path d="M0 22Q-7 13-16 19L-14 29Q-7 30 0 25Q7 31 16 28L15 18Q6 15 0 22ZM-1 24l-8 17 8-3 2-11 6 13 6-3-11-13" fill="#a54d3e" stroke="#743526" stroke-width="1"/>
      <path d="M-25-16h1m32-9h1m14 18h1m-44 24h1" stroke="#edb26e" stroke-width="4" stroke-linecap="round"/>
    </g>
    <circle cx="156" cy="126" r="4.1" fill="#d6a753" stroke="#46352b" stroke-width="1.5"/>
    <path d="M55 164h138l5 9H49z" fill="#665147" stroke="#3c302b" stroke-width="1.3"/>
    <path d="M55 165q16-2 30 1m75 0 29-1M66 58q19-39 60-40" fill="none" stroke="#eee7d2" stroke-width="3" stroke-linecap="round"/>
  </svg>`;

export function loadingFrame() {
  // 隐藏标签页也能推进导航，显式让出一次可见标签页的绘制机会。
  return new Promise(resolve => {
    if (document.hidden) { setTimeout(resolve, 0); return; }
    const timeout = setTimeout(resolve, 100);
    requestAnimationFrame(() => setTimeout(() => { clearTimeout(timeout); resolve(); }, 0));
  });
}

function createHouseLoading(back) {
  const language = lang(), copy = words[language];
  const dialog = document.createElement('dialog');
  dialog.className = 'house-loading';
  dialog.dataset.houseLoading = '';
  dialog.lang = language === 'zh' ? 'zh-CN' : 'en';
  dialog.setAttribute('aria-labelledby', 'house-loading-title');
  const paper = document.createElement('section'), heading = document.createElement('h1');
  const status = document.createElement('p'), track = document.createElement('div');
  const button = document.createElement('button');
  const illustration = new DOMParser().parseFromString(door.trim(), 'image/svg+xml').documentElement;
  // SVG 来自同一模块的固定图形，导入后使用浏览器原生 SVG 命名空间。
  paper.className = 'house-loading-paper';
  heading.id = 'house-loading-title';
  status.setAttribute('role', 'status');
  track.className = 'house-loading-track';
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-labelledby', heading.id);
  track.append(document.createElement('i'));
  button.type = 'button';
  button.hidden = true;
  paper.append(illustration, heading, status, track, button);
  dialog.append(paper);
  heading.textContent = copy.title;
  button.textContent = copy.back;
  button.onclick = () => back();
  dialog.onkeydown = event => event.stopPropagation();
  dialog.oncancel = event => {
    event.preventDefault();
    back();
  };
  document.body.append(dialog);
  dialog.showModal();

  function stage(name) {
    const mark = 'xmas-entry:' + name;
    performance.clearMarks(mark);
    performance.mark(mark);
    dialog.dataset.stage = name;
    status.textContent = copy[name];
    track.style.setProperty('--progress', stages[name] / 100);
    track.setAttribute('aria-valuenow', stages[name]);
  }
  stage('modules');
  const controller = new AbortController(), { signal } = controller;
  let resume, timeout;
  function fail(error) {
    console.warn('场所加载失败：', error);
    dialog.dataset.stage = 'error';
    status.textContent = copy.error;
    track.style.visibility = 'hidden';
    button.hidden = false;
    button.focus({ preventScroll: true });
  }
  timeout = setTimeout(() => {
    controller.abort();
    fail(new Error('小屋加载超时'));
  }, 20000);
  return {
    setBack(callback) { back = callback; },
    close() {
      controller.abort();
      clearTimeout(timeout);
      resume?.();
      dialog.remove();
    },
    async run(load, apply, pause, { engine, route, go }) {
      let prepared;
      try {
        await loadingFrame();
        signal.throwIfAborted();
        resume = pause();
        const scene = await load();
        signal.throwIfAborted();
        if (!scene) throw new Error('场所不可用');
        const context = { engine, route, go, signal, stage, frame: loadingFrame };
        prepared = await scene.prepareEntry(context);
        signal.throwIfAborted();
        prepared.activate();
        apply();
        prepared = null;
        await scene.warmEntry(context, () => {
          const now = performance.now();
          scene.update(0, now);
          engine.render(now / 1000);
        });
        signal.throwIfAborted();
        resume();
        clearTimeout(timeout);
        track.style.setProperty('--progress', 1);
        track.setAttribute('aria-valuenow', 100);
        dialog.classList.add('house-loading-reveal');
        const animation = dialog.getAnimations().find(animation => animation.animationName === 'house-loading-reveal');
        await animation?.finished.catch(() => {});
        dialog.remove();
      } catch (error) {
        if (!signal.aborted) fail(error);
      } finally {
        prepared?.dispose();
        clearTimeout(timeout);
      }
    },
  };
}

let cinemaLoading;

export function primeCinemaHouseLoading(back, cancelPending) {
  cinemaLoading?.cancel();
  const events = new AbortController();
  const view = createHouseLoading(() => { cancel(); back(); });
  function cancel() {
    events.abort();
    view.close();
    cinemaLoading = null;
    cancelPending();
  }
  addEventListener('popstate', cancel, { signal: events.signal, once: true });
  cinemaLoading = { view, events, cancel };
  return () => cinemaLoading?.view === view;
}

export function showHouseLoading(back, route, engine, go) {
  const view = cinemaLoading?.view ?? createHouseLoading(back);
  cinemaLoading?.events.abort();
  cinemaLoading = null;
  view.setBack(back);
  return {
    close: view.close,
    run: (load, apply, pause) => view.run(load, apply, pause, { engine, route, go }),
  };
}
