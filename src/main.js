// 启动唯一的场所宿主。地图、简版和室内分别按需导入。
import { getEngine } from './render/engine.js';
import { CITY_ENABLED } from './config.js';
import { createHost } from './place/host.js';
import { parse } from './place/router.js';
import { wantsLite } from './place/quality.js';
import { createStadiumScene } from './scenes/stadium.js';
import { t } from './i18n.js';

const engine = getEngine();
const stadium = createStadiumScene(engine);
const initial = parse(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const openedAt = performance.timeOrigin;
let lite = wantsLite(initial.params, reduced.matches, engine.webgl);
let mapModule, map, host, fallback;

function preload() {
  return mapModule ??= (lite ? import('./scenes/city-lite.js') : import('./scenes/city.js')).catch(error => {
    mapModule = null;
    throw error;
  });
}

function downgrade() {
  if (lite || fallback) return;
  fallback = import('./scenes/city-lite.js').then(module => {
    const simplified = module.createLiteCity(engine, stadium, { openedAt });
    host.replaceScene(simplified);
    map?.retire?.();
    map = simplified;
    mapModule = Promise.resolve(module);
    lite = true;
  }).catch(error => console.error('简版地图加载失败：', error)).finally(() => { fallback = null; });
}

async function loadScene(id) {
  if (id === 'map') {
    const module = await preload();
    if (lite && !module.createLiteCity) return loadScene(id);
    const create = module.createLiteCity ?? module.createCityScene;
    return map ??= create(engine, stadium, { degrade: downgrade, openedAt });
  }
  const { loadVenue } = await import('./venue/registry.js');
  return loadVenue(id);
}

function transition(from, to, route, { interrupted }) {
  if (lite || reduced.matches) return;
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
  stadium.setAudioPlace(scene?.id ?? 'stadium');
  host = createHost({
    engine, scenes: scene && scene !== stadium ? [stadium, scene] : [stadium], initial,
    background: scene && scene !== stadium ? 'stadium' : null,
    loadScene: CITY_ENABLED ? loadScene : undefined,
    onActivate: id => stadium.setAudioPlace(id),
    transition,
  });
  reduced.addEventListener('change', event => {
    if (!event.matches || lite) return;
    if (map) downgrade();
    else { lite = true; mapModule = null; }
  });
  window.__debug.place = () => {
    const snapshot = host.stats();
    snapshot.route.params = Object.fromEntries(snapshot.route.params);
    return snapshot;
  };

  if (!engine.webgl) {
    const notice = document.createElement('p');
    notice.className = 'ui';
    notice.id = 'webgl-notice';
    notice.dataset.i18n = 'cityNoWebgl';
    notice.textContent = t('cityNoWebgl');
    document.body.append(notice);
  }
  if (!CITY_ENABLED || initial.params.has('capture')) return;
  const entry = document.createElement('button');
  entry.type = 'button';
  entry.id = 'city-entry';
  entry.dataset.i18n = 'cityEntry';
  entry.textContent = t('cityEntry');
  document.getElementById('brand').append(entry);
  const prefetch = () => { void preload().catch(() => {}); };
  let hoverTimer;
  entry.addEventListener('pointerenter', () => { hoverTimer = setTimeout(prefetch, 300); });
  entry.addEventListener('pointerleave', () => clearTimeout(hoverTimer));
  entry.addEventListener('click', () => host.go('map'));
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
