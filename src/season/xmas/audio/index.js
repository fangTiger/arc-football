import { bus } from '../../../bus.js';
import { twelfthDay } from '../../calendar.js';
import { TREE_PHRASE } from './scores.js';
import { createCarolScheduler } from './scheduler.js';
import { clockScore } from './clock.js';
import { createCarolSynth } from './synth.js';
import { createMarketCarols } from './market.js';

const COUNTDOWN = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76];
const TREE_INTERVAL = .65;
const SHORT_FANFARE = [...TREE_PHRASE.slice(0, 4), ...TREE_PHRASE.slice(-3)];
const controllers = new WeakMap();

/** 由节日分块调用。初始状态可由调用方传入，后续以季节总线为准。 */
export function startCarol({ audio, initialState } = {}) {
  if (controllers.has(audio)) return controllers.get(audio);
  let lastGift = -Infinity;
  let enabled = false, available = false, ceremony = 'done', preludePlayed = false, shortCeremony = false;
  let midnight, effectTimer, output, synth, timer = null, lastTick = 11, lastTree = -Infinity, lastSleigh = -Infinity;
  let bedGain = 1, lastSkate = -Infinity;
  const spatial = createMarketCarols(note => synth.play(note));
  const scheduler = createCarolScheduler({ play: note => synth.play({ ...note, volume: note.volume * bedGain }) });
  const clock = () => output?.context.currentTime ?? 0;

  function stopMusic() {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
    scheduler.stop();
    spatial.reset();
    bedGain = 1;
  }

  function stopEffect() {
    clearInterval(effectTimer);
    effectTimer = undefined;
  }

  function releaseOutput() {
    stopMusic();
    stopEffect();
    if (midnight !== 'quiet') midnight = undefined;
    synth?.stop();
    output?.dispose();
    output = synth = null;
    lastTree = lastSleigh = lastGift = -Infinity;
  }

  function playPhrase(instrument, notes, tickLength) {
    let at = clock() + .018;
    for (const [index, [note, length]] of notes.entries()) {
      const duration = Math.max(.14, length * tickLength * .93);
      if (instrument === 'brass') {
        synth.play({ instrument, pitch: note, at, duration, volume: .26 });
        if (index === 0 || index === notes.length - 1 || length >= 6) {
          synth.play({ instrument, pitch: note - 12, at, duration, volume: .15 });
        }
      } else {
        synth.play({ instrument, pitch: note + 12, at, duration, volume: .23 });
      }
      at += length * tickLength;
    }
  }

  function sync() {
    if (!enabled || !available || ceremony === 'waiting') {
      releaseOutput();
      return;
    }
    if (!output) {
      output = audio.createCityMusicOutput();
      if (!output) return;
      synth = createCarolSynth(output);
    }
    if (ceremony === 'done' && !midnight) {
      if (timer !== null) return;
      const pump = () => {
        const now = clock();
        bedGain = spatial.advance(now);
        scheduler.advance(now);
      };
      scheduler.start(clock());
      timer = setInterval(pump, 20);
      pump();
    } else if (ceremony === 'armed' && !preludePlayed) {
      preludePlayed = true;
      playPhrase('musicBox', TREE_PHRASE, .126);
    }
  }

  function onState(state) {
    enabled = state?.enabled === true;
    if (!enabled) {
      ceremony = 'done';
      midnight = undefined;
      lastTick = 11;
      preludePlayed = false;
      shortCeremony = false;
    } else {
      if (scheduler.setPhase(state.phase, clock(), state.date ? (twelfthDay(state.date) || (state.phase === 'epiphany' ? 12 : 5)) : 5) && timer !== null) synth.stop();
    }
    sync();
  }

  function enterCeremony(next) {
    stopMusic();
    synth?.stop();
    ceremony = next;
    sync();
  }

  function onCeremony(event) {
    const type = typeof event === 'string' ? event : event?.type;
    if (!enabled) return;
    if (type === 'armed' && (ceremony === 'done' || ceremony === 'waiting')) {
      lastTick = 11;
      preludePlayed = false;
      enterCeremony('armed');
    } else if (type === 'tick' && (ceremony === 'armed' || ceremony === 'tick' || ceremony === 'done')) {
      const { n } = event;
      if (!Number.isInteger(n) || n < 1 || n >= lastTick) return;
      if (ceremony !== 'tick') enterCeremony('tick');
      lastTick = n;
      synth?.play({ instrument: 'handbell', pitch: COUNTDOWN[10 - n], at: clock(), duration: .58, volume: .23 });
    } else if (type === 'lit' && ceremony !== 'lit') {
      enterCeremony('lit');
      if (synth) playPhrase('brass', shortCeremony ? SHORT_FANFARE : TREE_PHRASE, .095);
    } else if ((type === 'done' || type === 'skip') && ceremony !== 'done') {
      if (type === 'skip') releaseOutput();
      lastTick = 11;
      enterCeremony('done');
    }
  }

  function onTree(event) {
    if (timer === null || event?.type !== 'light') return;
    const now = clock();
    if (now - lastTree < TREE_INTERVAL) return;
    const brightness = Math.min(1, Math.log10(1 + Math.max(0, Number(event.amount) || 0)) / 6);
    const played = synth.play({
      instrument: 'glockenspiel', pitch: scheduler.treePitch(), at: now,
      duration: .25, volume: .014 + .017 * brightness, brightness,
    });
    if (played) lastTree = now;
  }

  function onSleigh(event) {
    if (!synth || event?.type !== 'launch') return;
    const now = clock();
    if (now - lastSleigh < 2.4) return;
    if (synth.play({ instrument: 'sleigh', pitch: 72, at: now, duration: .18, volume: .12 })) lastSleigh = now;
  }

  function onSkate(event) {
    const gain = spatial.iceGain(), now = clock();
    if (timer === null || event?.type !== 'entry' || gain < .06 || now - lastSkate < .7) return;
    if (synth.play({ instrument: 'skate', pitch: 64, at: now, duration: .23, volume: gain * .085 })) lastSkate = now;
  }

  function onClock(event) {
    if (!enabled) return;
    if (event.type === 'end') {
      if (!midnight) return;
      if (effectTimer != null) synth?.stop();
      stopEffect();
      midnight = undefined;
      if (output) {
        output.destination.gain.cancelScheduledValues(clock());
        output.destination.gain.setValueAtTime(output.level, clock());
      }
      sync();
      return;
    }
    if (event.type === 'quiet') {
      stopEffect();
      stopMusic();
      midnight = 'quiet';
      output?.destination.gain.setTargetAtTime(.0001, clock(), .6);
      return;
    }
    if (event.type === 'ring' && (midnight || ceremony !== 'done' || !output)) return;
    if (event.type !== 'ring') {
      stopMusic();
      synth?.stop();
      midnight = event.type;
      if (event.type === 'new-year') scheduler.setPhase('new-years-day', clock());
      sync();
    }
    if (!output) return;
    if (event.type !== 'ring') {
      output.destination.gain.cancelScheduledValues(clock());
      output.destination.gain.setValueAtTime(output.level, clock());
    }
    stopEffect();
    const notes = clockScore(event), origin = clock() + .02;
    let next = 0;
    const pump = () => {
      const now = clock();
      while (next < notes.length && origin + notes[next].at < now - .15) next++;
      while (next < notes.length && origin + notes[next].at <= now + .14) {
        const note = notes[next++];
        synth?.play({ ...note, at: origin + note.at });
      }
      if (next < notes.length) return;
      const tail = notes.at(-1);
      if (tail && now <= origin + tail.at + tail.duration) return;
      stopEffect();
      if (event.type === 'new-year' || event.type === 'christmas') {
        midnight = undefined;
        sync();
      }
    };
    effectTimer = setInterval(pump, 25);
    pump();
  }

  function onTwelveNote(day) {
    const now = clock();
    if (!synth || ceremony !== 'done' || midnight || now - lastGift < .8) return;
    const notes = day === 12 ? [43, 43, 48, 43] : day === 11 ? [67] : day === 3 ? [55, 57] : [79, 81];
    const instrument = day === 12 ? 'sleigh' : day === 11 ? 'brass' : 'celesta';
    for (const [index, pitch] of notes.entries()) synth.play({ instrument, pitch,
      at: now + index * .095, duration: day === 11 ? .3 : .17, volume: .045 });
    lastGift = now;
  }

  const subscriptions = [
    audio.onCityMusicChange(canPlay => { available = canPlay; sync(); }),
    bus.on('season:state', onState),
    bus.on('season:ceremony', onCeremony),
    bus.on('season:tree', onTree),
    bus.on('season:midnight', onClock),
    bus.on('season:sleigh', onSleigh),
    bus.on('season:skate', onSkate),
    bus.on('season:twelve-note', onTwelveNote),
    bus.on('city:events', batch => scheduler.ingest(batch, clock())),
  ];
  const snapshot = () => {
    const { track, recentEvents } = scheduler.snapshot();
    return {
      track: enabled ? (midnight === 'quiet' ? null : midnight === 'christmas' ? 'Silent Night'
        : midnight === 'new-year' ? 'Westminster Quarters' : ceremony === 'done' ? track : 'O Tannenbaum') : null,
      voices: synth?.voiceCount() ?? 0,
      recentEvents,
      muted: !output,
      spatial: enabled && timer !== null ? spatial.track() : null,
    };
  };
  const debug = typeof window !== 'undefined' ? (window.__debug ??= {}) : null;
  if (debug) debug.carol = snapshot;
  const controller = {
    setDistances: spatial.setDistances,
    prepareCeremony(mode) {
      if (!enabled || ceremony !== 'done' || midnight) return;
      shortCeremony = mode === 'short';
      enterCeremony('waiting');
    },
    setMode(mode) {
      if (scheduler.setMode(mode, clock()) && timer !== null) synth.stop();
    },
    setWeather: scheduler.setWeather,
    dispose() {
      if (controllers.get(audio) !== controller) return;
      controllers.delete(audio);
      enabled = false;
      subscriptions.forEach(unsubscribe => unsubscribe());
      releaseOutput();
      if (debug?.carol === snapshot) delete debug.carol;
    },
  };
  controllers.set(audio, controller);
  if (initialState) onState(initialState);
  return controller;
}
