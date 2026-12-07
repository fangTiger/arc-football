import { MAILBAGS } from '../../venue/post/rules.js';
import { BAG_COLORS } from '../../venue/post/station.js';
import { createSorterAudio } from './audio.js';
import { sorterCopy, sorterName } from './copy.js';
import { createLetterQueue, createSorterFeed } from './feed.js';
import {
  advance, arrive, beltElapsed, canArrive, chooseBag, createRound, deadline, deliver, intervalMs, PRACTICE_COUNT, ROUND_MS, summarize,
} from './rules.js';
import { createSorterScene } from './scene.js';
import './style.css';

let hasPlayed = false;
let practiceNextRound = true;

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

function guideSteps(copy) {
  const list = element('ol', 'sorter-guide-steps');
  for (const [index, step] of copy.steps.entries()) {
    const item = element('li');
    const art = element('div', 'sorter-guide-art');
    art.setAttribute('aria-hidden', 'true');
    const letter = () => element('span', 'sorter-guide-letter', 'EUR');
    if (index === 0) art.append(letter());
    if (index === 1) {
      const arrows = element('span', 'sorter-guide-arrows');
      arrows.append(element('kbd', '', '←'), element('kbd', '', '→'));
      art.append(arrows);
    }
    if (index === 2) {
      art.append(element('kbd', '', copy.space), letter(), element('span', 'sorter-guide-flight', '↘'));
    }
    if (index !== 0) {
      const bags = element('span', 'sorter-guide-bags');
      for (const bag of index === 1 ? ['EUR', 'USD', 'GBP'] : ['EUR']) {
        const icon = element('span', 'sorter-guide-bag', bag);
        icon.style.setProperty('--bag', BAG_COLORS[MAILBAGS.indexOf(bag)]);
        bags.append(icon);
      }
      art.append(bags);
    }
    item.append(art, element('p', '', step));
    list.append(item);
  }
  return list;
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
  const nextLetter = element('div', 'sorter-next', copy.next);
  const practiceArrow = element('div', 'sorter-practice-arrow', '▼');
  for (const marker of [nextLetter, practiceArrow]) {
    marker.hidden = true;
    marker.setAttribute('aria-hidden', 'true');
  }
  stage.append(belt, bagBar, nextLetter, practiceArrow);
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
  const prefix = element('span');
  const badge = element('span', 'sorter-currency');
  const suffix = element('span', '', copy.bagSuffix);
  current.append(prefix, badge, suffix);
  const instructions = element('span', 'sorter-keys');
  const details = element('span', 'sorter-letter-details');
  const goldDetails = element('span', 'sorter-gold-details', copy.live);
  const practice = element('div', 'sorter-practice');
  const practiceCount = element('strong');
  const practiceHint = element('span');
  practice.append(practiceCount, practiceHint);
  const scoring = element('div', 'sorter-scoring', copy.scoring);
  scoring.setAttribute('role', 'status');
  scoring.hidden = true;
  readout.append(current, instructions, details, goldDetails, practice);
  const feedback = element('div', 'sorter-feedback');
  feedback.setAttribute('role', 'status');
  const scrim = element('div', 'sorter-scrim');
  const panel = element('section', 'sorter-card');
  panel.tabIndex = -1;
  scrim.append(panel);
  root.append(stage, hud, feedback, scoring, readout, scrim);
  container.append(root);

  let scene, audio, feed, letters, roundSignal;
  let state = createRound(), phase = 'loading';
  let motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0, origin = 0, startedAt = 0, pauseAt = 0, finishAt = 0;
  let lastArrival = -Infinity, messageUntil = -Infinity;
  let totals = { requests: 0, bytes: 0 };
  let selected, shownScore, shownTarget = -1, beginButton;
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

  function showPanel(title, body = [], { guide = false, focus = true } = {}) {
    panel.classList.toggle('sorter-guide', guide);
    panel.replaceChildren(element('h2', '', title), ...body);
    feedback.hidden = true;
    bagBar.inert = true;
    scrim.hidden = false;
    if (focus) panel.focus({ preventScroll: true });
  }

  function showGuide(review = false) {
    const actions = element('div', 'sorter-actions');
    const primary = button(review ? copy.backToPause : copy.loading);
    const leave = button(copy.exit);
    if (review) {
      phase = 'guide';
      practiceNextRound = true;
      primary.onclick = showPause;
    } else {
      beginButton = primary;
      primary.disabled = true;
      primary.onclick = begin;
    }
    leave.onclick = () => ctx.exit();
    actions.append(primary, leave);
    showPanel(copy.howTo, [
      guideSteps(copy), element('p', 'sorter-guide-rules', copy.guideRules),
      element('p', 'sorter-guide-source', copy.guideSource), actions,
    ], { guide: true });
    paintHud();
  }

  function set(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function paintHud() {
    const practicing = state.roundStartedAt === null;
    const seconds = practicing ? ROUND_MS / 1000 : Math.max(0, Math.ceil((deadline(state) - state.at) / 1000));
    if (root.dataset.phase !== phase) root.dataset.phase = phase;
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
    const target = MAILBAGS.indexOf(letter?.bag);
    const bagName = copy.bags[letter?.bag];
    set(prefix, letter ? copy.current : copy.waiting);
    badge.hidden = suffix.hidden = instructions.hidden = details.hidden = !letter;
    goldDetails.hidden = !letter?.live;
    if (letter) {
      if (badge.textContent !== bagName) badge.style.setProperty('--bag', BAG_COLORS[target]);
      set(badge, bagName);
      const chosen = MAILBAGS.indexOf(state.selected);
      set(instructions, chosen === target ? copy.deliver : copy.choose(chosen < target ? '→' : '←', bagName));
      set(details, [copy.category[letter.category], copy.kind[letter.kind], copy.tier[letter.tier]].join(' · '));
    }
    practice.hidden = !practicing;
    if (practicing) {
      set(practiceCount, copy.practice(state.practiceDone + 1, PRACTICE_COUNT));
      practiceHint.hidden = !letter;
      if (letter) set(practiceHint, copy.practiceHint(bagName));
    }
    scoring.hidden = phase !== 'playing' || !state.practiceDone || practicing || state.at - state.roundStartedAt >= 1350;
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
    messageUntil = state.at + (success ? 850 : 1350);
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
      const nextArrival = canArrive(state) && letters.peek() ? Math.max(state.at, lastArrival + intervalMs(state)) : Infinity;
      const first = state.letters[0];
      const nextDrop = first ? first.enteredAt + first.duration : Infinity;
      const practicing = state.roundStartedAt === null;
      // 回放为空时，先等真实来信；长时间无信则结束这次练习，供玩家重试。
      const idleEnd = practicing && !first && nextArrival === Infinity ? Math.max(0, lastArrival) + ROUND_MS : Infinity;
      const step = Math.min(until, nextArrival, nextDrop, deadline(state), idleEnd);
      const result = advance(state, step);
      state = result.state;
      if (step === idleEnd) {
        state = { ...state, status: 'no-mail' };
        practiceNextRound = true;
        break;
      }
      if (result.missed.length) {
        audio.play('error');
        showFeedback(copy.missed(copy.bags[result.missed.at(-1).letter.bag], practicing));
        if (practicing && state.roundStartedAt !== null) lastArrival = state.roundStartedAt;
      }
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
      const practicing = state.roundStartedAt === null;
      const previousScore = state.score;
      const result = deliver(state, bag);
      state = result.state;
      if (result.entry) {
        scene?.toss(result.entry, state.selected, state.at);
        if (result.correct) {
          if (!scene) audio.play('land');
          if (!practicing) {
            const points = '+' + copy.number(state.score - previousScore) + (result.entry.letter.live ? copy.goldPoints : '');
            showFeedback(state.combo >= 2 ? points + ' · ' + copy.chain(copy.number(state.combo)) : points, true);
          }
        } else {
          audio.play('error');
          showFeedback(copy.wrong(copy.bags[result.entry.letter.bag], copy.bags[state.selected]));
        }
        if (practicing && state.roundStartedAt !== null) lastArrival = state.roundStartedAt;
      }
    }
    if (state.status !== 'playing') finish(now);
    paintHud();
  }

  function paintBelt(at) {
    const children = belt.children;
    state.letters.forEach((entry, i) => {
      const { bag, live } = entry.letter;
      const node = children[i] ?? belt.appendChild(element('span'));
      set(node, copy.bags[bag]);
      node.classList.toggle('gold', live);
      node.classList.toggle('lead', i === 0);
      node.style.left = (8 + 82 * Math.min(1, (at - entry.enteredAt) / entry.duration)) + '%';
    });
    while (children.length > state.letters.length) belt.lastElementChild.remove();
  }

  function paintStage(at, animate = motion) {
    if (scene) scene.draw(state, at, { motion: animate, landed: () => audio.play('land') });
    else paintBelt(state.at);
    const lead = phase === 'playing' ? state.letters[0] : undefined;
    const target = lead && state.roundStartedAt === null ? MAILBAGS.indexOf(lead.letter.bag) : -1;
    nextLetter.hidden = !lead;
    practiceArrow.hidden = target < 0;
    practiceArrow.classList.toggle('bounce', animate);
    if (target !== shownTarget) {
      bagButtons[shownTarget]?.classList.remove('practice-target');
      bagButtons[target]?.classList.add('practice-target');
      shownTarget = target;
    }
    function place(node, point) {
      node.style.left = point.left + '%';
      node.style.top = point.top + '%';
    }
    if (lead) {
      place(nextLetter, scene ? scene.letterAnchor(lead, state.at) : {
        left: 6 + .88 * parseFloat(belt.firstElementChild.style.left), top: 56,
      });
    }
    if (target >= 0) {
      const stageBox = scene ? null : stage.getBoundingClientRect();
      const bagBox = scene ? null : bagButtons[target].getBoundingClientRect();
      place(practiceArrow, scene ? scene.bagAnchor(target) : {
        left: (bagBox.x + bagBox.width / 2 - stageBox.x) / stageBox.width * 100, top: 37,
      });
    }
  }

  function showResult(title = {
    time: copy.timeUp, 'out-of-lives': copy.outOfLives, 'no-mail': copy.practiceUnavailable,
  }[state.status]) {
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
    retry.onclick = () => { audio.wake(); void loadRound(); };
    leave.onclick = () => ctx.exit();
    actions.append(retry, leave);
    showPanel(title, [
      summary, element('h3', '', copy.distribution), list.children.length ? list : element('p', '', copy.noCorrect), note, actions,
    ]);
    paintHud();
  }

  function frame(now) {
    if (signal.aborted) return;
    if (phase === 'playing') {
      tick(now - origin);
      if (state.status !== 'playing') finish(now);
    }
    const at = phase === 'finishing' ? state.at + now - finishAt : state.at;
    if (at > messageUntil) feedback.hidden = true;
    paintHud();
    paintStage(at);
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
      paintStage(state.at, false);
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

  function showPause() {
    phase = 'paused';
    const resumeButton = button(copy.resume), help = button(copy.howTo), leave = button(copy.exit);
    const toggle = element('input');
    toggle.type = 'checkbox';
    toggle.checked = motion;
    toggle.onchange = () => { motion = toggle.checked; if (!motion) feedback.classList.remove('pop'); };
    const label = element('label', 'sorter-motion', copy.motion);
    label.prepend(toggle);
    resumeButton.onclick = () => { audio.wake(); resume(); };
    help.onclick = () => showGuide(true);
    leave.onclick = () => ctx.exit();
    const actions = element('div', 'sorter-actions');
    actions.append(resumeButton, help, leave);
    paintHud();
    paintStage(state.at, false);
    showPanel(copy.paused, [label, actions]);
  }

  function pauseGame() {
    if (phase !== 'playing') return;
    pauseAt = performance.now();
    tick(pauseAt - origin);
    if (state.status !== 'playing') { finish(pauseAt); return; }
    cancelAnimationFrame(raf);
    showPause();
  }

  function begin() {
    if (phase !== 'ready') return;
    audio.wake();
    state = createRound({ practice: practiceNextRound });
    practiceNextRound = false;
    hasPlayed = true;
    phase = 'playing';
    origin = performance.now();
    scrim.hidden = true;
    bagBar.inert = false;
    root.focus({ preventScroll: true });
    feed.start(letters.addLive);
    resize();
    raf = requestAnimationFrame(frame);
  }

  async function loadRound() {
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
    lastArrival = messageUntil = -Infinity;
    feedback.hidden = true;
    scene?.reset();
    paintHud();
    if (hasPlayed) showPanel(copy.loading, [], { focus: false });
    else showGuide();
    resize();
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
    phase = 'ready';
    if (hasPlayed) begin();
    else {
      beginButton.disabled = false;
      set(beginButton, copy.start);
      paintHud();
    }
  }

  listen(pause, 'click', pauseGame);
  listen(window, 'resize', resize);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  signal.addEventListener('abort', () => resizeObserver.disconnect(), { once: true });
  listen(root, 'pointerdown', () => audio.wake());
  bagButtons.forEach((node, i) => listen(node, 'click', () => {
    root.focus({ preventScroll: true });
    toss(MAILBAGS[i]);
  }));
  listen(window, 'keydown', event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      // 暂停层先消费 Esc。其余状态留给宿主的冒泡监听或 dialog cancel。
      if (phase === 'paused' || phase === 'guide') {
        event.preventDefault();
        event.stopPropagation();
        if (phase === 'guide') showPause();
        else resume();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (phase === 'ready' && !hasPlayed && (key === ' ' || key === 'enter') &&
        (!event.target.closest?.('button, input, select, textarea, a') || event.target === beginButton)) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) begin();
      return;
    }
    if (phase !== 'playing') return;
    if ((key === ' ' || key === 'enter') && event.target.closest?.('button, input, select, textarea, a')) return;
    if (!['arrowleft', 'arrowright', 'a', 'd', ' ', 'enter'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    audio.wake();
    if (key === ' ' || key === 'enter') {
      if (!event.repeat) toss();
    } else {
      state = chooseBag(state, key === 'a' || key === 'arrowleft' ? -1 : 1);
      if (bagBar.contains(event.target)) root.focus({ preventScroll: true });
    }
  }, { capture: true });

  // 加载在后台进行，宿主可立即获得释放句柄。
  void loadRound();
  return {
    dispose,
    debug() {
      if (signal.aborted) return null;
      const { status, at, score, combo, lives, selected } = state;
      const { requests, bytes } = feed.stats();
      return {
        id: 'sorter',
        state: { phase, status, elapsedMs: Math.round(at - (state.roundStartedAt ?? at)), beltElapsedMs: Math.round(beltElapsed(state)),
          practice: state.roundStartedAt === null ? state.practiceDone + 1 : 0,
          score, combo, lives, selected, onBelt: state.letters.length,
          current: state.letters[0]?.letter ?? null },
        render: scene?.stats() ?? { calls: 0, triangles: 0 },
        requests: totals.requests + requests, bytes: totals.bytes + bytes,
      };
    },
  };
}
