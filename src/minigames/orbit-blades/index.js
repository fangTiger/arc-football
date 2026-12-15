import { createBestScore } from '../shared/best-score.js';
import { createSynth } from '../shared/synth.js';
import { createArena, orbitRadius, STEP } from './core.js';
import { createAnnouncements, createSlowMotion } from './feedback.js';
import { heldPointerMotion } from './input.js';
import { createOrbitFeed } from './feed.js';
import { createScene } from './scene.js';
import { createUi } from './ui.js';
import './style.css';

const ID = 'orbit-blades';
const MOTION_KEY = 'arc-orbit-reduced';
const KEYS = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const CUES = { pickup: 'coin', dash: 'dash', clash: 'clash', burst: 'boom',
  over: 'gameover', milestone: 'power', whale: 'whale', bundle: 'pop', wave: 'power', quiet: 'power' };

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
  let disposed = false;
  let frame, last, accumulator = 0, nextHud = 0, nextPoll = 0, dirty = true, shownScore;
  let overAt = 0, record, dashPressed = false;
  const slow = createSlowMotion();
  const announcements = createAnnouncements();
  const testing = window.__cityE2E && ['127.0.0.1', 'localhost'].includes(location.hostname);
  const ui = createUi(container, ctx.lang, { pause: togglePause, resume, back, restart, reduced: updateReduced });
  const { root, words } = ui;
  root.dataset.reduced = String(reduced);
  const scene = createScene(root, ui.labels, params.get('quality') !== 'low', () => { dirty = true; }, ctx.holidaySkin);
  const audio = createSynth(ctx);
  const feed = createOrbitFeed(ctx);
  const best = createBestScore(ID);
  const game = createArena(seed, onEvent);
  const down = new Set();
  const pointer = { x: 0, y: 0, held: false };
  const center = { x: 0, y: 0 }, motion = { x: 0, z: 0 };
  const dashPointer = { x: 0, y: 0, held: false }, dashMotion = { x: 0, z: 0 };
  const audioNear = { volume: .85 }, audioClash = { volume: .53 };
  let tapAt = -Infinity, tapX = 0, tapY = 0, touchId;
  const frameTimes = new Float32Array(180);
  let samples = 0, warmup = 0, clashes = 0, combat;
  const combatTimes = testing ? new Float32Array(1024) : null;

  function clearInput() {
    down.clear();
    pointer.held = dashPointer.held = dashPressed = false;
    touchId = undefined;
    tapAt = -Infinity;
  }

  function active() { return game.phase === 'playing'; }

  function updateReduced(value) {
    reduced = systemReduced.matches || value;
    root.dataset.reduced = String(reduced);
    if (reduced) slow.reset();
    remember(MOTION_KEY, String(value));
    dirty = true;
  }

  function restart() {
    audio.wake();
    game.start();
  }

  function back() {
    // 使用宿主顶栏的返回动作，沿用独立标签关闭与原页弹层恢复。
    const button = input.querySelector(':scope > header > button');
    if (button) button.click();
    else ctx.exit();
  }

  function pauseMenu() {
    game.phase = 'paused';
    clearInput();
    ui.pauseMenu(reduced);
    dirty = true;
  }

  function togglePause() {
    if (active()) pauseMenu();
    else if (game.phase === 'paused') resume();
  }

  function resume() {
    audio.wake();
    game.phase = 'playing';
    ui.live();
    dirty = true;
  }

  function banner(kind, title, detail, duration) {
    announcements.push({ kind, title, detail, duration });
  }

  function onEvent(type, x = 0, z = 0, count = 0, mine = false) {
    if (type === 'start') {
      clearInput();
      samples = warmup = clashes = 0;
      combat = undefined;
      accumulator = 0;
      nextHud = 0;
      shownScore = undefined;
      record = undefined;
      announcements.startRound({ kind: 'fight', title: words.fight, duration: 800 });
      overAt = 0;
      slow.reset();
      scene.reset();
      ui.startRound();
      ui.live();
      return;
    }
    // 只播放玩家附近的交战声，远处的 AI 冲突保留安静的视觉反馈。
    if (Math.hypot(x - game.player.x, z - game.player.z) < 20
      || type === 'whale' || type === 'quiet' || type === 'bundle') {
      audio.play(CUES[type], mine ? undefined : type === 'clash' || type === 'burst' ? audioClash : audioNear);
    }
    scene.impact(type, x, z, count, mine, reduced);
    if (type === 'pickup') nextHud = 0;
    if (testing && type === 'clash' && mine) clashes++;
    if (!reduced && (type === 'burst' && mine || type === 'whale')) slow.trigger();
    if (type === 'milestone') scene.playerPopup(words.milestone(count));
    if (type === 'burst' && mine) {
      scene.playerPopup(words.defeated);
      if (game.combo > 1) banner('combo', words.combo(game.combo), '', 900);
    }
    if (type === 'whale') banner(type, words.rain, words.rainSub(count), 2800);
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
      dirty = true;
    }
  }

  function keydown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (!event.repeat) audio.wake();
    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (active() || game.phase === 'paused') {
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
      if (!event.repeat) dashPressed = true;
    } else if (KEYS.has(event.code)) {
      event.preventDefault();
      down.add(event.code);
    }
  }

  function blur() {
    if (active()) pauseMenu();
    clearInput();
  }

  function updatePointer(event) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  }

  function queuePointerDash(event) {
    dashPointer.x = event.clientX;
    dashPointer.y = event.clientY;
    dashPointer.held = dashPressed = true;
  }

  const listen = { signal };
  input.addEventListener('keydown', keydown, { signal, capture: true });
  input.addEventListener('pointerdown', audio.wake, { signal, capture: true });
  input.addEventListener('pointerup', event => { if (event.pointerType === 'touch') audio.wake(); }, { signal, capture: true });
  window.addEventListener('keyup', event => down.delete(event.code), listen);
  window.addEventListener('blur', blur, listen);
  document.addEventListener('visibilitychange', () => { if (document.hidden) blur(); }, listen);
  systemReduced.addEventListener('change', () => {
    reduced = systemReduced.matches || saved(MOTION_KEY) === 'true';
    root.dataset.reduced = String(reduced);
    if (reduced) slow.reset();
    dirty = true;
  }, listen);

  const stage = root.querySelector('.orbit-world');
  window.addEventListener('pointermove', event => {
    if (event.pointerId === touchId || pointer.held && touchId === undefined && event.pointerType !== 'touch') {
      updatePointer(event);
      if (event.pointerType !== 'touch' && !(event.buttons & 1)) pointer.held = false;
    }
  }, listen);
  window.addEventListener('pointerout', event => {
    if (!event.relatedTarget && event.pointerType !== 'touch' && touchId === undefined) {
      pointer.held = dashPointer.held = dashPressed = false;
    }
  }, listen);
  stage.addEventListener('mousedown', event => {
    if (!active() || touchId !== undefined) return;
    if (event.button === 0) {
      event.preventDefault();
      updatePointer(event);
      pointer.held = true;
    } else if (event.button === 2) {
      event.preventDefault();
      queuePointerDash(event);
    }
  }, listen);
  window.addEventListener('mouseup', event => {
    if (event.button === 0 && touchId === undefined) pointer.held = false;
  }, listen);
  stage.addEventListener('pointerdown', event => {
    if (!active()) return;
    root.focus({ preventScroll: true });
    if (event.pointerType !== 'touch' || touchId !== undefined) return;
    // 阻止触屏结束后生成兼容鼠标事件，避免误将左键标为按住。
    event.preventDefault();
    updatePointer(event);
    pointer.held = true;
    touchId = event.pointerId;
    stage.setPointerCapture(touchId);
    if (event.timeStamp - tapAt < 320 && Math.hypot(event.clientX - tapX, event.clientY - tapY) < 36) {
      queuePointerDash(event);
      tapAt = -Infinity;
    } else {
      tapAt = event.timeStamp;
      tapX = event.clientX;
      tapY = event.clientY;
    }
  }, listen);
  function releaseTouch(event) {
    if (event.pointerId !== touchId) return;
    touchId = undefined;
    pointer.held = false;
  }

  stage.addEventListener('pointerup', releaseTouch, listen);
  stage.addEventListener('lostpointercapture', releaseTouch, listen);
  window.addEventListener('pointercancel', clearInput, listen);
  stage.addEventListener('contextmenu', event => event.preventDefault(), listen);

  function simulate(dt) {
    let x = Number(down.has('KeyD') || down.has('ArrowRight')) - Number(down.has('KeyA') || down.has('ArrowLeft'));
    let z = Number(down.has('KeyS') || down.has('ArrowDown')) - Number(down.has('KeyW') || down.has('ArrowUp'));
    const pointerDash = dashPointer.held && !down.size;
    if (!down.size && (pointer.held || pointerDash)) {
      const { player } = game;
      const alpha = Math.min(1, accumulator / STEP);
      scene.worldToClient(player.prevX + (player.x - player.prevX) * alpha,
        player.prevZ + (player.z - player.prevZ) * alpha, center, false);
      heldPointerMotion(pointer, center, motion);
      x = motion.x;
      z = motion.z;
      if (pointerDash) heldPointerMotion(dashPointer, center, dashMotion);
    }
    feed.drain(game.transfer);
    accumulator += dt * slow.advance(dt);
    let steps = 0;
    const offline = feed.offline();
    while (accumulator >= STEP && active() && steps++ < 6) {
      accumulator -= STEP;
      game.step(x, z, dashPressed, offline, pointerDash ? dashMotion : undefined);
      dashPointer.held = dashPressed = false;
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
      if (combat && !combat.done) advanceCombat(now, elapsed);
      simulate(dt);
    }
    if (dirty || active() || overAt) {
      if (now >= nextHud || dirty) {
        ui.updateNames(feed.names, game.time);
        ui.refresh(game, feed.offline(), reduced);
        if (game.phase === 'playing' && game.score !== shownScore) {
          shownScore = game.score;
          ctx.setScore(shownScore);
        }
        nextHud = now + 100;
      }
      const noticeTime = game.time * 1000;
      ui.animate(game, announcements.advance(noticeTime), announcements.elapsed(noticeTime), reduced);
      const ending = overAt ? Math.max(.01, Math.min(1, (now - overAt) / 800)) : 0;
      const motionDt = game.phase === 'paused' ? 0 : ending ? dt * .38 : dt;
      scene.draw(game, ui.names, motionDt, now / 1000, reduced, Math.min(1, accumulator / STEP), ending);
      if (ending === 1) {
        overAt = 0;
        ui.result(game, record);
      }
      dirty = false;
    }
    if (!signal.aborted && !disposed) frame = requestAnimationFrame(draw);
  }

  function arrangeClash() {
    const [player, rival] = game.actors;
    const range = orbitRadius(player.knives) + orbitRadius(1);
    const angle = player.angle;
    rival.active = true;
    rival.knives = 1;
    rival.prevX = rival.x = player.x + Math.cos(angle) * range;
    rival.prevZ = rival.z = player.z + Math.sin(angle) * range;
    rival.prevAngle = rival.angle = (angle + Math.PI) % (2 * Math.PI);
    rival.shield = 1;
    game.collide();
  }

  function arrangeDefeat(rival = game.actors[2]) {
    const { player } = game;
    rival.active = true;
    rival.shield = 0;
    rival.knives = 8;
    rival.prevX = rival.x = player.x + (rival.id === 2 ? -3.8 : 4.5);
    rival.prevZ = rival.z = player.z - 2;
    game.hit(player, rival);
  }

  function advanceCombat(now, elapsed) {
    if (combat.samples < combatTimes.length) combatTimes[combat.samples++] = elapsed;
    if (now >= combat.end) {
      combat.done = true;
      return;
    }
    if (combat.remaining === 0 || now < combat.next) return;
    game.player.knives = 12;
    game.player.shield = 3;
    if (combat.remaining % 2 === 0) arrangeClash();
    else arrangeDefeat();
    combat.remaining--;
    combat.next = now + 90;
    if (combat.remaining === 0) combat.end = now + 1000;
  }

  function timing(values, lengths) {
    const sorted = values.slice(0, lengths).sort();
    return { p95: lengths ? sorted[Math.ceil(lengths * .95) - 1] : 0, samples: lengths };
  }

  // 测试仅在回环地址且由本地测试夹具标记时开放。
  if (testing) {
    window.__orbitScreen = ({ x, z }) => scene.worldToClient(x, z);
    window.addEventListener('orbit:e2e', ({ detail }) => {
      if (detail === 'poll') void feed.poll();
      if (!active()) return;
      const { player } = game;
      if (detail === 'clash') arrangeClash();
      if (detail === 'defeat') arrangeDefeat();
      if (detail === 'double') {
        game.combo = 0;
        arrangeDefeat();
        arrangeDefeat(game.actors[3]);
      }
      if (detail === 'combat') {
        player.shield = 5;
        combat = { next: performance.now() + 1000, remaining: 10, end: Infinity, samples: 0, done: false };
      }
      if (detail === 'dense' || detail === 'midgame') {
        if (detail === 'midgame') {
          player.shield = 45;
          while (game.time < 38.2 && active()) {
            game.step(0, 0);
            announcements.advance(game.time * 1000);
          }
        }
        game.cluster(player.x, player.z, 560, 39);
        player.shield = 8;
      }
      if (detail === 'finish') {
        player.shield = 0;
        const attacker = game.actors.find(actor => actor.id && actor.active);
        if (attacker) game.hit(attacker, player);
      }
    }, listen);
  }

  game.start();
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
      return { phase: game.phase, score: game.score,
        best: record?.best ?? best.get(), gap: record?.gap, newRecord: record?.isNew ?? false,
        time: game.time, knives: game.player.knives, peak: game.peak, kills: game.kills, combo: game.combo,
        cooldown: game.cooldown, drops: game.dropCount,
        ai: game.actors.slice(1).filter(actor => actor.active).length, wave: game.wave, rains: game.rains,
        offline: feed.offline(), polls: feed.attempts, overflowBlocks: feed.overflow, frame: timing(frameTimes, Math.min(samples, frameTimes.length)),
        render: scene.stats(),
        ...(testing && { clashes, combat: combat?.done ? timing(combatTimes, combat.samples) : null, visibleRivals: scene.visibleRivals(game.actors), tactics: {
          actors: game.actors.filter(actor => actor.active).map(({ x, z, vx, vz, knives }) => ({ x, z, vx, vz, knives })),
          drops: game.drops.slice(0, game.dropCount).filter(drop => drop.wait <= 0 && !drop.owner)
            .map(({ x, z, count }) => ({ x, z, count })),
        } }),
      };
    },
  };
}
