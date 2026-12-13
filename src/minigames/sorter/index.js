import { createSorterAudio } from './audio.js';
import { sorterCopy, sorterName } from './copy.js';
import { createSorterFeed } from './feed.js';
import { createAutopilot, createStepper } from './driver.js';
import { advance, createRun, goal, MAILBOXES, summary } from './rules.js';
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
  let state, previous, objective, pointer, audio, scene, feed, observer, ui, debugTools;
  let phase = 'loading', pool = [], arrivals = [], auto = null, frame = 0, frozen = false;
  let startedAt, lastDelivery, trainBounds, dash = false, shownScore = -1, focusLost = document.hidden;
  const loop = createStepper(step);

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
    dash = false;
    loop.reset();
  }

  function begin() {
    clearControls();
    phase = focusLost || document.hidden ? 'paused' : 'playing';
    frozen = false;
    auto = null;
    startedAt = Date.now();
    lastDelivery = null;
    const roundSeed = seed !== null && seed.trim() && Number.isFinite(Number(seed)) ? Number(seed) : Math.random() * 2 ** 32;
    previous = state = createRun({ seed: roundSeed, best: ctx.score.best(), pool });
    objective = goal(state);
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
      return { x, z };
    }
    return pointer && scene.direction(pointer.x, pointer.y, state.player);
  }

  function step(command) {
    if (phase !== 'playing') return;
    const input = command ?? (auto ? auto(state) : { steer: steer(), dash });
    input.arrivals = arrivals;
    dash = false;
    const result = advance(state, input);
    if (arrivals.length) arrivals = [];
    previous = state;
    state = result.state;
    if (state.player.cargo !== previous.player.cargo) objective = goal(state);
    for (const e of result.events) {
      scene.event(e, previous, state);
      ui.event(e, state.tick);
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

  function arrow(kind, target, label, carPoint) {
    if (!target) { ui.arrow(kind, null); return; }
    const p = scene.project(target.x, target.z, kind === 'gold' ? .6 : 1.4);
    ui.arrow(kind, placeArrow(kind, p, carPoint, ui.stage.clientWidth, ui.stage.clientHeight), label);
  }

  function draw(alpha) {
    if (!state) return;
    ui.update(phase, state, objective);
    const playing = phase === 'playing', feedback = ui.hasFeedback();
    trainBounds = scene.draw(previous, state, alpha, playing, feedback);
    if (trainBounds && playing) {
      ui.placePanels(trainBounds);
      if (feedback) ui.placeFeedback(trainBounds);
    }
    if (shownScore !== state.score) ctx.setScore(shownScore = state.score);
    if (phase !== 'playing') return;
    const p = scene.project(state.player.x, state.player.z);
    const box = objective.kind === 'deliver' && MAILBOXES.find(b => b.bag === objective.bag);
    arrow('mailbox', box, box && copy.bags[box.bag], p);
    const gold = state.letters.find(l => l.gold) ?? state.scattered.find(l => l.gold);
    arrow('gold', gold, gold && copy.liveLabel(copy.bags[gold.bag], true), p);
    let threat, nearest = 15 ** 2;
    for (const car of state.rivals) {
      if (car.eliminated || car.target !== 0) continue;
      const distance = distance2(car, state.player);
      if (distance <= nearest) { nearest = distance; threat = car; }
    }
    arrow('threat', threat, threat && copy.targeted(threat.name), p);
    ui.liveTags(scene.liveMail(), scene.project);
  }

  function animate(now) {
    if (signal.aborted) return;
    frame = requestAnimationFrame(animate);
    if (phase === 'playing' && !frozen) draw(loop.frame(now));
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
    if (phase !== 'playing' || (!directions.has(key) && key !== ' ')) return;
    if (key === ' ' && event.target.closest?.('button')) return;
    event.preventDefault();
    if (event.isTrusted && !event.repeat) audio.wake();
    if (key === ' ') { if (!event.repeat) dash = true; }
    else { pointer = null; keys.add(key); }
  }

  function point(event) {
    if (phase !== 'playing' || event.isPrimary === false || (event.pointerType === 'touch' && !event.buttons)) return;
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return;
      ui.stage.focus({ preventScroll: true });
      ui.stage.setPointerCapture(event.pointerId);
    }
    pointer = { x: event.clientX, y: event.clientY };
  }

  function debug() {
    const view = state && {
      trainBounds,
      player: scene.project(state.player.x, state.player.z, .75),
      mailboxes: MAILBOXES.map(b => scene.project(b.x, b.z, 1.4)),
      letters: state.letters.map(l => scene.project(l.x, l.z, .45)),
      tail: state.player.tail.map(l => scene.project(l.x, l.z, .45)),
    };
    const retired = state?.rivals.concat(state.player).filter(c => c.eliminated)
      .sort((a, b) => b.eliminatedAt - a.eliminatedAt) ?? [];
    const standings = state && [...state.ranking, ...retired.map(c => c.id)];
    return { ...feed.stats(), render: scene.stats(), state: !state ? { phase } : {
      phase, shiftLeft: state.shiftLeft, tick: state.tick, shift: state.shift, score: state.score,
      tail: state.player.tail.length, cargo: state.player.cargo.length, rivals: state.rivals.length,
      letters: state.letters.length, gold: state.letters.filter(l => l.gold).length, gates: state.gates.length,
      player: { x: state.player.x, z: state.player.z }, over: state.over,
      ranking: [...state.ranking], result: state.result, report: state.over ? summary(state) : null,
      cars: [state.player, ...state.rivals].map(c => ({ id: c.id, name: copy.courierName(c.name),
        rank: standings.indexOf(c.id) + 1, target: c.target, stun: c.stun, eliminated: c.eliminated,
        mode: c.mode, x: c.x, z: c.z, tail: c.tail.length, shiftScore: c.shiftScore })),
      stats: { steals: state.stats.steals, stolen: state.stats.stolen }, scattered: state.scattered.length,
      delivered: state.delivered, lastDelivery, view,
    } };
  }

  function installCapture() {
    debugTools = {
      sorterAutopilot(on) { auto = on ? createAutopilot() : null; },
      sorterStep(steps, until) {
        if (phase !== 'playing') return;
        frozen = steps > 0;
        loop.reset();
        const delivered = state.delivered, steals = state.stats.steals;
        for (let i = 0; i < Math.min(600, steps) && phase === 'playing'; i++) {
          step();
          if (until === 'tail' && state.player.cargo.length >= 6 || until === 'delivery' && delivered < state.delivered
              || until === 'steal' && state.stats.steals > steals || until === 'gate' && state.gates.length) break;
        }
        draw(1);
      },
      sorterLoadTest() {
        if (phase !== 'playing') return;
        frozen = false;
        previous = state = loadTestRun(state);
        auto = null;
        objective = goal(state);
        draw(1);
      },
    };
    if (params.has('capture')) debugTools.sorterJump = jump;
    Object.assign(window.__debug ??= {}, debugTools);
  }

  function jump(target) {
    if (phase !== 'playing') return;
    const staged = ['threat', 'bump', 'scramble'].includes(target);
    const end = target === 'champion' || target === 'eliminated';
    if (!staged && !end && !(Number.isInteger(target) && target >= state.shift && target <= 5)) return;
    frozen = true;
    auto = null;
    clearControls();
    scene.reset();
    if (staged) {
      previous = state = prepareCapture(state, target);
      objective = goal(state);
      ui.update(phase, state, objective);
      step({});
      // 撞车保留半秒眩晕，收班给附近车辆一次重新选择散信的机会。
      const frames = target === 'scramble' ? 20 : target === 'bump' ? 5 : 0;
      for (let i = 0; i < frames; i++) step({});
    } else {
      while (!state.over && (end || state.shift < target)) {
        previous = state = prepareCapture(state, target);
        step({});
      }
    }
    objective = goal(state);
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
      pause, resume, restart,
      exit() {
        const back = container.closest('dialog.minigame')?.querySelector(':scope > header > button');
        if (back) back.click();
        else ctx.exit();
      },
      muted: ctx.muted,
      mute() { container.closest('dialog.minigame')?.querySelector('.minigame-mute')?.click(); },
    });
    audio = createSorterAudio(ctx, signal);
    const offMute = ctx.onMute(() => { if (phase === 'paused') ui.update(phase, state, objective); });
    signal.addEventListener('abort', offMute, { once: true });
    scene = createSorterScene(ui.stage, copy);
    if (!scene) throw new Error('无法创建邮局街区场景');
    feed = createSorterFeed({ ...ctx, signal }, { readCache: () => ctx.readVenueRecent('post') });
    if (capture) installCapture();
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
    for (const type of ['pointerleave', 'pointercancel', 'pointerup']) {
      listen(ui.stage, type, () => { pointer = null; });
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
