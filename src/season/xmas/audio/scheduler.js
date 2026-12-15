import { playlistForPhase, SCORES, twelveScore } from './scores.js';

const TEMPOS = { frost: 72, light: 84, medium: 96, blizzard: 108 };
const TIMBRES = new Map([
  ['usdc.transfer', { instrument: 'celesta', priority: 1 }],
  ['eurc.transfer', { instrument: 'celesta', priority: 1 }],
  ['x402', { instrument: 'handbell', priority: 2 }],
  ['mint', { instrument: 'glockenspiel', priority: 3 }],
  ['usdc.mint', { instrument: 'glockenspiel', priority: 3 }],
  ['eurc.mint', { instrument: 'glockenspiel', priority: 3 }],
  ['bridge', { instrument: 'harp', priority: 4 }],
  ['whale', { instrument: 'churchBell', priority: 5 }],
]);

const MAJOR = [
  [0, 4, 7], [7, 11, 14], [5, 9, 12], [9, 12, 16], [2, 5, 9],
];
const MINOR = [
  [0, 3, 7], [7, 11, 14], [5, 8, 12], [8, 12, 15], [3, 7, 10],
];
const MINOR_SCORES = new Set(['godRest', 'weThreeKings']);
const LOOKAHEAD = .03;
const QUIET_TICKS = 8;

function eventTimbres(batch) {
  const events = new Map();
  for (const group of [batch?.raw ?? [], batch?.compound ?? []]) {
    for (const event of group) {
      const timbre = TIMBRES.get(event?.kind);
      if (!timbre || event.animate === false || event.backfill || event.replay) continue;
      // 原始转账和由它衍生的鲸鱼、x402 等事件共用一个交易触发。
      const key = event.hash ?? event.id ?? event;
      const previous = events.get(key);
      if (!previous || timbre.priority > previous.priority) events.set(key, timbre);
    }
  }
  return events.values();
}

