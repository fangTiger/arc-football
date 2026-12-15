// 启动唯一的场所宿主。地图和室内分别按需导入。
import './ui/hex-chip.css';
import { getEngine } from './render/engine.js';
import { CITY_ENABLED, HOME_PLACE, pickNet } from './config.js';
import { createHost } from './place/host.js';
import { parse, readHomePreference } from './place/router.js';
import { createStadiumScene } from './scenes/stadium.js';
import { applyStatic, placeTitle, t } from './i18n.js';
import { createSoundControls } from './ui/sound.js';
import { createReport } from './ui/report.js';
import { initLookupControls, initTvControls } from './ui/hud.js';
import { hasWatchData, watchDesktop, watchKey } from './ui/watch-key.js';
import { bus } from './bus.js';
import { rpcPool } from './chain/rpc-pool.js';
import { cinemaEnabled } from './cinema/media-config.js';

const engine = getEngine();
const routeOptions = {
  preference: readHomePreference(),
  narrow: matchMedia('(max-width: 767px)').matches,
};
const initial = parse(location.search, routeOptions);
// 小屋的窗景和进门转场需要城市首帧。先把地图放入历史，再经宿主进入室内。
if (initial.place === 'xmas-house') initial.place = 'map';
const seasonBoot = initial.place !== 'map' && import('./season/state.js').then(({ startSeason }) => startSeason());
const net = pickNet(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const openedAt = performance.timeOrigin;
const bootScreen = document.getElementById('city-boot');
function bootPhase(phase) {
  if (bootScreen.dataset.phase !== 'failed') bootScreen.dataset.phase = phase;
}
const site = {};
const audio = createSoundControls({ bgmSrc: () => site.bgm, place: initial.place });
initTvControls(initial.params.has('tv'));
initLookupControls();
const report = createReport();
let stadium, mapModule, map, notice, feed, feedReady;
let snapshotRefresh;
const getFeed = () => feed;
const feedStatus = () => feed?.status();
const SNAPSHOT_REFRESH_MS = 150_000;

function prefetchVenueSnapshots() {
  if (!engine.webgl || net.key !== 'mainnet' || document.hidden) return;
  void import('./chain/recent-snapshot.js').then(({ prefetchRecentSnapshots }) => {
    if (!document.hidden) return prefetchRecentSnapshots(net.key);
  }).catch(() => {});
}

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

function loadScene(id) {
  const restore = id === 'map' ? null : map?.pauseVenuePrefetch();
  const loading = resolveScene(id);
  return restore ? loading.finally(restore) : loading;
}

async function resolveScene(id) {
  if (id === 'stadium') return getStadium();
  if (!engine.webgl && id !== 'cinema') {
    if (id !== 'map') await import('./world/i18n-city-common.js');
    // 让宿主管理提示的显示与隐藏，以保留浏览器的前进和后退。
    const show = () => showWebglNotice(true);
    return { id, mount: show, resume: show, suspend: () => showWebglNotice(false), update() {}, dispose() {} };
  }
  if (id === 'map') {
    const loading = preload();
    if (bootScreen.dataset.phase === 'ready') setTimeout(prefetchVenueSnapshots, 0);
    const [{ createCityScene }, { createNewsMapSample }, exteriors] = await loading;
    routeOptions.houseEnabled = () => map.houseEnabled();
    return map ??= createCityScene(engine, {
      openedAt, feedStatus, cityStatus: debug.city, stadiumScene: getStadium, exteriors, createNewsMapSample,
    });
  }
  const { loadVenue } = await import('./venue/registry.js');
  return loadVenue(id, id === 'lighthouse' ? await loadScene('map') : map, feedStatus);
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
  let watch, watchLoading, watchRoute, watchGo;
  function syncWatch(force = false) {
    if (watch) { watch.sceneChanged(true); return; }
    if (watchLoading || !watchDesktop() || (!force && !hasWatchData(net.key))) return;
    watchLoading = import('./ui/watch-city.js').then(({ createWatchCity }) => {
      watch = createWatchCity({ net, getFeed: feedStatus, route: () => watchRoute, canReplay: engine.webgl && CITY_ENABLED,
        mapView: () => watchRoute?.place === 'map' && map?.watchView(),
        focus: (id, replace) => watchGo('map', { focus: id, replace }),
      });
      watch.sceneChanged();
    }).catch(error => console.warn('关注地址无法打开：', error.message)).finally(() => { watchLoading = null; });
  }
  bus.on('watch:change', key => { if (key === net.key && !watch) syncWatch(true); });
  bus.on('watch:map', () => watch?.sceneChanged());
  addEventListener('storage', event => { if (event.key === watchKey(net.key) && !watch) syncWatch(); });
  applyStatic();
  const host = createHost({
    engine, scenes: background ? [getStadium(), first] : [first],
    initial: scene || initial.place === 'stadium' ? initial : { ...initial, place: 'stadium', focus: null }, routeOptions,
    background: background ? 'stadium' : null,
    loadScene: CITY_ENABLED ? loadScene : undefined,
    // 初始场所先挂载路由机位，再更新和绘制。下一次刷新时实时画面已可用于淡入。
    onFirstFrame: engine.webgl ? () => {
      const dressed = first.firstFestiveFrame?.();
      const ready = () => requestAnimationFrame(() => bootPhase('ready'));
      if (dressed) void dressed.then(ready);
      else ready();
    } : undefined,
    onActivate(id) {
      clearInterval(snapshotRefresh);
      if (id === 'map' && engine.webgl && net.key === 'mainnet') {
        snapshotRefresh = setInterval(prefetchVenueSnapshots, SNAPSHOT_REFRESH_MS);
      }
      document.title = placeTitle(id);
      if (id === 'stadium') delete document.body.dataset.audioPlace;
      else if (engine.webgl || id === 'cinema') document.body.dataset.audioPlace = id;
      audio.setPlace(id);
      // 只记宿主实际激活的场所。后台球场、预取和地图聚焦不会触发进场。
      if (id !== 'map' && id !== 'xmas-house' && (engine.webgl || id === 'cinema')) {
        void Promise.resolve(seasonBoot).then(() => {
          if (document.documentElement.dataset.season === 'xmas')
            return import('./season/xmas/house/cards-state.js').then(module => module.recordSeasonVisit(id));
        }).catch(() => {});
      }
      if (first.id === 'council' && id === 'map') void startFeed();
      if (!engine.webgl && id === 'stadium') showWebglNotice(false);
    },
    onRoute({ route, go, place }) {
      watchRoute = route;
      watchGo = go;
      syncWatch();
      const stadiumTool = CITY_ENABLED && route.place === 'stadium' && cinemaEnabled();
      if (!stadiumTool) return;
      const { signal } = place;
      void import('./cinema/open.js').then(({ cinemaTool }) => {
        if (signal.aborted) return;
        const tool = cinemaTool('stadium', { go, place }, signal);
        if (tool) document.getElementById('brand').append(tool);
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
  if (!CITY_ENABLED || HOME_PLACE === 'stadium' || initial.params.has('capture') && !initial.capture) return;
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

async function startInitialPlace() {
  if (initial.capture) await import('./ui/promo-capture.js');
  const loading = initial.place === 'stadium' ? undefined : loadScene(initial.place);
  // 先让首屏分块进入加载队列。任何快照请求或解码都独立于首帧。
  if (loading) setTimeout(prefetchVenueSnapshots, 0);
  const scene = await loading;
  if (engine.webgl) {
    bootPhase('build');
    // 先给进度条一次绘制机会，再同步挂载城市场景。
    if (!document.hidden) await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }
  start(scene);
  bootPhase(engine.webgl ? 'frame' : 'unavailable');
}

startInitialPlace().catch(error => {
  bootPhase('failed');
  console.error('场所加载失败：', error);
});
