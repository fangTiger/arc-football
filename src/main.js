// 启动唯一的场所宿主。地图和室内分别按需导入。
import { getEngine } from './render/engine.js';
import { CITY_ENABLED, HOME_PLACE, pickNet } from './config.js';
import { createHost } from './place/host.js';
import { parse, readHomePreference } from './place/router.js';
import { createStadiumScene } from './scenes/stadium.js';
import { applyStatic, t } from './i18n.js';
import { createSoundControls } from './ui/sound.js';
import { createReport } from './ui/report.js';
import { initTvControls } from './ui/hud.js';
import { rpcPool } from './chain/rpc-pool.js';

const engine = getEngine();
const routeOptions = {
  preference: readHomePreference(),
  narrow: matchMedia('(max-width: 767px)').matches,
};
const initial = parse(location.search, routeOptions);
const net = pickNet(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const openedAt = performance.timeOrigin;
const site = {};
const audio = createSoundControls({ bgmSrc: () => site.bgm, place: initial.place });
initTvControls(initial.params.has('tv'));
const report = createReport();
let stadium, mapModule, map, notice, feed, feedReady;
const getFeed = () => feed;
const feedStatus = () => feed?.status();

const debug = window.__debug ??= {};
Object.assign(debug, {
  feed: feedStatus,
  rpcPool: () => rpcPool.snapshot(net.rpc),
  city: () => {
    const snapshot = feed?.cityStatus() ?? { heat: {} };
    if (snapshot.lastSettle) snapshot.lastSettle.tradeIds = snapshot.lastSettle.tradeIds.map(String);
    return snapshot;
  },
  audio: () => audio.state(),
  audioTap: () => audio.tap(), // 录屏脚本使用同一份混音输出。
});

function startFeed() {
  return feedReady ??= import('./city/bus.js').then(({ createCityBus }) => {
    feed = createCityBus(net);
    void feed.start();
  }).catch(error => console.warn('城市总线加载失败：', error.message));
}

function getStadium() {
  return stadium ??= createStadiumScene(engine, { audio, report, site, getFeed, startFeed });
}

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
  return mapModule ??= Promise.all([import('./scenes/city.js'), import('./venue/newsstand/map-sample.js'), import('./world/exteriors.js')]).catch(error => {
    mapModule = null;
    throw error;
  });
}

async function loadScene(id) {
  if (id === 'stadium') return getStadium();
  if (!engine.webgl) {
    // 让宿主管理提示的显示与隐藏，以保留浏览器的前进和后退。
    const show = () => showWebglNotice(true);
    return { id, mount: show, resume: show, suspend: () => showWebglNotice(false), update() {}, dispose() {} };
  }
  if (id === 'map') {
    const [{ createCityScene }, { buildNewsstand, createNewsMapSample }, exteriors] = await preload();
    return map ??= createCityScene(engine, {
      openedAt, feedStatus, cityStatus: debug.city, stadiumScene: getStadium, exteriors, buildNewsstand, createNewsMapSample,
    });
  }
  const { loadVenue } = await import('./venue/registry.js');
  return loadVenue(id, id === 'lighthouse' ? await loadScene('map') : undefined, feedStatus);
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
  // 室内深链沿用原有的后台比赛。地图首屏独立启动总线，不创建体育场。
  const background = engine.webgl && scene && scene.id !== 'map' && scene.id !== 'stadium' && scene.id !== 'council';
  const first = scene ?? getStadium();
  applyStatic();
  const host = createHost({
    engine, scenes: background ? [getStadium(), first] : [first],
    initial: scene || initial.place === 'stadium' ? initial : { ...initial, place: 'stadium', focus: null }, routeOptions,
    background: background ? 'stadium' : null,
    loadScene: CITY_ENABLED ? loadScene : undefined,
    onActivate(id) {
      if (id === 'stadium') delete document.body.dataset.audioPlace;
      else if (engine.webgl) document.body.dataset.audioPlace = id;
      audio.setPlace(id);
      if (first.id === 'council' && id === 'map') void startFeed();
      if (!engine.webgl && id === 'stadium') showWebglNotice(false);
    },
    onRoute({ route, go, place }) {
      const stadiumTool = CITY_ENABLED && route.place === 'stadium' &&
        (import.meta.env.VITE_CINEMA_MEDIA_BASE || window.__cityE2E?.cinema);
      if (!route.episode && !stadiumTool) return;
      const { signal } = place;
      void import('./cinema/open.js').then(({ openEpisodeRoute, cinemaTool }) => {
        if (signal.aborted) return;
        if (route.episode) openEpisodeRoute(route.episode, { go, place }, true);
        else {
          const tool = cinemaTool('stadium', { go, place }, signal);
          if (tool) document.getElementById('brand').append(tool);
        }
      }).catch(error => console.warn('放映入口加载失败：', error));
    },
    transition,
  });
  debug.place = () => {
    const snapshot = host.stats();
    snapshot.route.params = Object.fromEntries(snapshot.route.params);
    return snapshot;
  };

  // 等首帧提交后再加载总线，避免着色器编译阻塞首个 RPC。
  if (first.id !== 'stadium' && first.id !== 'council' && engine.webgl) requestAnimationFrame(() => setTimeout(startFeed, 0));
  if (!CITY_ENABLED || HOME_PLACE === 'stadium' || initial.params.has('capture')) return;
  const entry = document.createElement('button');
  entry.type = 'button';
  entry.id = 'city-entry';
  entry.dataset.i18n = 'cityEntry';
  entry.textContent = t('cityEntry');
  // 放在品牌卡最上方，与场所里的“← 返回城市”位置一致。
  document.getElementById('brand').prepend(entry);
  entry.addEventListener('click', () => getStadium().returnToMap());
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
