import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import { fireCanvas } from './fire-canvas.js';

function keepScreenAwake(doc, wakeLock, signal) {
  let lock, pending = false;
  async function acquire() {
    if (signal.aborted || doc.hidden || pending || lock && !lock.released) return;
    pending = true;
    try {
      const next = await wakeLock?.request('screen');
      if (signal.aborted || doc.hidden) await next?.release();
      else lock = next;
    } catch { /* 浏览器可拒绝屏幕常亮，炉火仍会运行。 */ }
    finally { pending = false; }
  }
  doc.addEventListener('visibilitychange', acquire, { signal });
  signal.addEventListener('abort', () => { void lock?.release().catch(() => {}); }, { once: true });
  void acquire();
}

// 使用地点自己的帧循环。离开炉边机位时，客厅的火和添柴余热继续保留。
export function createFire({ doc = document, wakeLock = globalThis.navigator?.wakeLock,
  reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false }, canvasPreview = true } = {}) {
  let flame, texture;
  if (canvasPreview) {
    const canvas = doc.createElement('canvas');
    canvas.width = 576;
    canvas.height = 384;
    flame = fireCanvas(canvas, reduced);
    texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
  }
  let active, owned = false, pending = false;
  let elapsed = 0, last, painted = -1, nextSpark = .7, collapse = 235, seed = 0;
  let poked = -10, added = -1200, fell = -14, heat = .64, pulse = 0;
  flame?.draw(0, 0, heat, 0, 0);

  function exit() {
    if (owned && doc.fullscreenElement === doc.documentElement) void doc.exitFullscreen().catch(() => {});
    owned = false;
  }
  function stop() {
    active?.abort();
    active = undefined;
    exit();
  }
  function update(dt, now, banked = false) {
    elapsed += last == null ? dt : Math.max(0, now - last) / 1000;
    last = now;
    if (elapsed - painted < (reduced.matches ? .25 : 1 / 30)) return;
    const step = Math.min(.15, elapsed - painted);
    painted = elapsed;
    if (!banked && elapsed >= nextSpark) {
      seed++;
      flame?.ignite(false, seed);
      nextSpark = elapsed + .22 + (seed * 37 % 83) / 100;
    }
    if (!banked && elapsed >= collapse) {
      // 后台暂停期间已经落下的柴不补播瞬间的火星和亮光。
      fell = collapse;
      if (elapsed - fell < .55) {
        seed++;
        flame?.ignite(true, seed);
      }
      collapse = elapsed + 180 + seed * 17 % 181;
    }
    const fuel = banked ? 0 : Math.max(0, 1 - (elapsed - added) / 1200);
    const poker = elapsed - poked < .85 ? Math.sin(Math.PI * (elapsed - poked) / .85) : 0;
    const fall = Math.min(1, (elapsed - fell) / .55);
    const breath = reduced.matches ? 0 : .016 * Math.sin(elapsed * 2.1);
    heat = banked ? .075 + breath : Math.min(.93, .64 + breath + fuel * .25 + poker * .12 + (1 - fall) * .12);
    pulse = banked || reduced.matches ? 0 : Math.max(poker, 1 - fall, 1 - (elapsed - added) / 1.5);
    if (flame) {
      flame.draw(step, elapsed, heat, poker, fall * Math.max(0, 1 - (elapsed - fell) / 14), fuel);
      texture.needsUpdate = true;
    }
  }
  return {
    texture, update, stop,
    get heat() { return heat; },
    get pulse() { return pulse; },
    poke() { poked = elapsed; seed++; flame?.ignite(true, seed); },
    addLog() { added = elapsed; seed++; flame?.ignite(true, seed); },
    start() {
      if (active) return;
      active = new AbortController();
      keepScreenAwake(doc, wakeLock, active.signal);
      doc.addEventListener('fullscreenchange', () => {
        if (doc.fullscreenElement !== doc.documentElement) owned = false;
      }, { signal: active.signal });
    },
    async fullscreen() {
      const session = active;
      if (!session || pending) return;
      if (owned) return exit();
      if (doc.fullscreenElement || !doc.documentElement.requestFullscreen) return;
      pending = true;
      try {
        await doc.documentElement.requestFullscreen();
        owned = true;
        if (session.signal.aborted) exit();
      } catch { /* 内嵌页面可能不允许全屏。 */ }
      finally { pending = false; }
    },
    dispose() { stop(); texture?.dispose(); },
  };
}
