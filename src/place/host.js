import { parse, serialize } from './router.js';

// 统一调度场景生命周期。时间戳为毫秒，传给场景的增量为秒。
export function createHost({
  engine, scenes, initial, transition, background, loadScene, onActivate, now = () => performance.now(),
  raf = globalThis.requestAnimationFrame?.bind(globalThis), history = globalThis.history,
  location = globalThis.location, events = globalThis,
  deviceMemory = globalThis.navigator?.deviceMemory,
  mobile = globalThis.matchMedia?.('(pointer: coarse)').matches,
}) {
  const entries = new Map(scenes.map(scene => [scene.id, { scene, state: 'disposed' }]));
  const timeout = mobile || deviceMemory <= 4 ? 60_000 : 300_000;
  let active, route, firstFrame, lastFrame, runningTransition, navigation = 0;

  function expire(entry, time) {
    if (entry.state === 'suspended' && time - entry.leftAt >= timeout) {
      entry.scene.dispose();
      entry.state = 'disposed';
    }
  }

  function switchTo(nextRoute, opts) {
    const next = entries.get(nextRoute.place) ?? entries.get('stadium');
    route = next === entries.get(nextRoute.place) ? nextRoute : { ...nextRoute, place: next.scene.id, focus: null };
    if (active === next) {
      active.scene.onRoute?.(route, opts);
      return;
    }
    const interrupted = runningTransition?.progress?.() ?? undefined;
    runningTransition?.finish?.();
    runningTransition = null;

    const time = now(), from = active;
    expire(next, time);
    if (from) {
      from.scene.suspend();
      from.state = 'suspended';
      from.leftAt = from.lastTick = time;
      from.nextTick = time + 250;
    }
    const ctx = { engine, route, from: from?.scene.id, go };
    if (next.state === 'disposed') next.scene.mount(ctx);
    else next.scene.resume(ctx);
    active = next;
    next.state = 'active';
    if (!opts?.background) onActivate?.(next.scene.id);
    engine.setView(next.scene.scene, next.scene.camera);
    if (from && !opts?.initial) runningTransition = transition?.(from.scene, next.scene, route, { ...opts, interrupted });
  }

  function frame() {
    const time = now();
    const dt = (time - (lastFrame ?? time)) / 1000;
    firstFrame ??= time;
    lastFrame = time;
    for (const entry of entries.values()) {
      // 球场释放显存后仍有比赛逻辑需要推进。
      if (entry !== active && (entry.state === 'suspended' || entry.scene.keepTicking) && time >= entry.nextTick) {
        entry.scene.tick?.((time - entry.lastTick) / 1000, time);
        entry.lastTick = time;
        entry.nextTick += (1 + Math.floor((time - entry.nextTick) / 250)) * 250;
      }
    }
    active.scene.update(dt, time);
    runningTransition?.update?.(time);
    engine.render((time - firstFrame) / 1000);
    if (!runningTransition?.progress?.()) for (const entry of entries.values()) expire(entry, time);
    raf(frame);
  }

  const initialRoute = initial ?? parse(location.search);
  if (background && background !== initialRoute.place) switchTo(parse(''), { initial: true, background: true });
  switchTo(initialRoute, { initial: true });
  events.addEventListener?.('popstate', () => navigate(parse(location.search), { popstate: true }));
  raf(frame);

  function navigate(next, opts, search) {
    const request = ++navigation;
    function apply() {
      if (request !== navigation) return;
      if (search != null && search !== location.search)
        history.pushState(history.state, '', location.pathname + search + location.hash);
      switchTo(next, opts);
    }
    if (!entries.has(next.place) && loadScene) {
      return loadScene(next.place).then(scene => {
        if (scene && !entries.has(scene.id)) entries.set(scene.id, { scene, state: 'disposed' });
        if (scene || opts?.popstate) apply();
      }).catch(error => console.error('场所加载失败：', error));
    }
    if (entries.has(next.place) || opts?.popstate) apply();
  }

  function go(id, opts) {
    const search = serialize({ place: id, focus: opts?.focus }, location.search);
    return navigate(parse(search), opts, search);
  }

  return {
    go,
    replaceScene(scene) {
      const previous = entries.get(scene.id);
      if (previous?.scene === scene) return;
      entries.set(scene.id, { scene, state: 'disposed' });
      if (previous === active) switchTo(route, { initial: true });
      if (previous && previous.state !== 'disposed') {
        // 若旧地图仍在过渡里，先解除双通道对它的引用。
        runningTransition?.finish?.();
        runningTransition = null;
        previous.scene.dispose();
      }
    },
    stats() {
      const render = engine.stats();
      if (active.scene.quality) render.quality = active.scene.quality;
      else if (active.scene.lowQuality) render.quality = 'low';
      return {
        current: active.scene.id, route: { ...route, params: new URLSearchParams(location.search) },
        scenes: Object.fromEntries([...entries].map(([id, entry]) => [id, entry.state])),
        transition: runningTransition?.progress?.() ?? null, render,
      };
    },
  };
}