export function createCarolScheduler({ play }) {
  let playlist = playlistForPhase(), twelveDay = 5, track = 0, score, notes, chords;
  let mode = 'chain', bpm = TEMPOS.light, tickLength = 15 / bpm;
  let running = false, nextAt, tick, barTick, barIndex, measure;
  let noteIndex, nextLead, lastPitch, chord, lastGhost, lastInput;
  let pending, lastEventAt = -Infinity, newEvents = 0, ornament = false;
  const recent = [];

  function clearEvents() {
    pending = null;
    ornament = false;
    lastEventAt = -Infinity;
    newEvents = 0;
    recent.length = 0;
  }

  function resetClock(now) {
    nextAt = now + .015;
    barIndex = barTick = tick = noteIndex = nextLead = 0;
    measure = score.bars[0].ticks;
    lastPitch = null;
    chord = chords[0];
    lastGhost = lastInput = 0;
    clearEvents();
  }

  function selectTrack(index) {
    track = index;
    const id = playlist[track];
    score = id === 'twelveDays' ? twelveScore(twelveDay) : SCORES[id];
    notes = score.bars.flatMap(bar => bar.notes);
    chords = MINOR_SCORES.has(id) ? MINOR : MAJOR;
  }

  function start(now) {
    running = true;
    resetClock(now);
  }

  function stop() {
    running = false;
    clearEvents();
  }

  function ingest(batch, now) {
    if (!running || mode !== 'chain') return;
    for (const timbre of eventTimbres(batch)) {
      if (pending) ornament = true;
      if (!pending || timbre.priority > pending.priority) pending = timbre;
      newEvents++;
      lastEventAt = now;
    }
  }

  function emit(instrument, pitch, duration, volume, role, delay = 0) {
    play({ instrument, pitch, at: nextAt + delay, duration, volume, role });
  }

  function rotate() {
    selectTrack((track + 1) % playlist.length);
    noteIndex = 0;
    lastPitch = null;
    chord = chords[0];
    barIndex = 0;
  }

  function lead(eighth) {
    if ((mode === 'chain' && !eighth) || tick < nextLead) return;
    if (noteIndex === notes.length) {
      if (barTick !== 0) return;
      rotate();
    }
    const [pitch, duration] = notes[noteIndex];
    const classic = mode === 'classic';
    const ghost = !classic && !pending;

    if (pitch !== null) {
      if (ghost && tick - Math.max(lastGhost, lastInput) < QUIET_TICKS) return;
      const instrument = pending?.instrument ?? (classic ? 'musicBox' : 'celesta');
      const volume = ghost ? .019 : instrument === 'churchBell' ? .12 : .19;
      emit(instrument, pitch, Math.max(.18, .94 * duration * tickLength), volume, 'lead');
      lastPitch = pitch;
      if (ghost) lastGhost = tick;
      pending = null;
    }
    nextLead = tick + duration;
    noteIndex++;
  }

  function accompaniment() {
    if (barTick === 0) {
      const pitch = lastPitch ?? notes[0][0] ?? score.tonic;
      const degree = (pitch - score.tonic + 24) % 12;
      const preferred = chords[[0, 0, 2, 1][barIndex % 4]];
      chord = [preferred, ...chords].find(intervals => intervals.some(interval => interval % 12 === degree)) ?? preferred;
      emit('choir', score.tonic + chord[1] - 12, (measure - .2) * tickLength, .095, 'pad');
      emit('choir', score.tonic + chord[2] - 12, (measure - .2) * tickLength, .087, 'pad');
      if (barIndex % 2 === 0) emit('sleigh', 72, .21, .024, 'percussion');
    }
    if (barTick % 4 === 0) {
      const interval = barTick === 0 ? chord[0] : chord[2];
      emit('harp', score.tonic + interval - 24, .38, barTick === 0 ? .14 : .081, 'bass');
    }
  }

  function step() {
    const eighth = tick % 2 === 0;
    if (eighth && newEvents) {
      recent.push({ tick, count: newEvents });
      newEvents = 0;
      lastInput = tick;
    }
    if (barTick === 0) {
      tickLength = 15 / bpm;
      measure = score.bars[barIndex % score.bars.length].ticks;
    }
    const previous = score;
    lead(eighth);
    if (previous !== score) measure = score.bars[0].ticks;
    if (eighth) {
      if (ornament && lastPitch !== null) emit('handbell', lastPitch + 12, .22, .035, 'ornament', .055);
      ornament = false;
    }
    accompaniment();
    tick++;
    barTick++;
    if (barTick === measure) {
      barTick = 0;
      barIndex++;
    }
    nextAt += tickLength;
    while (recent.length && tick - recent[0].tick > measure * 2) recent.shift();
  }

  function advance(now) {
    if (!running) return;
    if (nextAt < now - .1) {
      // 前台卡顿后保留曲目位置，跳过过时的声部与事件。
      nextAt = now + .015;
      lastInput = tick;
      if (now - lastEventAt > .1) clearEvents();
    }
    while (nextAt <= now + LOOKAHEAD) step();
  }

  selectTrack(0);
  return {
    start, stop, ingest, advance,
    setPhase(phase, now, through = 5) {
      const next = playlistForPhase(phase);
      if (next === playlist && through === twelveDay) return false;
      twelveDay = through;
      playlist = next;
      selectTrack(0);
      if (running) resetClock(now);
      return true;
    },
    setWeather(weather) { if (Object.hasOwn(TEMPOS, weather)) bpm = TEMPOS[weather]; },
    setMode(next, now) {
      if (!['chain', 'classic'].includes(next) || next === mode) return false;
      mode = next;
      if (running) resetClock(now);
      return true;
    },
    treePitch() {
      const pitch = score.tonic + (chord ?? chords[0])[2];
      return pitch < 75 ? pitch + 12 : pitch;
    },
    snapshot() {
      return {
        track: score.title,
        recentEvents: newEvents + recent.reduce((sum, window) => sum + window.count, 0),
      };
    },
  };
}
