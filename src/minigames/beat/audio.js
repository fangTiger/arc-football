import { BEAT, CENTER_LANE, GRID, GRID_START } from './chart.js';
import { BAR, chordAt, lanePitch, layersAt, midiToHz } from './music.js';

const LOOK_AHEAD = .12;

export function createBeatAudio(ctx) {
  const clock = new AudioContext({ latencyHint: 'interactive' });
  const master = clock.createGain();
  const accompaniment = clock.createGain();
  const live = new Set([master, accompaniment]);
  const voices = new Map();
  accompaniment.connect(master);
  master.connect(clock.destination);
  const applyMute = muted => { master.gain.value = muted ? 0 : .72; };
  applyMute(ctx.muted());
  const unsubscribe = ctx.onMute(() => applyMute(ctx.muted()));

  const noise = clock.createBuffer(1, clock.sampleRate, clock.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let timer, closeTask, musicAt, stopAt;

  function disconnect(source) {
    const nodes = voices.get(source);
    if (!nodes) return;
    voices.delete(source);
    source.onended = null;
    for (const node of nodes) {
      node.disconnect();
      live.delete(node);
    }
  }

  function voice(source, filter, at, duration, peak, attack = .006, output = master) {
    const gain = clock.createGain();
    const nodes = filter ? [source, filter, gain] : [source, gain];
    for (const [i, node] of nodes.entries()) {
      live.add(node);
      node.connect(nodes[i + 1] ?? output);
    }
    voices.set(source, nodes);
    source.onended = () => disconnect(source);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    source.start(at);
    source.stop(at + duration);
  }

  function filter(type, hz, q = .7) {
    const node = clock.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    return node;
  }

  function tone(at, { hz, end, duration, peak, type = 'sine', cutoff, attack }, output) {
    const osc = clock.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    if (end) osc.frequency.exponentialRampToValueAtTime(end, at + duration * .7);
    voice(osc, cutoff && filter('lowpass', cutoff), at, duration, peak, attack, output);
  }

  function percussion(at, step, layers) {
    if (layers.has('kick') && step % 4 === 0) tone(at, { hz: 124, end: 43, duration: .23, peak: .42 }, accompaniment);
    const snare = layers.has('snare') && step % 4 === 2;
    if (snare || layers.has('hihat')) {
      const source = clock.createBufferSource();
      source.buffer = noise;
      voice(source, snare ? filter('bandpass', 1800, .8) : filter('highpass', 6200),
        at, snare ? .14 : .063, snare ? .21 : step % 2 ? .066 : .10, undefined, accompaniment);
    }
  }

  function beat(at, step, length) {
    const time = step * GRID;
    const layers = layersAt(GRID_START + time, length);
    const { pitches } = chordAt(time);
    percussion(at, step, layers);
    if (layers.has('bass') && step % 2 === 0) {
      const index = step % 8 === 6 ? 2 : 0;
      tone(at, { hz: midiToHz(pitches[index] - 24), duration: .31, peak: .16, type: 'sawtooth', cutoff: 410 }, accompaniment);
    }
    if (layers.has('chords') && step % 8 === 0) {
      for (const pitch of pitches) {
        tone(at, { hz: midiToHz(pitch), duration: 1.65, peak: .046, type: 'triangle', attack: .17 }, accompaniment);
      }
    }
  }

  function silence() {
    clearInterval(timer);
    timer = undefined;
    for (const source of voices.keys()) {
      source.stop();
      disconnect(source);
    }
    accompaniment.gain.cancelScheduledValues(clock.currentTime);
    accompaniment.gain.setValueAtTime(1, clock.currentTime);
  }

  function dispose() {
    if (closeTask) return closeTask;
    silence();
    unsubscribe?.();
    accompaniment.disconnect();
    master.disconnect();
    live.clear();
    closeTask = clock.close().catch(() => {});
    return closeTask;
  }
  ctx.signal.addEventListener('abort', dispose, { once: true });

  return {
    get time() { return clock.currentTime; },
    eventTime(event) {
      // 以同一时刻的性能时钟和音频时钟作锚，把 DOM 事件队列耗时从当前音频时间扣除。
      // 使用图处理时钟，画面与判定共用同一时间轴，设备听感误差由校准抵消。
      const age = (performance.now() - event.timeStamp) / 1000;
      return clock.currentTime - (age >= 0 && age < 5 ? age : 0);
    },
    resume: () => clock.resume(),
    pause: () => clock.suspend(),
    metronome() {
      silence();
      const first = clock.currentTime + .35;
      const beats = Array.from({ length: 8 }, (_, i) => first + i * BEAT);
      beats.forEach((at, i) => tone(at, { hz: i % 4 ? 831 : 1109, duration: .09, peak: .22 }));
      return beats;
    },
    start(startAt, length) {
      silence();
      musicAt = startAt + GRID_START;
      stopAt = Infinity;
      let step = -Math.round(GRID_START / GRID);
      function schedule() {
        if (clock.state !== 'running') return;
        const now = clock.currentTime;
        while (true) {
          const at = musicAt + step * GRID;
          if (at >= stopAt || at > now + LOOK_AHEAD) break;
          if (at >= now - .035) {
            if (step >= 0) beat(Math.max(at, now), step, length);
            else if (step % 2 === 0) tone(Math.max(at, now), { hz: 659, duration: .11, peak: .17 });
          }
          step++;
        }
      }
      timer = setInterval(schedule, 25);
      schedule();
    },
    fadeOutBar() {
      // 和弦与鼓组用实际播放时钟对齐小节，校准只影响画面和判定。
      const now = clock.currentTime;
      stopAt = musicAt + Math.ceil((now - musicAt) / BAR) * BAR;
      accompaniment.gain.setValueAtTime(1, now);
      accompaniment.gain.linearRampToValueAtTime(0, stopAt);
      return stopAt;
    },
    hit(lane, time, whale, head) {
      const at = clock.currentTime;
      const step = Math.round((time - GRID_START) / GRID);
      const hz = midiToHz(lanePitch(lane, step * GRID));
      if (lane === CENTER_LANE) {
        if (head) tone(at, { hz: 118, end: 31, duration: .27, peak: .62, attack: .003 });
        tone(at, { hz, duration: .23, peak: head ? .24 : .15, type: 'triangle' });
      } else {
        tone(at, { hz, duration: .19, peak: .22, type: 'triangle' });
      }
      if (whale) tone(at, { hz: 92, end: 29, duration: .48, peak: .28 });
    },
    silence, dispose,
    stats: () => ({ liveNodes: live.size, state: clock.state }),
  };
}
