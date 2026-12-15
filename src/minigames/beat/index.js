import { beatCabinet } from '../../venue/arcade/catalog.js';
import { latestCityQueryState } from '../../city/query-state.js';
import { backfill } from '../../venue/backfill.js';
import { BEAT, buildChart, CENTER_LANE, LANES, LEAD_IN } from './chart.js';
import { BASE, calibrate, createJudge, getCalibration, laneForKey, setCalibration } from './judge.js';
import { createBeatAudio } from './audio.js';
import { BAR, sectionAt } from './music.js';
import { createBeatScene } from './scene.js';
import { beatCache, beatCoveredFromBlock } from './session-cache.js';
import { ensureTransfers, FULL_SONG_TRANSFERS } from './transfers.js';
import { createBeatUi } from './ui.js';

const NO_NOTES = [];
const ID = beatCabinet.id;
let calibrated = false, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function meta() {
  return { id: ID, name: beatCabinet.name };
}

export function mount(container, ctx) {
  const { signal } = ctx;
  const input = container.closest('dialog') ?? container;
  const ui = createBeatUi(container, ctx.lang);
  const scene = createBeatScene(ui.root, ui.words.space, ctx.holidaySkin);
  const down = new Map();
  const pressed = new Uint8Array(LANES);
  const missedReleases = new Set();
  let audio, chart, upcoming, judge, last, banner, beforePause, phase, frame, disposed = false;
  const chapters = [];
  const byId = new Map();
  const states = new Map();
  const used = new Set();
  let visibleNotes = NO_NOTES;
  let startAt = 0, lastAt = 0, pausedAt = 0, judged = 0, markedScore = 0;
  let chaptersCleared = 0, from = Infinity, to = -Infinity, reused = false;
  // 第 1 章结束时刻，之前的音符显示键位预示。
  let hintUntil = -Infinity;
  let requests = 0, bytes = 0, pages = 0, overflow = false, source = 'bus', difficulty = 'normal';
  let refreshIntroAt;
  let beats, taps, showBeats, calibrationToGame = false;

  const songTime = () => (audio?.time ?? 0) - startAt - getCalibration();
  const currentSection = time => chart && sectionAt(time, chart.sections);
  const running = () => phase === 'playing' || phase === 'countdown';
  const currentTime = () => running() ? songTime() : ['paused', 'result'].includes(phase) ? pausedAt : 0;
  const chapterProgress = time => Math.max(0, Math.min(1, (time - chart.start) / chart.chapterLength));
  const setPhase = value => { phase = value; ui.phase(value); };
  const listener = { signal };

  function refreshTransferProgress(now) {
    const { size, rate } = beatCache;
    const remaining = size < FULL_SONG_TRANSFERS && rate != null
      ? Math.ceil((FULL_SONG_TRANSFERS - size) / rate)
      : undefined;
    ui.transferProgress(size, remaining);
    refreshIntroAt = now + 1000;
  }

  function intro() {
    phase = 'intro';
    ui.intro({
      difficulty, reduced,
      onDifficulty: value => { difficulty = value; },
      onReduced: value => { reduced = value; },
      onStart: () => void begin(calibrated ? 'game' : 'calibrate-and-play'),
      onCalibrate: () => void begin('calibrate'),
    });
    refreshTransferProgress(performance.now());
  }

  function error(message, retry) {
    phase = 'empty';
    ui.empty(message, retry, ctx.exit);
  }

  async function begin(mode = 'game') {
    if (phase === 'loading' || signal.aborted) return;
    if (ctx.net.key !== 'mainnet' && mode === 'game') {
      error(ui.words.mainnetOnly, () => intro());
      return;
    }
    if (phase === 'paused') audio.silence();
    phase = 'loading';
    ui.loading();
    try {
      audio ??= createBeatAudio(ctx);
      await audio.resume();
      if (signal.aborted) return;
      if (mode !== 'game') {
        calibrationToGame = mode === 'calibrate-and-play';
        phase = 'calibration';
        showBeats = ui.calibration(() => finishCalibration(true));
        beats = audio.metronome();
        taps = [];
        return;
      }
    } catch {
      if (!signal.aborted) error(ui.words.audioError, () => intro());
      return;
    }
    await load();
  }

  function finishCalibration(skip) {
    if (phase !== 'calibration') return;
    if (!skip) setCalibration(calibrate(taps, beats));
    calibrated = true;
    audio.silence();
    if (calibrationToGame) {
      phase = 'loading';
      ui.loading();
      void load();
    } else intro();
  }

  async function load() {
    if (ctx.net.key !== 'mainnet') {
      error(ui.words.mainnetOnly, () => intro());
      return;
    }
    if (signal.aborted) return;
    const { head, blockSeconds } = latestCityQueryState(ctx.net.key) ?? {};
    const data = await ensureTransfers({
      cache: beatCache, backfill, net: ctx.net, signal, now: Date.now(), head, blockSeconds,
      beforeBlock: beatCoveredFromBlock,
    });
    if (signal.aborted) return;
    requests = data.requests;
    bytes = data.bytes;
    pages = data.pages;
    overflow = data.overflow;
    source = data.source;
    const transfers = beatCache.snapshot();
    const first = buildChart(transfers, { difficulty, debug: true });
    if (!first.notes.length) {
      error(ui.words.empty, () => void begin());
      return;
    }
    chapters.length = 0;
    byId.clear();
    states.clear();
    used.clear();
    from = Infinity;
    to = -Infinity;
    reused = false;
    upcoming = banner = undefined;
    judged = markedScore = chaptersCleared = 0;
    judge = createJudge({ notes: [] });
    chart = append(first, transfers);
    hintUntil = first.end;
    scene.reset();
    down.clear();
    pressed.fill(0);
    missedReleases.clear();
    last = undefined;
    ui.resetFeedback();
    ctx.setScore?.(0);
    startAt = audio.time + .10;
    audio.start(startAt, chart);
    setPhase('countdown');
    if (document.hidden || !document.hasFocus()) pause();
  }

  function append(nextChart, transfers) {
    nextChart.remaining = nextChart.notes.reduce((total, note) => total + (note.hold > 0 ? 2 : 1), 0);
    nextChart.total = nextChart.remaining;
    nextChart.earned = nextChart.score = 0;
    chapters.push(nextChart);
    for (const note of nextChart.notes) byId.set(note.id, { note, chapter: nextChart, transfer: transfers[note.source] });
    judge.append(nextChart.notes);
    visibleNotes = chapters.flatMap(entry => entry.notes);
    return nextChart;
  }

  function collect(entry, time) {
    for (const note of entry.notes) {
      if (note.t > time && !states.has(note.id)) continue;
      const { key, at } = byId.get(note.id).transfer;
      if (used.has(key)) reused = true;
      else used.add(key);
      from = Math.min(from, at);
      to = Math.max(to, at);
    }
  }

  function advance(time) {
    while (time >= chart.end - 2 * BAR) {
      if (!upcoming) {
        const transfers = beatCache.snapshot();
        upcoming = append(buildChart(transfers, { difficulty, chapter: chart.chapter + 1, debug: true }), transfers);
        audio.extend(upcoming);
      }
      if (time < chart.end) break;
      collect(chart, Infinity);
      chaptersCleared++;
      chart = upcoming;
      upcoming = undefined;
    }
  }

  function clearChapters() {
    let removed = false;
    while (chapters[0] !== chart && !chapters[0].remaining) {
      const cleared = chapters.shift();
      banner = {
        chapter: cleared.chapter, score: cleared.score, start: cleared.end,
        accuracy: cleared.total ? cleared.earned / (BASE.perfect * cleared.total) : 0,
      };
      for (const { id } of cleared.notes) {
        byId.delete(id);
        states.delete(id);
      }
      removed = true;
    }
    if (removed) visibleNotes = chapters.flatMap(entry => entry.notes);
  }

  function mark(result, time) {
    if (!result) return;
    for (const tick of result.pending ?? NO_NOTES) mark(tick, time);
    const { noteId, grade, whale } = result;
    const { note, chapter } = byId.get(noteId);
    chapter.score += result.score - markedScore;
    markedScore = result.score;
    ctx.setScore?.(result.score);
    if (grade === 'tick') {
      ui.holdTick(note.lane, result.combo, scene.padPosition(note.lane), reduced);
      return;
    }
    const head = !states.has(noteId);
    states.set(noteId, head && grade !== 'miss' && note.hold > 0 ? 1 : 2);
    chapter.remaining--;
    chapter.earned += BASE[grade] ?? 0;
    judged++;
    if (!head) audio.release(noteId);
    if (head && grade !== 'miss') {
      audio.hit(note, startAt + note.t);
      if (note.lane === CENTER_LANE) {
        scene.kick(time);
        if (!reduced) ui.kick();
      }
      if (whale) ui.whale();
    }
    lastAt = time;
    last = result;
  }

  function settleDue(time) {
    for (const result of judge.tick(time)) mark(result, time);
  }

  function finish() {
    if (phase !== 'paused') return;
    advance(pausedAt);
    settleDue(pausedAt);
    clearChapters();
    collect(chart, pausedAt);
    if (upcoming) collect(upcoming, pausedAt);
    const result = judge.result({ playedOnly: true });
    const summary = {
      chapter: chart.chapter, chaptersCleared, progress: chapterProgress(pausedAt),
      from, to, count: used.size, reused,
    };
    ctx.score.submit(result.score);
    audio.silence();
    phase = 'result';
    ui.resetFeedback();
    ui.result(summary, result, ctx.score.best(), () => void begin(), ctx.exit);
  }

  function pause() {
    if (!running()) return;
    beforePause = phase;
    pausedAt = songTime();
    phase = 'paused';
    void audio.pause().catch(() => {});
    ui.pause(resume, finish, () => void begin(), ctx.exit);
  }

  function resume() {
    if (phase !== 'paused') return;
    void audio.resume().catch(() => {});
    setPhase(beforePause);
    const time = songTime();
    settleDue(time);
    for (const lane of missedReleases) mark(judge.release(lane, time), time);
    missedReleases.clear();
  }

  function keydown(event) {
    if (event.key === 'Escape' && (running() || phase === 'paused')) {
      event.preventDefault();
      if (!event.repeat) {
        if (phase === 'paused') resume();
        else pause();
      }
      return;
    }
    const lane = laneForKey(event);
    if (lane === undefined || (!running() && phase !== 'calibration')) return;
    if (lane === CENTER_LANE) event.preventDefault();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (event.repeat) return;
    const at = audio.eventTime(event);
    if (phase === 'calibration') { taps.push(at); return; }
    const key = event.code || event.key;
    if (down.has(key)) return;
    down.set(key, lane);
    if (pressed[lane]++) return;
    const time = at - startAt - getCalibration();
    settleDue(time);
    scene.impact(lane, time);
    mark(judge.press(lane, time), time);
  }

  function keyup(event) {
    if ((running() || phase === 'calibration') && laneForKey(event) === CENTER_LANE) event.preventDefault();
    const key = event.code || event.key;
    const lane = down.get(key);
    if (lane === undefined) return;
    down.delete(key);
    if (running()) event.preventDefault();
    if (--pressed[lane]) return;
    if (phase === 'paused') missedReleases.add(lane);
    else if (running()) {
      const time = audio.eventTime(event) - startAt - getCalibration();
      settleDue(time);
      mark(judge.release(lane, time), time);
    }
  }

  function blur() {
    if (running()) pause();
    if (phase === 'paused') {
      for (const lane of down.values()) missedReleases.add(lane);
      down.clear();
      pressed.fill(0);
    }
  }

  function draw(now = performance.now()) {
    if (signal.aborted || disposed) return;
    frame = requestAnimationFrame(draw);
    if (phase === 'intro' && now >= refreshIntroAt) refreshTransferProgress(now);
    if (phase === 'calibration') {
      const i = Math.max(0, Math.min(8, Math.floor((audio.time - beats[0]) / BEAT) + 1));
      showBeats(i);
      if (audio.time > beats.at(-1) + BEAT) finishCalibration(false);
    }
    const time = currentTime();
    if (running()) {
      if (phase === 'countdown' && time >= LEAD_IN) setPhase('playing');
      advance(time);
      settleDue(time);
      clearChapters();
      ui.update({
        time, chapter: chart.chapter, progress: chapterProgress(time), lead: LEAD_IN,
        judge, last, age: time - lastAt, reduced, banner,
      });
    }
    const active = running() || phase === 'paused';
    const segment = active ? currentSection(time) : null;
    const section = segment?.section;
    const intensity = section === 'drop' ? .54 : section === 'build'
      ? .54 * Math.max(0, 1 - (segment.end - time) / BAR)
      : section === 'intro' || (active && time < LEAD_IN) ? -.29 : 0;
    scene.draw(time, active ? visibleNotes : NO_NOTES, states, pressed, reduced, difficulty, intensity, hintUntil);
  }

  input.addEventListener('keydown', keydown, { capture: true, signal });
  input.addEventListener('keyup', keyup, listener);
  window.addEventListener('blur', blur, listener);
  document.addEventListener('visibilitychange', () => { if (document.hidden) blur(); }, listener);
  // 离线 e2e 初始化标记只由测试注入，普通页面没有快进入口。
  if (window.__cityE2E) window.addEventListener('beat:e2e-finish', () => {
    if (!running()) return;
    const target = chart.end - .55;
    const shift = target - songTime();
    if (shift <= 0) return;
    // 先接上尾奏里的下一章，再平移到章末附近，由正常帧循环完成换章。
    advance(target);
    startAt -= shift;
    audio.advanceForTest(shift);
  }, listener);
  const readResources = () => ({ audio: audio?.stats() ?? { liveNodes: 0, state: 'closed' }, render: scene.stats() });
  // 宿主的 miniGameStatus 在打开期间合并这里的状态，供 e2e 读取。
  const liveDebug = () => {
    const note = visibleNotes.find(note => !states.has(note.id));
    const time = currentTime();
    const result = judge?.result();
    return {
      open: true, id: ID, phase, score: judge?.score ?? 0, combo: judge?.combo ?? 0,
      judged, ticks: result?.ticks ?? 0, counts: result?.counts ?? { perfect: 0, great: 0, good: 0, miss: 0 },
      chapter: chart?.chapter ?? 0, chapterStart: chart?.start ?? 0, chapterLength: chart?.chapterLength ?? 0,
      chaptersCleared, reused: reused || (chart?.reused ?? false),
      bars: chart?.bars ?? 0, section: currentSection(time)?.section ?? null,
      nextNote: note ? { t: note.t, lane: note.lane, hold: note.hold } : null,
      audioTime: time,
      ...readResources(), requests, bytes, pages, overflow, source, chartCount: chart?.count ?? 0, length: chart?.length ?? 0, lanes: LANES,
    };
  };

  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
  intro();
  draw();
  let closed;
  return {
    debug: liveDebug,
    // 关闭后的资源快照：音频上下文异步关闭完成后再刷新音频状态。
    closedDebug: () => closed,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      const closeTask = audio?.dispose();
      scene.dispose();
      closed = { id: ID, ...readResources() };
      void closeTask?.then(() => { if (audio) closed.audio = audio.stats(); });
      ui.root.remove();
    },
  };
}
