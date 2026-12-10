import { createBestScore } from '../shared/best-score.js';
import { createSynth } from '../shared/synth.js';
import { createArena, STEP } from './core.js';
import { createAnnouncements, createHitStop } from './feedback.js';
import { createOrbitFeed } from './feed.js';
import { createScene } from './scene.js';
import { createUi } from './ui.js';
import './style.css';

const ID = 'orbit-blades';
const INTRO_KEY = 'arc-orbit-intro';
const MOTION_KEY = 'arc-orbit-reduced';
const KEYS = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const CUES = { pickup: 'coin', dash: 'dash', clash: 'clash', burst: 'boom', warning: 'hurt',
  over: 'gameover', milestone: 'power', goal: 'power', whale: 'whale', bundle: 'pop', wave: 'power', quiet: 'power' };

function saved(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* 隐私模式只保留当前会话。 */ }
}

export function mount(container, ctx) {
  const { signal } = ctx;
  const input = container.closest('dialog') ?? container;
  const params = new URLSearchParams(location.search);
  const seed = params.has('seed') && Number.isFinite(Number(params.get('seed')))
    ? Number(params.get('seed')) >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0];
  const systemReduced = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = systemReduced.matches || saved(MOTION_KEY) === 'true';
  let help = false, beforePause, disposed = false, hasSeen = saved(INTRO_KEY) === 'seen';
  let frame, last, accumulator = 0, nextHud = 0, nextPoll = 0, dirty = true, shownScore;
  let noticeClock = 0, slowUntil = 0, overAt = 0, record, dashPressed = false;
  const hitStop = createHitStop();
  const announcements = createAnnouncements();
  const testing = window.__cityE2E && ['127.0.0.1', 'localhost'].includes(location.hostname);
  const ui = createUi(container, ctx.lang, { practice, pause: togglePause, pauseMenu,
    resume, help: showHelp, back, restart, reduced: updateReduced });
  const { root, words } = ui;
  root.dataset.reduced = String(reduced);
  const scene = createScene(root, ui.labels, params.get('quality') !== 'low', () => { dirty = true; });
  const audio = createSynth(ctx);
  const feed = createOrbitFeed(ctx);
  const best = createBestScore(ID);
  const game = createArena(seed, onEvent);
  const down = new Set();
  const pointer = { x: 0, y: 0, active: false, fixed: false };
  const target = { x: 0, z: 0 };
  let tapAt = -Infinity, tapX = 0, tapY = 0, touchId;
  const frameTimes = new Float32Array(180);
  let samples = 0, warmup = 0;

  function clearInput() {
    down.clear();
    pointer.active = pointer.fixed = dashPressed = false;
    touchId = undefined;
    tapAt = -Infinity;
  }

  function active() { return game.phase === 'playing' || game.phase === 'practice'; }

  function updateReduced(value) {
    reduced = systemReduced.matches || value;
    root.dataset.reduced = String(reduced);
    remember(MOTION_KEY, String(value));
    dirty = true;
  }

  function practice() {
    audio.wake();
    game.start(true);
  }

  function restart() {
    audio.wake();
    game.start(false);
  }

  function back() {
    // 使用宿主顶栏的返回动作，沿用独立标签关闭与原页弹层恢复。
    const button = input.querySelector(':scope > header > button');
    if (button) button.click();
    else ctx.exit();
  }

  function pauseMenu() {
    help = false;
    game.phase = 'paused';
    clearInput();
    ui.pauseMenu(reduced);
    dirty = true;
  }

  function showHelp() {
    help = true;
    game.phase = 'intro';
    ui.intro(true);
    dirty = true;
  }

  function togglePause() {
    if (active()) {
      beforePause = game.phase;
      pauseMenu();
    } else if (game.phase === 'paused') resume();
    else if (help) pauseMenu();
  }

  function resume() {
    audio.wake();
    game.phase = beforePause;
    accumulator = 0;
    ui.live();
    dirty = true;
  }

  function banner(kind, title, detail, duration) {
    announcements.push({ kind, title, detail, duration });
  }

  function onEvent(type, x = 0, z = 0, count = 0, mine = false) {
    if (type === 'start') {
      clearInput();
      samples = warmup = 0;
      accumulator = 0;
      nextHud = 0;
      shownScore = undefined;
      record = undefined;
      noticeClock = 0;
      announcements.reset();
      slowUntil = overAt = 0;
      hitStop.reset();
      scene.reset();
      if (game.phase === 'playing' && !hasSeen) {
        hasSeen = true;
        remember(INTRO_KEY, 'seen');
      }
      ui.live();
      return;
    }
    // 只播放玩家附近的交战声，远处的 AI 冲突保留安静的视觉反馈。
    if (Math.hypot(x - game.player.x, z - game.player.z) < 20
      || type === 'whale' || type === 'quiet' || type === 'bundle' || type === 'goal') {
      audio.play(CUES[type], { volume: mine ? 1 : type === 'clash' || type === 'burst' ? .53 : .85 });
    }
    scene.impact(type, x, z, count, mine, reduced);
    if (type === 'clash' && mine && !reduced) hitStop.trigger(performance.now());
    if (type === 'burst' && mine && !reduced) slowUntil = performance.now() + 300;
    if (type === 'milestone') scene.playerPopup(words.milestone(count));
    if (type === 'burst' && mine) scene.playerPopup(game.combo > 1
      ? words.defeated + ' · ' + words.combo(game.combo) : words.defeated);
    if (type === 'warning') banner(type, words.warning, '', 1800);
    if (type === 'whale') {
      banner(type, words.rain, words.rainSub(count), 2800);
      slowUntil = performance.now() + 580;
    }
    if (type === 'wave') banner(type, words.wave(count), '', 1700);
    if (type === 'quiet') banner(type, words.quiet, '', 1700);
    if (type === 'over') {
      overAt = performance.now();
      record = best.submit(game.score);
      ctx.score?.submit(game.score);
      ctx.setScore(game.score);
      announcements.reset();
      if (record.isNew) audio.play('newbest');
      clearInput();
      hitStop.reset();
      dirty = true;
    }
  }

  function keydown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (active() || game.phase === 'paused' || help) {
        event.preventDefault();
        if (!event.repeat) togglePause();
      }
      return;
    }
    if (game.phase === 'over' && !overAt && (event.code === 'Enter' || event.code === 'Space')) {
      if (event.target instanceof HTMLButtonElement && event.target !== root.querySelector('.orbit-primary')) return;
      event.preventDefault();
      if (!event.repeat) restart();
      return;
    }
    if (!active()) return;
    if (event.code === 'Space') {
      if (event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      audio.wake();
      if (!event.repeat) dashPressed = true;
    } else if (KEYS.has(event.code)) {
      event.preventDefault();
      audio.wake();
      down.add(event.code);
    }
  }

  function blur() {
    if (active()) {
      beforePause = game.phase;
      pauseMenu();
    }
    clearInput();
  }

  function updatePointer(event) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
    pointer.fixed = event.pointerType === 'touch';
    if (pointer.fixed) scene.aimAt(pointer.x, pointer.y, target);
  }

  const listen = { signal };
  input.addEventListener('keydown', keydown, { signal, capture: true });
  window.addEventListener('keyup', event => down.delete(event.code), listen);
  window.addEventListener('blur', blur, listen);
  document.addEventListener('visibilitychange', () => { if (document.hidden) blur(); }, listen);
  systemReduced.addEventListener('change', () => {
    reduced = systemReduced.matches || saved(MOTION_KEY) === 'true';
    root.dataset.reduced = String(reduced);
    dirty = true;
  }, listen);

  const stage = root.querySelector('.orbit-world');
  stage.addEventListener('pointermove', event => {
    if (active() && (event.pointerType !== 'touch' || event.pointerId === touchId)) updatePointer(event);
  }, listen);
  stage.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') pointer.active = false; }, listen);
  stage.addEventListener('pointerdown', event => {
    if (!active()) return;
    root.focus({ preventScroll: true });
    audio.wake();
    updatePointer(event);
    if (event.button === 2) dashPressed = true;
    if (event.pointerType !== 'touch') return;
    touchId = event.pointerId;
    stage.setPointerCapture(touchId);
    if (event.timeStamp - tapAt < 320 && Math.hypot(event.clientX - tapX, event.clientY - tapY) < 36) {
      dashPressed = true;
      tapAt = -Infinity;
    } else {
      tapAt = event.timeStamp;
      tapX = event.clientX;
      tapY = event.clientY;
    }
  }, listen);
  stage.addEventListener('pointerup', event => {
    if (event.pointerId === touchId) touchId = undefined;
  }, listen);
  stage.addEventListener('pointercancel', clearInput, listen);
  stage.addEventListener('contextmenu', event => event.preventDefault(), listen);

  function simulate(dt, now) {
    let x = Number(down.has('KeyD') || down.has('ArrowRight')) - Number(down.has('KeyA') || down.has('ArrowLeft'));
    let z = Number(down.has('KeyS') || down.has('ArrowDown')) - Number(down.has('KeyW') || down.has('ArrowUp'));
    if (!down.size && pointer.active) {
      if (!pointer.fixed) scene.aimAt(pointer.x, pointer.y, target);
      x = target.x - game.player.x;
      z = target.z - game.player.z;
      const length = Math.hypot(x, z);
      if (length < .62) {
        if (pointer.fixed) pointer.active = false;
        x = z = 0;
      }
      else {
        const distance = Math.max(1.6, length);
        x /= distance;
        z /= distance;
      }
    }
    if (game.phase === 'playing') feed.drain(game.transfer);
    accumulator += dt * (!reduced && now < slowUntil ? .43 : 1);
    let steps = 0;
    const offline = feed.offline();
    while (accumulator >= STEP && active() && steps++ < 6) {
      accumulator -= STEP;
      game.step(x, z, dashPressed, offline);
      dashPressed = false;
    }
  }

  function draw(now) {
    const elapsed = last == null ? 0 : now - last;
    const dt = Math.min(.09, elapsed / 1000);
    last = now;
    if (ctx.net.key === 'mainnet' && now >= nextPoll) {
      nextPoll = now + 4500;
      void feed.poll();
    }
    if (active()) {
      if (warmup++ > 12) frameTimes[samples++ % frameTimes.length] = elapsed;
      simulate(dt, now);
    }
    if (dirty || active() || overAt) {
      if (now >= nextHud || dirty) {
        ui.updateNames(game.phase === 'practice' || beforePause === 'practice' && game.phase === 'paused', feed.names);
        ui.refresh(game, feed.offline());
        if (game.phase === 'playing' && game.score !== shownScore) {
          shownScore = game.score;
          ctx.setScore(shownScore);
        }
        nextHud = now + 100;
      }
      if (active()) noticeClock += dt * 1000;
      ui.animate(game, active() ? announcements.advance(noticeClock) : undefined);
      const ending = overAt ? Math.max(.01, Math.min(1, (now - overAt) / 800)) : 0;
      if (!active() || dirty || !hitStop.frozen(now)) {
        const motion = game.phase === 'paused' ? 0 : ending ? dt * .38 : dt;
        scene.draw(game, ui.names, motion, now / 1000, reduced, ending);
      }
      if (ending === 1) {
        overAt = 0;
        ui.result(game, record);
      }
      dirty = false;
    }
    if (!signal.aborted && !disposed) frame = requestAnimationFrame(draw);
  }

  // 测试仅在回环地址且由本地测试夹具标记时开放。
  if (testing) {
    window.__orbitScreen = ({ x, z }) => scene.worldToClient(x, z);
    window.addEventListener('orbit:e2e', ({ detail }) => {
      const [player, threat, weak] = game.actors;
      if (detail === 'hit' && game.phase === 'practice') game.hit(threat, player);
      if (detail === 'practice' && game.phase === 'practice') {
        for (let i = 0; i < 22 && game.practiceStage === 0; i++) game.step(1, 0);
        threat.z = -28;
        for (let i = 0; i < 90 && game.practiceStage === 1; i++) game.step(1, 0);
        if (game.practiceStage === 2) {
          game.hit(player, weak);
          game.step(0, 0);
        }
      }
      if ((detail === 'dense' || detail === 'midgame') && game.phase === 'playing') {
        if (detail === 'midgame') {
          player.shield = 45;
          while (game.time < 38.2 && game.phase === 'playing') game.step(0, 0);
        }
        game.cluster(player.x, player.z, 560, 39);
        player.shield = 8;
      }
      if (detail === 'poll') void feed.poll();
      if (detail === 'finish' && game.phase === 'playing') {
        player.shield = 0;
        const attacker = game.actors.find(actor => actor.id && actor.active);
        if (attacker) game.hit(attacker, player);
      }
    }, listen);
  }

  if (hasSeen) game.start(false);
  else {
    game.start(true);
    game.phase = 'intro';
    ui.intro(false);
  }
  frame = requestAnimationFrame(draw);

  function dispose() {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener('abort', dispose);
    cancelAnimationFrame(frame);
    feed.dispose();
    audio.dispose();
    scene.dispose();
    if (testing) delete window.__orbitScreen;
    root.remove();
  }
  signal.addEventListener('abort', dispose, { once: true });

  return {
    dispose,
    debug() {
      const lengths = Math.min(samples, frameTimes.length);
      const timing = frameTimes.slice(0, lengths).sort();
      return { phase: game.phase, score: game.phase === 'playing' || game.phase === 'over' || beforePause === 'playing' ? game.score : 0,
        best: record?.best ?? best.get(), gap: record?.gap, newRecord: record?.isNew ?? false,
        time: game.time, knives: game.player.knives, peak: game.peak, kills: game.kills, combo: game.combo,
        practiceStage: game.practiceStage, cooldown: game.cooldown, drops: game.dropCount,
        ai: game.actors.slice(1).filter(actor => actor.active).length, wave: game.wave, rains: game.rains,
        offline: feed.offline(), polls: feed.attempts, overflowBlocks: feed.overflow, frame: { p95: lengths ? timing[Math.ceil(lengths * .95) - 1] : 0, samples: lengths },
        render: scene.stats(),
        ...(testing && { visibleRivals: scene.visibleRivals(game.actors), tactics: {
          actors: game.actors.filter(actor => actor.active).map(({ x, z, vx, vz, knives }) => ({ x, z, vx, vz, knives })),
          drops: game.drops.slice(0, game.dropCount).filter(drop => drop.wait <= 0 && !drop.owner)
            .map(({ x, z, count }) => ({ x, z, count })),
        } }),
      };
    },
  };
}
