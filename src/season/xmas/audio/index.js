import { bus } from '../../../bus.js';
import { twelfthDay } from '../../calendar.js';
import { createCarolScheduler } from './scheduler.js';
import { clockScore } from './clock.js';
import { createCarolSynth } from './synth.js';
import { createMarketCarols } from './market.js';
import { createRecordingPlayer } from './recording-player.js';
import { createRadioMix } from './radio-mix.js';

const TREE_INTERVAL = .65;
const controllers = new WeakMap();
const pausedRecordings = new WeakMap();

/** 由节日分块调用。初始状态可由调用方传入，后续以季节总线为准。 */
export function startCarol({ audio, initialState } = {}) {
  if (controllers.has(audio)) return controllers.get(audio);
  let lastGift = -Infinity;
  let enabled = false, available = false;
  let room = 'map', radioPaused = false;
  const duckReasons = new Set();
  let midnight, effectTimer, output, synth, timer = null, lastTree = -Infinity, lastSleigh = -Infinity;
  let bedGain = 1, lastSkate = -Infinity, mix;
  const spatial = createMarketCarols(note => synth.play(note));
  const scheduler = createCarolScheduler({ play: note => synth.play({ ...note, volume: note.volume * bedGain }) });
  const clock = () => output?.context.currentTime ?? 0;
  const recording = createRecordingPlayer(() => scheduler.start(clock()), pausedRecordings.get(audio));
  pausedRecordings.delete(audio);

  function pump() {
    const now = clock();
    const gain = room === 'map' ? spatial.advance(now) : 1;
    if (gain !== bedGain) {
      bedGain = gain;
      output.dryDestination.gain.setTargetAtTime(output.level * bedGain, now, .08);
    }
    scheduler.advance(now);
  }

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
    recording.disconnect();
    if (midnight !== 'quiet') midnight = undefined;
    synth?.stop();
    mix?.dispose();
    output?.dispose();
    output = synth = mix = null;
    lastTree = lastSleigh = lastGift = -Infinity;
  }

  function sync() {
    if (!enabled || !available) {
      releaseOutput();
      return;
    }
    if (!output) {
      output = audio.createCityMusicOutput();
      if (!output) return;
      synth = createCarolSynth(output);
      mix = createRadioMix(output, room, duckReasons.size > 0);
    }
    if (!midnight && !radioPaused) {
      if (timer !== null) return;
      timer = setInterval(pump, 20);
      recording.resume(output);
      pump();
    }
  }

  function onState(state) {
    enabled = state?.enabled === true;
    if (!enabled) {
      midnight = undefined;
      radioPaused = false;
      duckReasons.clear();
    } else {
      if (scheduler.setPhase(state.phase, clock(), state.date ? (twelfthDay(state.date) || (state.phase === 'epiphany' ? 12 : 5)) : 5) && timer !== null) synth.stop();
      if (recording.setPhase(state.phase) && timer !== null) {
        scheduler.stop();
        recording.resume(output);
      }
    }
    sync();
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
    if (!enabled || room === 'house') return;
    if (event.type === 'end') {
      if (!midnight) return;
      if (effectTimer != null) synth?.stop();
      stopEffect();
      midnight = undefined;
      restoreMusicGain();
      sync();
      return;
    }
    if (event.type === 'quiet') {
      stopEffect();
      stopMusic();
      midnight = 'quiet';
      recording.pause(true);
      output?.destination.gain.setTargetAtTime(.0001, clock(), .6);
      output?.dryDestination.gain.setTargetAtTime(.0001, clock(), .6);
      return;
    }
    if (event.type === 'ring' && (midnight || !output)) return;
    if (event.type !== 'ring') {
      stopMusic();
      recording.pause();
      synth?.stop();
      midnight = event.type;
      if (event.type === 'new-year' && !event.replay) {
        scheduler.setPhase('new-years-day', clock());
        recording.setPhase('new-year', true);
      }
      sync();
    }
    if (!output) return;
    if (event.type !== 'ring') restoreMusicGain();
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

  function restoreMusicGain() {
    if (!output) return;
    for (const node of [output.destination, output.dryDestination]) {
      node.gain.cancelScheduledValues(clock());
      node.gain.setValueAtTime(output.level, clock());
    }
  }

  function onTwelveNote(day) {
    const now = clock();
    if (!synth || midnight || now - lastGift < .8) return;
    const notes = day === 12 ? [43, 43, 48, 43] : day === 11 ? [67] : day === 3 ? [55, 57] : [79, 81];
    const instrument = day === 12 ? 'sleigh' : day === 11 ? 'brass' : 'celesta';
    for (const [index, pitch] of notes.entries()) synth.play({ instrument, pitch,
      at: now + index * .095, duration: day === 11 ? .3 : .17, volume: .045 });
    lastGift = now;
  }

  function onAvailability(canPlay, nextRoom) {
    available = canPlay;
    if (room !== nextRoom) {
      room = nextRoom;
      radioPaused = false;
      duckReasons.clear();
      mix?.setDucked(false);
      mix?.setRoom(room);
      spatial.reset();
      if (midnight || effectTimer != null) {
        stopEffect();
        synth?.stop();
        midnight = undefined;
        restoreMusicGain();
      }
    }
    sync();
  }

  const radio = {
    get track() { return enabled ? recording.track ?? null : null; },
    get playing() { return enabled && recording.playing; },
    get paused() { return radioPaused; },
    next() {
      if (enabled && room === 'house' && recording.track) recording.next();
    },
    toggle() {
      if (!enabled || room !== 'house') return;
      radioPaused = !radioPaused;
      if (radioPaused) {
        stopMusic();
        recording.pause();
        synth?.stop();
      } else sync();
    },
    duck(reason, active) {
      if (!enabled || room !== 'house') return;
      const wasDucked = duckReasons.size > 0;
      if (active) duckReasons.add(reason);
      else duckReasons.delete(reason);
      if (wasDucked !== (duckReasons.size > 0)) mix?.setDucked(!wasDucked);
    },
  };

  const subscriptions = [
    audio.onCityMusicChange(onAvailability),
    bus.on('season:state', onState),
    bus.on('season:tree', onTree),
    bus.on('season:midnight', onClock),
    bus.on('season:sleigh', onSleigh),
    bus.on('season:skate', onSkate),
    bus.on('season:twelve-note', onTwelveNote),
    bus.on('city:events', batch => scheduler.ingest(batch, clock())),
  ];
  const snapshot = () => {
    const { track, recentEvents } = scheduler.snapshot();
    const show = midnight === 'christmas' ? 'Silent Night' : midnight === 'new-year' ? 'Westminster Quarters' : null;
    const recorded = show ? null : recording.track;
    return {
      track: enabled ? show ?? recorded?.title ?? (midnight === 'quiet' ? null : track) : null,
      source: recorded ? 'recording' : 'synth',
      playing: recorded ? recording.playing : show ? effectTimer != null : timer !== null,
      voices: synth?.voiceCount() ?? 0,
      recentEvents,
      muted: !output,
      spatial: enabled && room === 'map' && timer !== null ? spatial.track() : null,
      room,
      ducked: duckReasons.size > 0,
    };
  };
  const debug = typeof window !== 'undefined' ? (window.__debug ??= {}) : null;
  if (debug) debug.carol = snapshot;
  const controller = {
    radio,
    setDistances: spatial.setDistances,
    setMode(mode) {
      if (scheduler.setMode(mode, clock()) && timer !== null) synth.stop();
    },
    setWeather: scheduler.setWeather,
    dispose({ preservePosition = false } = {}) {
      if (controllers.get(audio) !== controller) return;
      controllers.delete(audio);
      enabled = false;
      subscriptions.forEach(unsubscribe => unsubscribe());
      releaseOutput();
      const playback = recording.dispose(preservePosition);
      if (playback) pausedRecordings.set(audio, playback);
      if (debug?.carol === snapshot) delete debug.carol;
    },
  };
  controllers.set(audio, controller);
  if (initialState) onState(initialState);
  return controller;
}
