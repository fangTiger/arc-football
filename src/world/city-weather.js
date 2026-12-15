import { Vector3 } from 'three';
import { snowCover, stadiumSnowCover, winterFrost } from './snow-cover.js';
import { STATS_WINDOW_MS } from '../config.js';
import { createWeatherChip } from './city-weather-chip.js';
import { createLiveWeather, createWeatherReplay, isWeatherState, lightningPoint, weatherPreference, weatherStyle } from './city-weather-state.js';

const pulseWindow = STATS_WINDOW_MS / 60_000;
const flashInterval = 205;
const flashWidth = 120;

export function createCityWeather({ scene, world, recording, attach, apply }) {
  const preference = weatherPreference(), liveAt = createLiveWeather(recording);
  const direction = new Vector3();
  let live = { state: 'wet' }, replayAt, replay, lookup, forced, nextSample = -Infinity;
  let effects, loading = false, disposed = false, pending = false, pendingThunder = false;
  let lastHead, headAt, flashPoint;
  let flashedAt = -Infinity, strikes = 0, flash = 0, rain = 0, snow = 0, winter;
  const clearSnow = () => {
    winter?.flakes.paint(0);
    snow = snowCover.value = winterFrost.value = 0;
  };
  const paintChip = createWeatherChip(attach, () => {
    preference.toggle();
    localize();
    if (!preference.enabled) { stadiumSnowCover.value = 0; reset(); }
    tick(...lastFrame);
  });
  const state = () => forced ?? replay ?? live;
  const localize = () => paintChip(state().state, preference.enabled, Boolean(winter));
  let lastFrame = [];
  localize();

  function loadEffects() {
    if (effects || loading) return;
    loading = true;
    void import('./city-weather-effects.js').then(({ createWeatherEffects }) => {
      if (disposed) return;
      effects = createWeatherEffects(scene);
      if (pendingThunder && performance.now() - flashedAt < 1200) effects.thunder();
      pendingThunder = false;
    }).catch(error => console.warn('城市天气效果加载失败：', error.message));
  }

  function reset() {
    pending = pendingThunder = false;
    effects?.quiet();
    flashedAt = -Infinity;
    flash = rain = 0;
    flashPoint = undefined;
    effects?.rain(0);
    clearSnow();
    world.appearance.weatherFlash(0);
  }

  function tick(now, wall, camera, frame) {
    if (!camera) return;
    lastFrame = [now, wall, camera, frame];
    const { feed, status, heat, openedAt, roam, low, reduced } = frame;
    if (wall >= nextSample) {
      nextSample = wall + 5000;
      const minutes = Math.max(1, Math.min(pulseWindow, (wall - openedAt) / 60_000));
      if (feed?.head !== lastHead) { lastHead = feed?.head; headAt = wall; }
      live = liveAt({
        at: wall,
        pulse: feed?.lastBlock ? [feed.window.volume / minutes, status?.windowEvents, heat.bridge?.rate] : [],
        blockSeconds: feed?.blockTime,
        disconnected: feed?.rpcOk === false || Boolean(lastHead && wall - headAt > Math.max(12_000, (status?.interval ?? 0) * 3)),
      });
    }
    const style = weatherStyle(state(), forced ? wall : replayAt ?? wall, {
      enabled: preference.enabled, low, reduced, winter: Boolean(winter),
    });
    const needsEffects = style.rain > .015 || style.lightning;
    if (needsEffects) loadEffects();
    const flashing = style.lightning || style.snowFlash;
    if (!flashing && Number.isFinite(flashedAt)) reset();
    if (pending && flashing && now - flashedAt >= 1000) {
      flashedAt = now;
      strikes++;
      const hud = [...document.querySelectorAll('#tools, .city-brand, .city-broadcast, .city-panel, .roam-hud button')]
        .map(node => node.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0);
      flashPoint = lightningPoint(innerWidth, innerHeight, hud);
      if (flashPoint) {
        // 用屏幕点射入天空球，闪电在两闪期间留在同一片远云里。
        camera.updateMatrixWorld();
        direction.set(flashPoint.x * 2 - 1, 1 - flashPoint.y * 2, .5).unproject(camera)
          .sub(camera.position).normalize();
        const radius = 60_000, eye = camera.position, b = eye.dot(direction);
        direction.multiplyScalar(Math.sqrt(b * b + radius * radius - eye.lengthSq()) - b).add(eye);
        world.appearance.weatherFlash(0, Math.atan2(direction.x, direction.z), direction.y / radius, Math.random() * 61);
      } else world.appearance.weatherFlash(0, 0, -2);
      if (style.lightning) {
        if (effects) effects.thunder();
        else pendingThunder = true;
      }
    }
    pending = false;
    const age = now - flashedAt;
    const pulse = elapsed => elapsed >= 0 && elapsed < flashWidth ? 1 - elapsed / flashWidth : 0;
    flash = flashing ? Math.max(pulse(age), .6 * pulse(age - flashInterval)) : 0;
    rain = effects?.rain(style.rain, now, camera, roam, style.wind) ?? 0;
    if (winter && preference.enabled) {
      snow = winter.flakes.paint(winter.fresh ? Math.max(.48, style.snow) : style.snow, reduced ? 0 : now, camera, style.gust);
      snowCover.value = winter.fresh ? 1 : Math.min(1, style.cover + winter.cover.at(live, wall, replayAt, lookup?.timeline, forced?.state));
      stadiumSnowCover.value = snowCover.value;
      winterFrost.value = style.frost;
    }
    world.appearance.weather(winter?.daylight ? { ...style, sky: style.sky + .19, stars: style.stars + .23 } : style, reduced ? 0 : now);
    world.appearance.weatherFlash(flash, undefined, undefined, undefined, style.snowFlash);
    apply(style);
    localize();
  }

  return {
    tick, localize, reset,
    winter(next) {
      if (winter === next) return;
      reset();
      winter = next;
      if (!next) stadiumSnowCover.value = 0;
      tick(...lastFrame);
      localize();
    },
    suspend() {
      reset();
      const neutral = weatherStyle(state(), 0, { enabled: false });
      world.appearance.weather(neutral, 0);
      apply(neutral);
    },
    major() { pending = true; nextSample = -Infinity; },
    // 当前情绪天气名（clear/wet/rain/storm/fog），供节日颂歌调速。
    current() { return state().state; },
    replay(at, playback = recording) {
      if (at == null) { replayAt = replay = lookup = undefined; return; }
      replayAt = at;
      lookup ??= createWeatherReplay(playback);
      replay = lookup(at);
    },
    force(name) {
      if (name === null || name === 'auto' || isWeatherState(name)) {
        forced = isWeatherState(name) ? { state: name } : undefined;
        reset();
        tick(...lastFrame);
        localize();
      }
      return { state: state().state, enabled: preference.enabled, flash, flashPoint, strikes, rainDraws: Number(rain > 0), rainTriangles: rain * 2, snowDraws: Number(snow > 0), snowTriangles: snow * 2, snowCover: snowCover.value };
    },
    dispose() { disposed = true; reset(); effects?.dispose(); },
  };
}
