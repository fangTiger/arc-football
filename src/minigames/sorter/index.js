import { MAILBAGS } from '../../venue/post/rules.js';
import { createSorterAudio } from './audio.js';
import { sorterCopy, sorterName } from './copy.js';
import { createLetterQueue, createSorterFeed } from './feed.js';
import { advance, arrive, BELT_MS, chooseBag, createRound, deliver, intervalMs, ROUND_MS, summarize } from './rules.js';
import { createSorterScene } from './scene.js';
import './style.css';

export function meta() {
  return { id: 'sorter', name: { ...sorterName } };
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function button(text) {
  const node = element('button', '', text);
  node.type = 'button';
  return node;
}

export async function mount(container, ctx) {
  const controller = new AbortController();
  const { signal } = controller;
  if (ctx.signal.aborted) return { dispose() {}, debug: () => null };
  const language = typeof ctx.lang === 'function' ? ctx.lang() : ctx.lang;
  const copy = sorterCopy(language);
  const root = element('section', 'sorter');
  root.lang = language === 'zh' ? 'zh-CN' : 'en';
  root.tabIndex = -1;
  root.setAttribute('aria-label', copy.name);
  const stage = element('div', 'sorter-stage');
  const belt = element('div', 'sorter-belt');
  const bagBar = element('div', 'sorter-bags');
  const bagButtons = MAILBAGS.map(bag => {
    const target = button();
    target.setAttribute('aria-label', copy.bags[bag]);
    return target;
  });
  bagBar.append(...bagButtons);
  stage.append(belt, bagBar);
  const hud = element('header', 'sorter-hud');
  const stats = element('dl', 'sorter-stats');
  const statValues = {};
  for (const key of ['time', 'lives', 'combo', 'best']) {
    const item = element('div');
    statValues[key] = element('dd');
    item.append(element('dt', '', copy[key]), statValues[key]);
    stats.append(item);
  }
  const pause = button(copy.pause);
  hud.append(stats, pause);
  const readout = element('div', 'sorter-readout');
  const current = element('strong');
  const instructions = element('span', 'sorter-keys', copy.keys);
  readout.append(current, instructions);
  const feedback = element('div', 'sorter-feedback');
  feedback.setAttribute('role', 'status');
  const scrim = element('div', 'sorter-scrim');
  const panel = element('section', 'sorter-card');
  panel.tabIndex = -1;
  scrim.append(panel);
  root.append(stage, hud, feedback, readout, scrim);
  container.append(root);

  let scene, audio, feed, letters, roundSignal;
  let state = createRound(), phase = 'loading';
  let motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0, origin = 0, startedAt = 0, pauseAt = 0, finishAt = 0;
  let lastArrival = -Infinity, messageAt = -Infinity;
  let totals = { requests: 0, bytes: 0 };
  let selected, shownLetter, shownPhase, shownScore;
  const listen = (node, type, fn, options) => node.addEventListener(type, fn, { ...options, signal });
  const dispose = () => controller.abort();

  signal.addEventListener('abort', () => {
    ctx.signal.removeEventListener('abort', dispose);
    roundSignal?.abort();
    cancelAnimationFrame(raf);
    scene?.dispose();
    root.remove();
  }, { once: true });
  ctx.signal.addEventListener('abort', dispose, { once: true });

  try {
    audio = createSorterAudio(ctx, signal);
    scene = createSorterScene(stage, copy);
    if (!scene) {
      root.classList.add('sorter-flat');
      bagButtons.forEach((node, i) => { node.textContent = copy.bags[MAILBAGS[i]]; });
    }
  } catch (error) {
    dispose();
    throw error;
  }

  function showPanel(title, body = [], focus = true) {
    panel.replaceChildren(element('h2', '', title), ...body);
    feedback.hidden = true;
    bagBar.inert = true;
    scrim.hidden = false;
    if (focus) panel.focus({ preventScroll: true });
  }

  function set(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function paintHud() {
    const seconds = Math.max(0, Math.ceil((ROUND_MS - state.at) / 1000));
    set(statValues.time, Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
    if (shownScore !== state.score) {
      shownScore = state.score;
      ctx.setScore(state.score);
    }
    set(statValues.lives, copy.number(state.lives));
    set(statValues.combo, copy.number(state.combo) + ' · ×' + state.multiplier);
    set(statValues.best, copy.number(ctx.score.best() ?? 0));
    if (selected !== state.selected) {
      selected = state.selected;
      bagButtons.forEach((node, i) => node.setAttribute('aria-pressed', String(MAILBAGS[i] === selected)));
    }
    const letter = state.letters[0]?.letter;
    if (letter !== shownLetter || phase !== shownPhase) {
      shownLetter = letter; shownPhase = phase;
      const waiting = phase === 'loading' ? copy.loading : state.status === 'no-mail' ? copy.empty : copy.waiting;
      current.textContent = letter
        ? [copy.current, copy.bags[letter.bag], copy.category[letter.category], copy.kind[letter.kind],
          copy.tier[letter.tier], ...(letter.live ? [copy.live] : [])].join(' · ')
        : waiting;
      current.classList.toggle('gold', Boolean(letter?.live));
    }
    pause.disabled = phase !== 'playing';
  }

  function showFeedback(text, success = false) {
    feedback.classList.toggle('good', success);
    feedback.classList.remove('pop');
    feedback.textContent = text;
    feedback.hidden = false;
    if (success && motion) {
      void feedback.offsetWidth;
      feedback.classList.add('pop');
      scene?.shake(state.at);
    }
    messageAt = state.at;
  }

  function finish(now) {
    phase = 'finishing';
    finishAt = now;
    feed.stop();
    roundSignal.abort();
    ctx.score.submit(state.score);
  }

  function tick(until) {
    // 掉落与到时用规则时钟处理。每次出信按当下连击重算间隔。
    while (state.status === 'playing') {
      const nextArrival = letters.peek() ? Math.max(state.at, lastArrival + intervalMs(state)) : Infinity;
      const nextDrop = (state.letters[0]?.enteredAt ?? Infinity) + BELT_MS;
      const step = Math.min(until, nextArrival, nextDrop, ROUND_MS);
      const result = advance(state, step);
      state = result.state;
      if (result.missed.length) { audio.play('error'); showFeedback(copy.missed); }
      if (state.status !== 'playing') break;
      // 同刻的漏投先改变出信间隔，下一次迭代用新速度。
      if (!result.missed.length && step === nextArrival) {
        lastArrival = step;
        state = arrive(state, letters.take());
        audio.play('stamp');
      }
      if (step === until) break;
    }
  }

  function toss(bag) {
    if (phase !== 'playing') return;
    const now = performance.now();
    audio.wake();
    tick(now - origin);
    if (state.status === 'playing') {
      const result = deliver(state, bag);
      state = result.state;
      if (result.entry) {
        scene?.toss(result.entry, state.selected, state.at);
        if (result.correct) {
          if (!scene) audio.play('land');
          if (state.combo >= 2) showFeedback(copy.chain(copy.number(state.combo)), true);
        } else {
          audio.play('error');
          showFeedback(copy.wrong);
        }
      }
    }
    if (state.status !== 'playing') finish(now);
  }

  function paintBelt(at) {
    const children = belt.children;
    state.letters.forEach((entry, i) => {
      const { bag, live } = entry.letter;
      const node = children[i] ?? belt.appendChild(element('span'));
      set(node, copy.bags[bag]);
      node.classList.toggle('gold', live);
      node.style.left = (8 + 82 * Math.min(1, (at - entry.enteredAt) / BELT_MS)) + '%';
    });
    while (children.length > state.letters.length) belt.lastElementChild.remove();
  }

  function showResult(title = state.status === 'time' ? copy.timeUp : copy.outOfLives) {
    phase = 'ended';
    const { score, bestCombo, distribution } = summarize(state);
    const summary = element('dl', 'sorter-stats');
    for (const [label, value] of [[copy.score, score], [copy.bestCombo, bestCombo], [copy.best, ctx.score.best() ?? 0]]) {
      const item = element('div');
      item.append(element('dt', '', label), element('dd', '', copy.number(value)));
      summary.append(item);
    }
    const list = element('ul', 'sorter-distribution');
    for (const bag of MAILBAGS) {
      const n = distribution[bag];
      if (!n) continue;
      const item = element('li');
      item.append(element('span', '', copy.bags[bag]), element('strong', '', copy.number(n)));
      list.append(item);
    }
    const note = element('div', 'sorter-source');
    note.append(...copy.data(letters?.summary() ?? { real: 0 }, startedAt).map(line => element('p', '', line)));
    const actions = element('div', 'sorter-actions');
    const retry = button(copy.restart), leave = button(copy.exit);
    retry.onclick = () => { audio.wake(); void start(); };
    leave.onclick = () => ctx.exit();
    actions.append(retry, leave);
    showPanel(title, [
      summary, element('h3', '', copy.distribution), list.children.length ? list : element('p', '', copy.noCorrect), note, actions,
    ]);
  }

  function frame(now) {
    if (signal.aborted) return;
    if (phase === 'playing') {
      tick(now - origin);
      if (state.status !== 'playing') finish(now);
    }
    const at = phase === 'finishing' ? state.at + now - finishAt : state.at;
    if (at - messageAt > 650) feedback.hidden = true;
    paintHud();
    if (scene) {
      scene.draw(state, at, { motion, landed: () => audio.play('land') });
    } else paintBelt(state.at);
    if (phase === 'finishing' && now - finishAt >= 530) showResult();
    if (phase === 'playing' || phase === 'finishing') raf = requestAnimationFrame(frame);
  }

  function placeButtons() {
    if (!scene) return;
    bagButtons.forEach((node, i) => {
      const { left, top, width, height } = scene.bagBounds(i);
      Object.assign(node.style, { left: left + '%', top: top + '%', width: width + '%', height: height + '%' });
    });
  }

  function resize() {
    if (!root.clientWidth || !root.clientHeight) return;
    if (phase !== 'playing' && phase !== 'finishing') {
      scene?.draw(state, state.at, { motion: false, landed: () => {} });
    }
    scene?.fit();
    placeButtons();
  }

  function resume() {
    if (phase !== 'paused') return;
    origin += performance.now() - pauseAt;
    phase = 'playing';
    scrim.hidden = true;
    bagBar.inert = false;
    root.focus({ preventScroll: true });
    raf = requestAnimationFrame(frame);
  }

  function pauseGame() {
    if (phase !== 'playing') return;
    pauseAt = performance.now();
    tick(pauseAt - origin);
    if (state.status !== 'playing') { finish(pauseAt); return; }
    phase = 'paused';
    cancelAnimationFrame(raf);
    const resumeButton = button(copy.resume), leave = button(copy.exit);
    const toggle = element('input');
    toggle.type = 'checkbox';
    toggle.checked = motion;
    toggle.onchange = () => { motion = toggle.checked; if (!motion) feedback.classList.remove('pop'); };
    const label = element('label', 'sorter-motion', copy.motion);
    label.prepend(toggle);
    resumeButton.onclick = () => { audio.wake(); resume(); };
    leave.onclick = () => ctx.exit();
    const actions = element('div', 'sorter-actions');
    actions.append(resumeButton, leave);
    paintHud();
    if (scene) scene.draw(state, state.at, { motion: false, landed: () => audio.play('land') });
    else paintBelt(state.at);
    showPanel(copy.paused, [label, actions]);
  }

  async function start() {
    if (signal.aborted) return;
    if (feed) {
      const stats = feed.stats();
      totals = { requests: totals.requests + stats.requests, bytes: totals.bytes + stats.bytes };
    }
    roundSignal?.abort();
    const round = roundSignal = new AbortController();
    feed = createSorterFeed({ ...ctx, signal: round.signal }, { readCache: () => ctx.readVenueRecent('post') });
    state = createRound();
    letters = undefined;
    phase = 'loading';
    lastArrival = messageAt = -Infinity;
    feedback.hidden = true;
    scene?.reset();
    paintHud();
    showPanel(copy.loading, [], false);
    startedAt = Date.now();
    let replay;
    try {
      replay = await feed.load();
    } catch (error) {
      if (round.signal.aborted) return;
      throw error;
    }
    if (round.signal.aborted) return;
    if (ctx.net?.key !== 'mainnet') {
      state = { ...state, status: 'no-mail' };
      showResult(copy.empty);
      paintHud();
      resize();
      return;
    }
    letters = createLetterQueue(replay.entries);
    feed.start(letters.addLive);
    phase = 'playing';
    origin = performance.now();
    scrim.hidden = true;
    bagBar.inert = false;
    root.focus({ preventScroll: true });
    resize();
    raf = requestAnimationFrame(frame);
  }

  listen(pause, 'click', pauseGame);
  listen(window, 'resize', resize);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  signal.addEventListener('abort', () => resizeObserver.disconnect(), { once: true });
  listen(root, 'pointerdown', () => audio.wake());
  bagButtons.forEach((node, i) => listen(node, 'click', () => toss(MAILBAGS[i])));
  listen(window, 'keydown', event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      // 暂停层先消费 Esc。其余状态留给宿主的冒泡监听或 dialog cancel。
      if (phase === 'paused') {
        event.preventDefault();
        event.stopPropagation();
        resume();
      }
      return;
    }
    if (phase !== 'playing' || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if ((key === ' ' || key === 'enter') && event.target.closest?.('button, input, select, textarea, a')) return;
    if (!['arrowleft', 'arrowright', 'a', 'd', ' ', 'enter'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    audio.wake();
    if (key === ' ' || key === 'enter') {
      if (!event.repeat) toss();
    } else {
      state = chooseBag(state, key === 'a' || key === 'arrowleft' ? -1 : 1);
    }
  }, { capture: true });

  // 加载在后台进行，宿主可立即获得释放句柄。
  void start();
  return {
    dispose,
    debug() {
      if (signal.aborted) return null;
      const { status, at, score, combo, lives, selected } = state;
      const { requests, bytes } = feed.stats();
      return {
        id: 'sorter',
        state: { phase, status, elapsedMs: Math.round(at), score, combo, lives, selected, onBelt: state.letters.length,
          current: state.letters[0]?.letter ?? null },
        render: scene?.stats() ?? { calls: 0, triangles: 0 },
        requests: totals.requests + requests, bytes: totals.bytes + bytes,
      };
    },
  };
}
