import { createSorterAudio } from './audio.js';
import { sorterCopy, sorterName } from './copy.js';
import { createSorterFeed } from './feed.js';
import { createAutopilot, createStepper } from './driver.js';
import { advance, createRun, MAILBOXES, VEHICLES, summary } from './rules.js';
import { createSorterScene } from './scene.js';
import { createSorterUI } from './ui.js';
import { distance2 } from './world.js';
import { placeArrow } from './view.js';
import { loadTestRun, prepareCapture } from './capture.js';
import './style.css';

export function meta() { return { id: 'sorter', name: { ...sorterName } }; }

let bestPlace = Infinity;
const directions = new Set(['a', 'd', 'w', 's', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown']);

export function mount(container, ctx) {
  const controller = new AbortController();
  const { signal } = controller;
  ctx.signal.throwIfAborted();
  const listen = (node, type, listener, options) => node.addEventListener(type, listener, { ...options, signal });
  const lang = typeof ctx.lang === 'function' ? ctx.lang() : ctx.lang;
  const copy = sorterCopy(lang);
  const params = new URLSearchParams(location.search);
  const seed = params.get('seed');
  const capture = params.has('capture') || window.__cityE2E;
  const keys = new Set();
  let state, previous, pointer, audio, scene, feed, observer, ui, debugTools;
  let phase = 'loading', pool = [], arrivals = [], auto = null, frame = 0, frozen = false;
  let startedAt, lastDelivery, trainBounds, crashTick, buttons = 0, shownScore = -1, focusLost = document.hidden;
  const loop = createStepper(step);

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let reducedPreference = false;
  try { reducedPreference = localStorage.getItem('arc-sorter-reduced') === 'true'; } catch { /* 可在会话内切换。 */ }
  const reduced = () => motion.matches || reducedPreference;
  function syncMotion() {
    ui.root.dataset.reduced = String(reduced());
    if (reduced()) loop.clearEffects();
    draw(1);
  }

  function dispose() {
    if (signal.aborted) return;
    controller.abort();
    cancelAnimationFrame(frame);
    observer?.disconnect();
    feed?.stop();
    scene?.dispose();
    ui?.root.remove();
    if (debugTools) {
      for (const [key, fn] of Object.entries(debugTools)) {
        if (window.__debug[key] === fn) delete window.__debug[key];
      }
    }
    ctx.signal.removeEventListener('abort', dispose);
  }

  function clearControls() {
    keys.clear();
    pointer = null;
    buttons = 0;
    loop.reset();
  }

  function begin() {
    clearControls();
    phase = focusLost || document.hidden ? 'paused' : 'playing';
    frozen = false;
    auto = null;
    startedAt = Date.now();
    lastDelivery = crashTick = null;
    arrivals = [];
    ui.reset();
    const roundSeed = seed !== null && seed.trim() && Number.isFinite(Number(seed)) ? Number(seed) : Math.random() * 2 ** 32;
    previous = state = createRun({ seed: roundSeed, best: ctx.score.best(), pool });
    audio.reset();
    scene.reset();
    draw(1);
    if (phase === 'playing') ui.stage.focus({ preventScroll: true });
  }

  function pause() {
    if (phase !== 'playing') return;
    clearControls();
    frozen = false;
    audio.reset();
    phase = 'paused';
    draw(1);
  }

  function resume() {
    if (phase !== 'paused' || document.hidden) return;
    focusLost = false;
    clearControls();
    phase = 'playing';
    audio.wake();
    draw(1);
    ui.stage.focus({ preventScroll: true });
  }

  function restart() {
    if (phase !== 'paused' && phase !== 'over') return;
    audio.wake();
    begin();
    feed.start(incoming);
  }

  function steer() {
    if (keys.size) {
      const x = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
      const z = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
      if (x || z) return { x, z };
    }
    return pointer && scene.direction(pointer.x, pointer.y, state.player);
  }

  function step(command) {
    if (phase !== 'playing') return;
    const input = command ?? (auto ? auto(state) : { steer: steer(),
      boost: keys.has(' ') || !!(buttons & 1), drift: keys.has('shift') || !!(buttons & 2) });
    const result = advance(state, { ...input, arrivals });
    if (arrivals.length) arrivals = [];
    previous = state;
    state = result.state;
    for (const e of result.events) {
      scene.event(e, previous, state);
      ui.event(e, state.tick, state);
      auto?.event(e, state.tick);
      loop.impact(e, reduced());
      if (e.type === 'crash' && e.victim === 0) crashTick = state.tick;
      audio.event(e);
      if (e.type === 'deliver' && e.id === 0) {
        lastDelivery = { count: e.count, score: e.score, multiplier: e.multiplier, tick: state.tick };
      }
    }
    audio.update(state);
    if (state.over) {
      phase = 'over';
      feed.stop();
      clearControls();
      audio.reset();
      const report = summary(state);
      ctx.score.submit(state.score);
      bestPlace = Math.min(bestPlace, report.place);
      draw(1);
      ui.result(report, bestPlace, startedAt);
    }
  }

  function arrow(kind, target, label, carPoint, offscreenOnly = false) {
    if (!target) { ui.arrow(kind, null); return; }
    const p = scene.project(target.x, target.z, kind === 'gold' ? .6 : 1.4);
    if (offscreenOnly && p.left > 5 && p.left < 95 && p.top > 8 && p.top < 93) { ui.arrow(kind, null); return; }
    ui.arrow(kind, placeArrow(kind, p, carPoint, ui.stage.clientWidth, ui.stage.clientHeight), label);
  }

  function draw(alpha, holdScene = false) {
    if (!state) return;
    ui.update(phase, state);
    const playing = phase === 'playing', feedback = ui.hasFeedback();
    if (!holdScene || !trainBounds) trainBounds = scene.draw(previous, state, alpha, playing, feedback);
    if (trainBounds && playing) {
      ui.placePanels(trainBounds);
      if (feedback) ui.placeFeedback(trainBounds);
    }
    if (shownScore !== state.score) ctx.setScore(shownScore = state.score);
    if (phase !== 'playing') return;
    const p = scene.project(state.player.x, state.player.z);
    arrow('mailbox', MAILBOXES[state.hotBox], copy.hotLabel, p, true);
    arrow('preview', state.hotIn <= 5 && state.timeLeft > state.hotIn && MAILBOXES[state.nextHotBox], copy.previewLabel, p, true);
    const gold = state.letters.find(l => l.gold);
    arrow('gold', gold, gold && copy.liveLabel(copy.bags[gold.bag], true), p);
    let threat, nearest = 144;
    for (const car of state.rivals) {
      if (car.crashed || car.target !== 0 || car.mode !== 'cutoff' || state.player.crashed) continue;
      const dx = car.x - state.player.x, dz = car.z - state.player.z;
      const forward = dx * Math.cos(state.player.heading) + dz * Math.sin(state.player.heading);
      const distance = dx * dx + dz * dz;
      if (forward > 0 && distance <= nearest) { nearest = distance; threat = car; }
    }
    arrow('threat', threat, threat && copy.targeted(threat.name), p);
    let recovery;
    if (crashTick != null && !state.player.crashed) {
      for (const l of state.scattered) {
        if (l.owner === 0 && l.dropped === crashTick && (!recovery || distance2(l, state.player) < distance2(recovery, state.player))) recovery = l;
      }
      if (!recovery) crashTick = null;
    }
    arrow('recovery', recovery, copy.recoveryLabel, p);
    ui.liveTags(scene.liveMail(), scene.project);
  }

  function animate(now) {
    if (signal.aborted) return;
    frame = requestAnimationFrame(animate);
    if (phase === 'playing' && !frozen) {
      const alpha = loop.frame(now);
      draw(alpha, loop.visual.hitstopLeft > 0 && loop.visual.dt === 0);
    }
  }

  function keyDown(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === 'escape' && (phase === 'playing' || phase === 'paused')) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) phase === 'playing' ? pause() : resume();
      return;
    }
    if (phase === 'over' && (key === 'r' || key === ' ')) {
      event.preventDefault();
      if (!event.repeat) restart();
      return;
    }
    if (phase !== 'playing' || (!directions.has(key) && key !== ' ' && key !== 'shift')) return;
    if (key === ' ' && event.target.closest?.('button')) return;
    event.preventDefault();
    if (event.isTrusted && !event.repeat) audio.wake();
    if (directions.has(key)) pointer = null;
    keys.add(key);
  }

  function point(event) {
    if (phase !== 'playing' || event.isPrimary === false || (event.pointerType === 'touch' && !event.buttons)) return;
    if (event.type === 'pointerdown') {
      if (event.button !== 0 && event.button !== 2) return;
      ui.stage.focus({ preventScroll: true });
      ui.stage.setPointerCapture(event.pointerId);
    }
    buttons = event.buttons;
    pointer = { x: event.clientX, y: event.clientY };
  }

  function debug() {
    if (!state) return { ...feed.stats(), render: scene.stats(), state: { phase } };
    const cars = [state.player, ...state.rivals];
    const carInfo = c => ({
      id: c.id, name: copy.courierName(c.name), rank: state.ranking.indexOf(c.id) + 1,
      banked: c.banked, target: c.target, crashed: c.crashed, invulnerable: c.invulnerable,
      mode: c.mode, x: c.x, z: c.z, heading: c.heading, tail: c.tail.length, boost: c.boost, boosting: c.boosting,
      drift: { ...c.drift }, driftBoostLeft: c.driftBoostLeft, kills: c.kills, crashes: c.crashes,
      topSpeed: VEHICLES[c.vehicle].speed * c.traits.speed, speed: c.speed,
      delivering: c.delivering && { ...c.delivering },
    });
    const view = {
      trainBounds, player: scene.project(state.player.x, state.player.z, .75),
      cars: cars.map(c => scene.project(c.x, c.z, .75)),
      mailboxes: MAILBOXES.map(b => scene.project(b.x, b.z, 1.4)),
      letters: state.letters.map(l => scene.project(l.x, l.z, .45)),
      tail: state.player.tail.map(l => scene.project(l.x, l.z, .45)),
    };
    return { ...feed.stats(), render: scene.stats(), state: {
      phase, time: state.time, timeLeft: state.timeLeft, tick: state.tick, score: state.score, rush: state.rush,
      tail: state.player.tail.length, hotBox: state.hotBox, letters: state.letters.length,
      gold: state.letters.filter(l => l.gold).length, over: state.over,
      ranking: [...state.ranking], report: state.over ? summary(state) : null,
      cars: cars.map(carInfo), player: carInfo(state.player), scattered: state.scattered.length,
      stats: { crashes: cars.reduce((n, c) => n + c.crashes, 0) }, lastDelivery, visual: { ...loop.visual }, view,
    } };
  }

  function installCapture() {
    debugTools = {
      sorterAutopilot(on) { auto = on ? createAutopilot() : null; },
      sorterStep(steps, until) {
        if (phase !== 'playing') return;
        frozen = steps > 0;
        if (!frozen) loop.reset();
        const delivered = lastDelivery, kills = state.player.kills;
        for (let i = 0; i < Math.min(600, steps) && phase === 'playing'; i++) {
          step();
          if (until === 'tail' && state.player.tail.length >= 6 || until === 'delivery' && delivered !== lastDelivery
              || until === 'kill' && state.player.kills > kills) break;
        }
        draw(1);
      },
      sorterFrame(milliseconds) {
        if (phase !== 'playing') return;
        frozen = true;
        const alpha = loop.elapse(Math.max(0, Math.min(1000, milliseconds)) / 1000);
        draw(alpha, loop.visual.hitstopLeft > 0 && loop.visual.dt === 0);
      },
      sorterLoadTest() {
        if (phase !== 'playing') return;
        frozen = false;
        previous = state = loadTestRun(state);
        auto = null;
        clearControls();
        scene.reset();
        ui.reset();
        draw(1);
      },
    };
    if (params.has('capture')) debugTools.sorterJump = jump;
    Object.assign(window.__debug ??= {}, debugTools);
  }

  function jump(target) {
    if (phase !== 'playing' || !['drive', 'drift', 'threat', 'kill', 'crash', 'delivery', 'sprint', 'result'].includes(target)) return;
    frozen = true;
    auto = null;
    clearControls();
    scene.reset();
    ui.reset();
    previous = state = prepareCapture(state, target);
    draw(1);
    if (target === 'drift') {
      // 沿街过一个宽弯，让长车尾跟随真实的漂移轨迹。
      for (let i = 1; i <= 120; i++) {
        const angle = i * .03;
        step({ steer: { x: Math.cos(angle), z: Math.sin(angle) }, boost: true, drift: true });
      }
    } else if (target === 'delivery') {
      for (let i = 0; i < 92; i++) step({});
    } else if (target !== 'drive' && target !== 'threat') {
      step({});
    }
    draw(1);
  }

  // 没有回放的主网开局等首批真实来信，收到后也能用这批样本再开。
  function incoming(batch) {
    if (signal.aborted) return;
    if (phase === 'loading') {
      pool = batch.map(letter => ({ ...letter, live: false }));
      begin();
    } else if (phase === 'playing' || phase === 'paused') {
      arrivals.push(...batch);
    }
  }

  try {
    ctx.signal.addEventListener('abort', dispose, { once: true });
    ui = createSorterUI(container, copy, {
      pause, resume, restart, reduced,
      toggleReduced() {
        reducedPreference = !reducedPreference;
        try { localStorage.setItem('arc-sorter-reduced', String(reducedPreference)); } catch { /* 本局仍然生效。 */ }
        syncMotion();
      },
      exit() {
        const back = container.closest('dialog.minigame')?.querySelector(':scope > header > button');
        if (back) back.click();
        else ctx.exit();
      },
      muted: ctx.muted,
      mute() { container.closest('dialog.minigame')?.querySelector('.minigame-mute')?.click(); },
    });
    audio = createSorterAudio(ctx, signal);
    const offMute = ctx.onMute(() => { if (phase === 'paused') ui.update(phase, state); });
    signal.addEventListener('abort', offMute, { once: true });
    scene = createSorterScene(ui.stage, copy, reduced, ctx.holidaySkin);
    if (!scene) throw new Error('无法创建邮局街区场景');
    feed = createSorterFeed({ ...ctx, signal }, { readCache: () => ctx.readVenueRecent('post') });
    if (capture) installCapture();
    listen(motion, 'change', syncMotion);
    syncMotion();
    observer = new ResizeObserver(() => draw(1));
    observer.observe(ui.stage);
    listen(window, 'blur', () => { focusLost = true; pause(); });
    listen(window, 'focus', () => { focusLost = false; });
    listen(document, 'visibilitychange', () => { if (document.hidden) pause(); });
    listen(window, 'keydown', keyDown, { capture: true });
    listen(window, 'keyup', e => keys.delete(e.key.toLowerCase()));
    listen(ui.root, 'pointerdown', () => audio.wake(), { capture: true });
    listen(ui.stage, 'pointerdown', point);
    listen(ui.stage, 'pointermove', point);
    listen(ui.stage, 'contextmenu', e => e.preventDefault());
    for (const type of ['pointerleave', 'pointercancel', 'lostpointercapture', 'pointerup']) {
      listen(ui.stage, type, () => { pointer = null; buttons = 0; });
    }
    frame = requestAnimationFrame(animate);
    void feed.load().then(replay => {
      if (signal.aborted) return;
      pool = replay.entries.map(entry => entry.letter);
      if (pool.length) begin();
      if (ctx.net?.key !== 'mainnet') { phase = 'empty'; ui.empty(); return; }
      feed.start(incoming);
    }).catch(error => {
      if (signal.aborted) return;
      console.error('邮局信件加载失败', error);
      phase = 'empty';
      ui.empty();
    });
  } catch (error) {
    dispose();
    throw error;
  }
  return { dispose, debug };
}
