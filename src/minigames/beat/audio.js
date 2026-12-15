import { CENTER_LANE } from './chart.js';
import { BAR, BEAT, GRID, LEAD_IN } from './song.js';
import { chordAt, layersAt, midiToHz } from './music.js';

const LOOK_AHEAD = .12;

export function createBeatAudio(ctx) {
  const clock = new AudioContext({ latencyHint: 'interactive' });
  const master = clock.createGain();
  const accompaniment = clock.createGain();
  const pad = clock.createGain();
  const live = new Set([master, accompaniment, pad]);
  const voices = new Map();
  const held = new Map();
  pad.connect(accompaniment);
  accompaniment.connect(master);
  master.connect(clock.destination);
  const applyMute = muted => { master.gain.value = muted ? 0 : .72; };
  applyMute(ctx.muted());
  const unsubscribe = ctx.onMute(() => applyMute(ctx.muted()));

  const noise = clock.createBuffer(1, 2 * clock.sampleRate, clock.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let timer, closeTask, musicAt, stopAt, step;
  let sections = [], scheduledSteps = 0, lastScheduledTime = null, silences = 0;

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
    source.start(at);
    if (Number.isFinite(duration)) {
      gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
      source.stop(at + duration);
    }
    return { source, gain: gain.gain };

  }

  function filter(type, hz, q = .7) {
    const node = clock.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    return node;
  }

  function tone(at, { hz, end, duration, peak, type = 'sine', cutoff, cutoffEnd, attack }, output) {
    const osc = clock.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    if (end) osc.frequency.exponentialRampToValueAtTime(end, at + duration * .7);
    const shape = cutoff && filter('lowpass', cutoff);
    if (cutoffEnd) {
      shape.frequency.setValueAtTime(cutoff, at);
      shape.frequency.exponentialRampToValueAtTime(cutoffEnd, at + duration);
    }
    return voice(osc, shape, at, duration, peak, attack, output);
  }

  function noiseHit(at, type, hz, duration, peak, attack, end) {
    const source = clock.createBufferSource();
    source.buffer = noise;
    const shape = filter(type, hz);
    if (end) {
      shape.frequency.setValueAtTime(hz, at);
      shape.frequency.exponentialRampToValueAtTime(end, at + duration);
    }
    voice(source, shape, at, duration, peak, attack, accompaniment);
  }

  // 三十二分调度网格也服务铺垫滚奏，其余声部仍按各自的拍值落点。
  function beat(at, step, sections) {
    const { pitches } = chordAt(step * GRID / 2);
    const layers = layersAt(LEAD_IN + step * GRID / 2, sections);
    const quarter = step % 8 === 0;
    if (quarter && layers.kick > 0) {
      tone(at, { hz: 124, end: 43, duration: .23, peak: .36 * layers.kick }, accompaniment);
    }
    if ((layers.snare && step % 16 === 8) || (layers.roll && step % layers.roll === 0)) {
      noiseHit(at, 'bandpass', 1800, layers.roll ? .055 : .14, layers.roll ? .11 : .18);
    }
    if (step % 4 === 0 && layers.hihat > 0) {
      const soft = layers.section === 'intro';
      noiseHit(at, soft ? 'lowpass' : 'highpass', soft ? layers.cutoff : 6200,
        .063, (quarter ? .083 : .047) * layers.hihat);
    }
    if (step % 4 === 0 && layers.bass > 0) {
      const pitch = pitches[step % 32 === 28 ? 2 : 0] - 24;
      tone(at, { hz: midiToHz(pitch), duration: .19, peak: .145 * layers.bass, type: 'sawtooth', cutoff: 460 }, accompaniment);
    }
    if (step % 32 === 0) {
      if (layers.noise) noiseHit(at, 'bandpass', layers.cutoff, BAR, layers.noise, BAR * .82, layers.cutoff * 1.65);
      for (const pitch of pitches) {
        tone(at, {
          hz: midiToHz(pitch), duration: BAR, peak: .054 * layers.chords,
          type: 'sawtooth', cutoff: layers.cutoff,
          cutoffEnd: layers.roll ? layers.cutoff * 7 ** .25 : undefined, attack: .13,
        }, pad);
      }
    }
    if (quarter) {
      pad.gain.setValueAtTime(layers.duck ? .28 : 1, at);
      if (layers.duck) pad.gain.linearRampToValueAtTime(1, at + BEAT * .73);
    }
    if (layers.arp && step % 2 === 0) {
      const pitch = pitches[(step / 2) % 4] + 12;
      tone(at, { hz: midiToHz(pitch), duration: .095, peak: .035, type: 'triangle' }, accompaniment);
    }
  }

  function silence() {
    silences++;
    clearInterval(timer);
    timer = undefined;
    for (const source of voices.keys()) {
      source.stop();
      disconnect(source);
    }
    held.clear();
    for (const bus of [accompaniment, pad]) {
      bus.gain.cancelScheduledValues(clock.currentTime);
      bus.gain.setValueAtTime(1, clock.currentTime);
    }
  }

  function dispose() {
    if (closeTask) return closeTask;
    silence();
    unsubscribe?.();
    pad.disconnect();
    accompaniment.disconnect();
    master.disconnect();
    live.clear();
    closeTask = clock.close().catch(() => {});
    return closeTask;
  }
  ctx.signal.addEventListener('abort', dispose, { once: true });

  function schedule() {
    if (clock.state !== 'running') return;
    const now = clock.currentTime;
    const unit = GRID / 2;
    // 浏览器挂起回来后直接定位到可调度的网格，跳过已经过去的拍点。
    step = Math.max(step, Math.ceil((now - .035 - musicAt) / unit));
    while (true) {
      const at = musicAt + step * unit;
      if (at >= stopAt - 1e-9 || at > now + LOOK_AHEAD) break;
      if (step >= 0) {
        if (ctx.holidaySkin?.enabled()) {
          const pitch = ctx.holidaySkin.jinglePitch(step);
          if (pitch) tone(Math.max(at, now), { hz: midiToHz(pitch), duration: .24, peak: .115, type: 'triangle' }, accompaniment);
        } else beat(Math.max(at, now), step, sections);
        scheduledSteps++;
        lastScheduledTime = LEAD_IN + step * unit;
      } else if (step % 8 === 0) {
        tone(Math.max(at, now), { hz: 659, duration: .11, peak: .17 });
      }
      step++;
    }
  }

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
    start(startAt, chart) {
      silence();
      musicAt = startAt + LEAD_IN;
      stopAt = startAt + chart.end;
      sections = chart.sections;
      step = -8 * Math.floor(LEAD_IN / BEAT);
      scheduledSteps = 0;
      lastScheduledTime = null;
      timer = setInterval(schedule, 25);
      schedule();
    },
    extend(chart) {
      const now = clock.currentTime - musicAt + LEAD_IN;
      sections = [...sections.filter(section => section.end > now - BAR), ...chart.sections];
      stopAt = musicAt - LEAD_IN + chart.end;
    },
    // 仅由离线 E2E 钩子调用。平移调度原点，保留已有节点与调度器。
    advanceForTest(seconds) {
      musicAt -= seconds;
      stopAt -= seconds;
      schedule();
    },
    hit(note, noteAt) {
      const { id, lane, t, pitch, hold, whale } = note;
      const at = Math.max(clock.currentTime, noteAt);
      const center = lane === CENTER_LANE;
      const hz = midiToHz(center ? chordAt(t - LEAD_IN).pitches[0] - 24 : pitch);
      const duration = hold ? Infinity : center ? .23 : .18;
      if (center) tone(at, { hz: 118, end: 31, duration: .27, peak: .3, attack: .003 });
      const pluck = { hz, duration, cutoff: 1800, attack: .004 };
      const sounds = center
        ? [tone(at, { hz, duration, peak: .13, type: 'triangle', attack: .004 })]
        : [
          tone(at, { ...pluck, peak: .12, type: 'triangle' }),
          tone(at, { ...pluck, peak: .01, type: 'square' }),
        ];
      if (hold) held.set(id, { at, sounds });
      if (whale) tone(at, { hz: 92, end: 29, duration: .48, peak: .28 });
    },
    release(id) {
      const hold = held.get(id);
      if (!hold) return;
      held.delete(id);
      const at = clock.currentTime;
      for (const { source, gain } of hold.sounds) {
        // 拍点前已松手时取消延音，避免松手后才开始发声。
        if (at < hold.at) {
          source.stop(at);
          disconnect(source);
          continue;
        }
        if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(at);
        else gain.cancelScheduledValues(at);
        gain.setTargetAtTime(.0001, at, .006);
        source.stop(at + .03);
      }
    },
    silence, dispose,
    stats: () => ({ liveNodes: live.size, state: clock.state, scheduledSteps, lastScheduledTime, silences }),
  };
}
