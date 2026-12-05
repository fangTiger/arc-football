// 启动唯一的场所宿主。地图和室内分别按需导入。
import { getEngine } from './render/engine.js';
import { CITY_ENABLED } from './config.js';
import { createHost } from './place/host.js';
import { parse } from './place/router.js';
import { createStadiumScene } from './scenes/stadium.js';
import { applyStatic, t } from './i18n.js';

const engine = getEngine();
const stadium = createStadiumScene(engine);
const initial = parse(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const openedAt = performance.timeOrigin;
let mapModule, map, notice;

function showWebglNotice(city) {
  if (!notice) {
    notice = document.createElement('p');
    notice.className = 'ui';
    notice.id = 'webgl-notice';
    document.body.append(notice);
  }
  const key = city ? 'cityRequiresWebgl' : 'cityNoWebgl';
  notice.dataset.i18n = key;
  notice.textContent = t(key);
  document.body.classList.toggle('city-webgl-required', city);
}

function preload() {
  return mapModule ??= import('./scenes/city.js').catch(error => {
    mapModule = null;
    throw error;
  });
}

async function loadScene(id) {
  if (!engine.webgl) {
    // 让宿主管理提示的显示与隐藏，以保留浏览器的前进和后退。
    const show = () => showWebglNotice(true);
    return { id, mount: show, resume: show, suspend: () => showWebglNotice(false), update() {}, dispose() {} };
  }
  if (id === 'map') {
    const module = await preload();
    return map ??= module.createCityScene(engine, stadium, { openedAt });
  }
  const { loadVenue } = await import('./venue/registry.js');
  return loadVenue(id, id === 'lighthouse' ? await loadScene('map') : undefined, stadium.feedStatus);
}

function transition(from, to, route, { interrupted }) {
  if (!engine.webgl || reduced.matches) return;
  if (from === map) {
    if (to === stadium) return map.transition(from, to);
    return to.transition?.(engine, map, true, interrupted);
  }
  if (to === map) {
    if (from === stadium) return map.transition(from, to);
    return from.transition?.(engine, map, false, interrupted);
  }
}

function start(scene) {
  // 室内深链直接进场，后台球场继续提供总线数据；首次按 Esc 才加载城市。
  if (engine.webgl) stadium.setAudioPlace(scene?.id ?? 'stadium');
  const host = createHost({
    engine, scenes: scene && scene !== stadium ? [stadium, scene] : [stadium], initial,
    background: engine.webgl && scene && scene !== stadium ? 'stadium' : null,
    loadScene: CITY_ENABLED ? loadScene : undefined,
    onActivate: engine.webgl ? id => stadium.setAudioPlace(id) : undefined,
    transition,
  });
  (window.__debug ??= {}).place = () => {
    const snapshot = host.stats();
    snapshot.route.params = Object.fromEntries(snapshot.route.params);
    return snapshot;
  };

  if (!engine.webgl) {
    if (scene) applyStatic();
    else showWebglNotice(false);
  }
  if (!CITY_ENABLED || initial.params.has('capture')) return;
  const entry = document.createElement('button');
  entry.type = 'button';
  entry.id = 'city-entry';
  entry.dataset.i18n = 'cityEntry';
  entry.textContent = t('cityEntry');
  document.getElementById('brand').append(entry);
  entry.addEventListener('click', () => host.go('map'));
  if (!engine.webgl) return;
  const prefetch = () => { void preload().catch(() => {}); };
  let hoverTimer;
  entry.addEventListener('pointerenter', () => { hoverTimer = setTimeout(prefetch, 300); });
  entry.addEventListener('pointerleave', () => clearTimeout(hoverTimer));
  function prefetchWhenIdle() {
    const state = host.stats();
    if (state.current !== 'stadium' || mapModule || initial.place !== 'stadium') return;
    if (document.hidden || state.transition || document.querySelector('#lookup:not([hidden]), #report:not([hidden]), #card:not([hidden])')) {
      setTimeout(prefetchWhenIdle, 1000);
      return;
    }
    if (window.requestIdleCallback) requestIdleCallback(prefetch, { timeout: 3000 });
    else prefetch();
  }
  setTimeout(prefetchWhenIdle, 10000);
}

if (initial.place !== 'stadium') {
  loadScene(initial.place).catch(error => console.error('场所加载失败：', error)).then(start);
} else start();
