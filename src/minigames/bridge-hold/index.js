import { createBestScore } from '../shared/best-score.js';
import { createSynth } from '../shared/synth.js';
import { BRIDGE_COPY } from './copy.js';
import { startFeed } from './feed.js';
import { createGame } from './game.js';
import { createScene } from './scene.js';
import { createUTeacher } from '../shared/u-teacher.js';
import { createUI } from './ui.js';
import { STEP, clamp } from './rules.js';
import './style.css';

const ID = 'bridge-hold';
const SEEN = 'arc-minigame-guide:' + ID;
const SHOT_SOUNDS = [
  ['shoot', { pitch: .94, volume: .67 }],
  ['shoot', { pitch: 1.52, volume: .71 }],
  ['clash', { pitch: .63, volume: .58 }],
  ['dash', { pitch: 1.78, volume: .62 }],
  ['shoot', { pitch: 2.05, volume: .62 }],
];
const SAMPLE_SIZE = 150;
const LARGE_HITS = new Set(['bomb', 'whale', 'boss']);
const left = key => key === 'a' || key === 'arrowleft';
const right = key => key === 'd' || key === 'arrowright';

export async function mount(container, ctx) {
  const copy = BRIDGE_COPY[ctx.lang] ?? BRIDGE_COPY.en;
  const seedText = new URLSearchParams(location.search).get('seed');
  const seed = seedText && Number.isFinite(Number(seedText)) ? Number(seedText) : 713;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const controller = new AbortController(), { signal } = controller;
  const keys = new Set();
  const frames = new Float32Array(SAMPLE_SIZE), works = new Float32Array(SAMPLE_SIZE);
  const ordered = new Float32Array(SAMPLE_SIZE);
  const audio = createSynth(ctx, signal);
  const record = createBestScore(ID);
  let seen = false;
  try { seen = localStorage.getItem(SEEN) === '1'; } catch { /* 隐私设置可能禁止读取。 */ }
  let frame, lastFrame, bucket = 0, slow = 0, px, pointer = null, intention = 0;
  let samples = 0, scene, teacher, feed, observer, game, stressUntil = 0;
  const active = () => game.phase === 'practice' || game.phase === 'playing';

  function resetInput() {
    pointer = null;
    keys.clear();
    intention = game.x;
    game.move(intention);
  }

  function wake() { audio.wake(); }

  function event(type, x, z, kind, value, detail, critical) {
    scene?.event(type, x, z, kind, value, detail, critical);
    if (type === 'reset') {
      samples = bucket = slow = intention = stressUntil = 0;
      pointer = null;
    } else if (type === 'warning') audio.play('whale');
    else if (type === 'charge') audio.play('clash');
    else if (type === 'boss') {
      audio.play(kind === 'whale' ? 'boom' : 'whale');
    } else if (type === 'shoot') {
      const [cue, settings] = SHOT_SOUNDS[kind];
      audio.play(cue, settings);
      if (kind === 4) audio.play('dash');
    } else if (type === 'hit') audio.play('hit');
    else if (type === 'hurt') audio.play(kind === 'bomb' ? 'boom' : 'hurt');
    else if (type === 'kill') {
      if (kind === 'whale' && !reduced) slow = .6;
      audio.play(LARGE_HITS.has(kind) ? 'boom' : 'pop');
    }
    else if (type === 'gate') {
      audio.play('clash', { pitch: 1.44, volume: .45 });
      audio.play(value < 0 || kind === 'rate' && value < 1 ? 'hurt' : 'coin');
    }
    else if (type === 'reward') audio.play('coin');
    else if (type === 'upgrade') audio.play('power', { pitch: 1 + kind * .12 });
    else if (type === 'start') audio.play('coin');
    else if (type === 'practice') audio.play('hit');
    else if (type === 'finish') {
      ctx.score?.submit(game.score);
      audio.play(game.result.isNew ? 'newbest' : 'gameover');
    }
  }

  game = createGame({ seed, intro: !seen, record, emit: event });
  const ui = createUI(container, copy, ctx.lang, {
    score: n => ctx.setScore(n),
    begin() {
      wake();
      if (!seen) {
        seen = true;
        try { localStorage.setItem(SEEN, '1'); } catch { /* 允许在隐私模式下继续。 */ }
      }
      game.start();
      ui.update(game);
    },
    pause,
    review() {
      game.showIntro();
      ui.update(game);
    },
    retry,
    back() {
      const back = container.closest('dialog.minigame')?.querySelector(':scope > header > button');
      if (back) back.click();
      else ctx.exit();
    },
  });

  function dispose() {
    if (signal.aborted) return;
    controller.abort();
    ctx.signal.removeEventListener('abort', dispose);
    cancelAnimationFrame(frame);
    observer?.disconnect();
    feed?.dispose();
    audio.dispose();
    if (scene) scene.dispose();
    else teacher?.dispose();
    ui.root.remove();
  }

  function retry() {
    wake();
    game.restart();
    resetInput();
    ui.update(game);
  }

  function pause() {
    game.togglePause();
    resetInput();
    wake();
    ui.update(game);
  }

  function loseFocus() {
    if (active()) {
      game.togglePause();
      resetInput();
      ui.update(game);
    }
  }

  function keyDown(event) {
    const key = event.key.toLowerCase();
    if ((key === 'escape' || key === 'p') && (active() || game.phase === 'paused')) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) pause();
      return;
    }
    if (game.phase === 'over' && [' ', 'enter'].includes(key)) {
      if (event.target.closest?.('button')?.textContent === copy.back) return;
      event.preventDefault();
      if (!event.repeat) retry();
      return;
    }
    if (!active() || (!left(key) && !right(key))) return;
    event.preventDefault();
    wake();
    keys.add(key);
  }

  function pointerDown(event) {
    if (!active() || !event.isPrimary || event.button !== 0) return;
    ui.stage.focus({ preventScroll: true });
    wake();
    px = event.clientX;
    pointer = event.pointerId;
    ui.stage.setPointerCapture(pointer);
  }

  function pointerMove(event) {
    if (event.pointerId !== pointer || !active()) return;
    intention = clamp(intention + (event.clientX - px) * 17 / Math.min(850, ui.stage.clientWidth), -6, 6);
    px = event.clientX;
    game.move(intention);
  }

  function pointerEnd(event) {
    if (event.pointerId === pointer) pointer = null;
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const start = performance.now();
    const interval = lastFrame == null ? 0 : now - lastFrame;
    const dt = Math.min(.1, interval / 1000);
    lastFrame = now;
    const wasActive = active();
    if (wasActive) {
      const direction = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
      if (direction) {
        intention = clamp(intention + direction * 13 * dt, -6, 6);
        game.move(intention);
      }
      game.rate = feed.rate;
      if (stressUntil > game.time) fillStress();
      bucket += dt * (slow > 0 ? .42 : 1);
      slow = Math.max(0, slow - dt);
      while (bucket >= STEP && active()) {
        bucket -= STEP;
        game.step();
      }
    }
    ui.update(game);
    // 静态菜单只在状态变化或调整尺寸时重绘。
    if (wasActive || interval === 0) scene.draw(game, dt);
    if (wasActive && interval > 0) {
      frames[samples % SAMPLE_SIZE] = interval;
      works[samples++ % SAMPLE_SIZE] = performance.now() - start;
    }
  }

  function percentile(values) {
    const length = Math.min(samples, SAMPLE_SIZE);
    if (!length) return 0;
    const window = ordered.subarray(0, length);
    window.set(values.subarray(0, length));
    window.sort();
    return Math.round(window[Math.ceil(length * .95) - 1] * 10) / 10;
  }

  function debug() {
    return { phase: game.phase, score: game.score, best: game.best, gap: game.result?.gap ?? null,
      seed, time: game.time, distance: game.distance, x: game.x, coins: game.coins, kills: game.kills,
      weapon: game.weapon, combo: game.combo, enemies: game.enemies.count, shots: game.shots.count,
      source: game.rate == null ? 'offline' : 'live', transfers: feed.count, density: game.density,
      gate: game.gate && { z: game.gate.z, options: game.gate.options },
      warning: Math.max(0, game.whaleWarningUntil - game.time),
      boss: game.boss && { kind: game.boss.kind, hp: game.boss.hp, amount: game.boss.amount, z: game.boss.z, attack: game.boss.attack },
      frame: { p95: percentile(frames), workP95: percentile(works), samples: Math.min(samples, SAMPLE_SIZE) },
      render: scene.render };
  }

  function fillStress() {
    const offset = Math.floor(game.time * 29);
    for (let i = game.enemies.count; i < 190; i++) {
      const x = ((i * 17 + offset) % 131 - 65) / 10;
      game.spawn(i % 7 ? 'scout' : 'brute', x, 14 + (i * 23 + offset) % 48, i % 7 ? 6 : 64);
    }
  }

  try {
    ctx.signal.addEventListener('abort', dispose, { once: true });
    signal.throwIfAborted();
    teacher = createUTeacher({ scale: .86 });
    scene = createScene(ui.stage, copy, ctx.lang, reduced, seed, teacher);
    feed = startFeed(ctx, game.offerWhale);
    observer = new ResizeObserver(() => {
      scene.resize();
      scene.draw(game, 0);
    });
    observer.observe(ui.stage);
    window.addEventListener('blur', loseFocus, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) loseFocus(); }, { signal });
    window.addEventListener('keydown', keyDown, { signal, capture: true });
    window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()), { signal });
    for (const [name, listener] of [['pointerdown', pointerDown], ['pointermove', pointerMove],
      ['pointerup', pointerEnd], ['pointercancel', pointerEnd], ['lostpointercapture', pointerEnd]]) {
      ui.stage.addEventListener(name, listener, { signal });
    }

    if (window.__cityE2E) {
      window.addEventListener('bridge:e2e-step', event => {
        const steps = clamp(Math.floor(Number(event.detail) || 0), 0, 2100);
        game.rate = feed.rate;
        for (let i = 0; i < steps; i++) game.step();
        ui.update(game);
      }, { signal });
      window.addEventListener('bridge:e2e-contact', () => { if (active()) game.spawn('bomb', game.x, 0); }, { signal });
      window.addEventListener('bridge:e2e-finish', () => { game.finish(); ui.update(game); }, { signal });
      window.addEventListener('bridge:e2e-stress', () => {
        if (game.phase !== 'playing') return;
        game.coins = 96;
        game.weapon = 2;
        game.fireRate = 2;
        game.spread = 1;
        stressUntil = game.time + 12;
        samples = 0;
      }, { signal });
    }
    ui.update(game);
    frame = requestAnimationFrame(tick);
  } catch (error) {
    dispose();
    throw error;
  }

  return { debug, dispose };
}
