import { BPM, GRID, LEAD_IN } from './chart.js';
import { chordAt, lanePitch, layersAt, midiToHz } from './music.js';

const BEAT = 60 / BPM;
const LOOK_AHEAD = .12;

export function createBeatAudio(ctx) {
  const clock = new AudioContext({ latencyHint: 'interactive' });
  const master = clock.createGain();
  const live = new Set([master]);
  const voices = new Map();
  master.connect(clock.destination);
  const applyMute = muted => { master.gain.value = muted ? 0 : .72; };
  applyMute(ctx.muted());
  const unsubscribe = ctx.onMute(() => applyMute(ctx.muted()));

  const noise = clock.createBuffer(1, clock.sampleRate, clock.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let timer, closeTask;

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

  function voice(source, filter, at, duration, peak, attack = .006) {
    const gain = clock.createGain();
    const nodes = filter ? [source, filter, gain] : [source, gain];
    for (const [i, node] of nodes.entries()) {
      live.add(node);
      node.connect(nodes[i + 1] ?? master);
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

  function tone(at, { hz, end, duration, peak, type = 'sine', cutoff, attack }) {
    const osc = clock.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    if (end) osc.frequency.exponentialRampToValueAtTime(end, at + duration * .7);
    voice(osc, cutoff && filter('lowpass', cutoff), at, duration, peak, attack);
  }

  function percussion(at, step, layers) {
    if (layers.has('kick') && step % 4 === 0) tone(at, { hz: 124, end: 43, duration: .23, peak: .42 });
    const snare = layers.has('snare') && step % 4 === 2;
    if (snare || layers.has('hihat')) {
      const source = clock.createBufferSource();
      source.buffer = noise;
      voice(source, snare ? filter('bandpass', 1800, .8) : filter('highpass', 6200),
        at, snare ? .14 : .063, snare ? .21 : step % 2 ? .066 : .10);
    }
  }

  function beat(at, step, length) {
    const time = step * GRID;
    const layers = layersAt(time, length);
    const { pitches } = chordAt(time);
    percussion(at, step, layers);
    if (layers.has('bass') && step % 2 === 0) {
      const index = step % 8 === 6 ? 2 : 0;
      tone(at, { hz: midiToHz(pitches[index] - 24), duration: .31, peak: .16, type: 'sawtooth', cutoff: 410 });
    }
    if (layers.has('chords') && step % 8 === 0) {
      for (const pitch of pitches) {
        tone(at, { hz: midiToHz(pitch), duration: 1.65, peak: .046, type: 'triangle', attack: .17 });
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
  }

  function dispose() {
    if (closeTask) return closeTask;
    silence();
    unsubscribe?.();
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
      let step = -LEAD_IN / GRID;
      function schedule() {
        if (clock.state !== 'running') return;
        const now = clock.currentTime;
        while (step * GRID < length) {
          const at = startAt + LEAD_IN + step * GRID;
          if (at > now + LOOK_AHEAD) break;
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
    hit(lane, time, whale) {
      const at = clock.currentTime;
      const hz = midiToHz(lanePitch(lane, time - LEAD_IN));
      tone(at, { hz, duration: .19, peak: .22, type: 'triangle' });
      if (whale) tone(at, { hz: 92, end: 29, duration: .48, peak: .28 });
    },
    silence, dispose,
    stats: () => ({ liveNodes: live.size, state: clock.state }),
  };
}
