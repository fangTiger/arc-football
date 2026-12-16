import { parse, serialize, writeHomePreference } from './router.js';

// 统一调度场景生命周期。时间戳为毫秒，传给场景的增量为秒。
export function createHost({
  engine, scenes, initial, transition, background, loadScene, onActivate, onRoute, onFirstFrame, now = () => performance.now(),
  raf = globalThis.requestAnimationFrame?.bind(globalThis), history = globalThis.history,
  location = globalThis.location, events = globalThis,
  routeOptions, storage,
  deviceMemory = globalThis.navigator?.deviceMemory,
  mobile = globalThis.matchMedia?.('(pointer: coarse)').matches,
}) {
  const entries = new Map(scenes.map(scene => [scene.id, { scene, state: 'disposed' }]));
  const timeout = mobile || deviceMemory <= 4 ? 60_000 : 300_000;
  let active, route, lastFrame, runningTransition, navigation = 0, renderTime = 0;
  let firstFrame = onFirstFrame;
  const pauses = new Set();
  let visit, cover, nextRender = 0;
  const place = { get signal() { return visit?.signal; }, pauseRendering() {
    const pause = Symbol();
    pauses.add(pause);
    return () => {
      if (pauses.delete(pause) && !pauses.size) lastFrame = undefined;
    };
  } };

  function expire(entry, time) {
    if (entry.state === 'suspended' && !entry.scene.retained && (entry.scene.disposeOnLeave || time - entry.leftAt >= timeout)) {
      entry.scene.dispose();
      entry.state = 'disposed';
    }
  }

  function switchTo(nextRoute, opts) {
    visit?.abort();
    visit = new AbortController();
    const entry = entries.get(nextRoute.place);
    const next = entry ?? entries.get('stadium');
    route = entry ? nextRoute : { ...nextRoute, place: next.scene.id, focus: null };
    if (active === next) {
      active.scene.onRoute?.(route, opts);
      onRoute?.({ route, go, place });
      return;
    }
    const interrupted = runningTransition?.progress?.() ?? undefined;
    runningTransition?.finish?.();
    runningTransition = null;

    const time = now(), from = active;
    expire(next, time);
    if (from) {
      from.scene.suspend({ to: next.scene.id });
      from.state = 'suspended';
      from.leftAt = from.lastTick = time;
      from.nextTick = time + 250;
    }
    const ctx = { engine, route, from: from?.scene.id, go, place };
    if (next.state === 'disposed') next.scene.mount(ctx);
    else next.scene.resume(ctx);
    active = next;
    nextRender = 0;
    next.state = 'active';
    if (!opts?.background) onActivate?.(next.scene.id);
    engine.setView(next.scene.scene, next.scene.camera);
    if (!opts?.background) onRoute?.({ route, go, place });
    if (from && !opts?.initial) runningTransition = transition?.(from.scene, next.scene, route, { ...opts, interrupted });
  }

  function frame() {
    const time = now();
    const dt = (time - (lastFrame ?? time)) / 1000;
    for (const entry of entries.values()) {
      // 球场释放显存后仍有比赛逻辑需要推进。
      if (entry !== active && (entry.state === 'suspended' || entry.scene.keepTicking) && time >= entry.nextTick) {
        entry.scene.tick?.((time - entry.lastTick) / 1000, time);
        entry.lastTick = time;
        entry.nextTick += (1 + Math.floor((time - entry.nextTick) / 250)) * 250;
      }
    }
    // 暂停只作用于画面，保留场所生命周期和后台比赛逻辑。
    const interval = active.scene.frameInterval;
    if (pauses.size) lastFrame = time;
    else if (!interval || time >= nextRender) {
      lastFrame = time;
      // 预留两毫秒吸收浏览器刷新间隔的抖动。
      nextRender = interval ? time + interval - 2 : 0;
      renderTime += dt;
      active.scene.update(dt, time);
      runningTransition?.update?.(time);
      engine.render(renderTime);
      if (firstFrame) {
        const notify = firstFrame;
        firstFrame = null;
        notify();
      }
    }
    if (!runningTransition?.progress?.()) for (const entry of entries.values()) expire(entry, time);
    raf(frame);
  }

  function readRoute(search, place) {
    const next = parse(search, routeOptions);
    if ((place === 'map' || place === 'stadium') && next.legacy && place !== next.place) {
      // 无 place 的地址可能代表任一首页，前进后退时恢复当时的场景。
      const explicit = new URLSearchParams(next.params);
      explicit.set('place', place);
      return { ...parse(explicit, routeOptions), legacy: true, params: next.params };
    }
    return next;
  }

  const initialRoute = initial ?? readRoute(location.search);
  if (background && background !== initialRoute.place)
    switchTo(parse('?place=' + background, routeOptions), { initial: true, background: true });
  switchTo(initialRoute, { initial: true });
  events.addEventListener?.('pagehide', () => writeHomePreference(active.scene.id, storage));
  events.addEventListener?.('popstate', event =>
    navigate(readRoute(location.search, event.state?.arcPlace ?? history.state?.arcPlace), { popstate: true }));
  raf(frame);

  function navigate(next, opts, search) {
    const request = ++navigation;
    cover?.close();
    function apply() {
      if (request !== navigation) return;
      if (search != null && (search !== location.search || next.place !== route.place)) {
        const state = history.state;
        if (route.legacy && state?.arcPlace !== route.place) {
          history.replaceState({ ...state, arcPlace: route.place }, '');
        }
        history[opts?.replace ? 'replaceState' : 'pushState'](next.legacy ? { ...state, arcPlace: next.place } : state, '',
          location.pathname + search + location.hash);
      }
      switchTo(next, opts);
    }
    async function load() {
      const scene = entries.get(next.place)?.scene ?? await loadScene?.(next.place);
      if (scene && !entries.has(scene.id)) entries.set(scene.id, { scene, state: 'disposed' });
      return scene;
    }
    cover = entries.get('map')?.scene.coverNavigation?.(next, route, go);
    if (cover) return cover.run(load, apply, place.pauseRendering);
    if (!entries.has(next.place) && loadScene) {
      return load().then(scene => {
        if (scene || opts?.popstate) apply();
      }).catch(error => console.error('场所加载失败：', error));
    }
    if (entries.has(next.place) || opts?.popstate) apply();
  }

  function go(id, opts) {
    const search = serialize({ ...opts, place: id }, location.search, { ...routeOptions, previous: route.place });
    return navigate(readRoute(search, id), opts, search);
  }

  return {
    go,
    stats() {
      const render = engine.stats();
      if (active.scene.quality) render.quality = active.scene.quality;
      else if (active.scene.lowQuality) render.quality = 'low';
      Object.assign(render, active.scene.renderStats?.());
      return {
        current: active.scene.id, route: { ...route, params: new URLSearchParams(location.search) },
        scenes: Object.fromEntries([...entries].map(([id, entry]) => [id, entry.state])),
        ...(active.scene.id === 'map' && { hover: active.scene.hover }),
        camera: active.scene.camera?.position?.toArray(),
        transition: runningTransition?.progress?.() ?? null, renderPaused: pauses.size > 0, render,
      };
    },
  };
}
