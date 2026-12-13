import { bus } from '../../bus.js';

const SFX_LEVEL = .72;
const THRUST_GAIN = .41;
const SURGE_GAIN = .20;
const climbMode = 'ascent';
const clamp = (value, max = 1) => Math.min(max, Math.max(0, Number.isFinite(value) ? value : Number(value === true)));

// 三种噪声沿用 Mars Roadster 的四秒缓冲区、滤波系数和短交叠循环。
function noiseBuffers(context) {
  const { sampleRate } = context, length = sampleRate * 4;
  const buffers = Object.fromEntries(['white', 'pink', 'brown'].map(name => [name, context.createBuffer(1, length, sampleRate)]));
  const [white, pink, brown] = Object.values(buffers).map(buffer => buffer.getChannelData(0));
  let low = 0, pinkA = 0, pinkB = 0;
  for (let i = 0; i < length; i++) {
    const sample = Math.random() * 2 - 1;
    low = (low + .025 * sample) / 1.025;
    pinkA = .997 * pinkA + .03 * sample;
    pinkB = .96 * pinkB + .12 * sample;
    white[i] = sample;
    brown[i] = low * 5;
    pink[i] = (pinkA + pinkB + sample * .12) * .65;
  }
  const seam = Math.min(512, Math.floor(length / 8));
  for (const data of [white, pink, brown]) for (let i = 0; i < seam; i++) {
    const k = i / seam, end = length - seam + i;
    data[end] = data[end] * (1 - k) + data[i] * k;
  }
  return buffers;
}

function createSynth({ context, destination }) {
  const nodes = [], sources = [], shots = new Set(), automation = new WeakMap();
  const { sampleRate } = context, buffers = noiseBuffers(context);

  function smooth(param, target, tau) {
    const previous = automation.get(param);
    if (previous?.target === target && previous.tau === tau) return;
    const now = context.currentTime;
    const from = previous
      ? previous.target + (previous.from - previous.target) * Math.exp(-(now - previous.at) / previous.tau)
      : param.value;
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
    else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(from, now);
    }
    param.setTargetAtTime(target, now, tau);
    automation.set(param, { from, at: now, target, tau });
  }

  function gain(value, output, owned = nodes) {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(output);
    owned.push(node);
    return node;
  }

  function filter(type, frequency, output, q = .7, owned = nodes) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = Math.min(frequency, sampleRate * .45);
    node.Q.value = q;
    node.connect(output);
    owned.push(node);
    return node;
  }

  function oscillator(type, frequency, output) {
    const node = context.createOscillator();
    node.type = type;
    node.frequency.value = frequency;
    node.connect(output);
    node.start();
    sources.push(node);
    nodes.push(node);
    return node;
  }

  function loop(kind, output, offset = 0) {
    const node = context.createBufferSource();
    node.buffer = buffers[kind];
    node.loop = true;
    node.connect(output);
    node.start(0, offset);
    sources.push(node);
    nodes.push(node);
  }

  const mixer = gain(0, destination);

  function layer(kind, type, frequency, output = mixer, q) {
    const level = gain(0, output), tone = filter(type, frequency, level, q);
    loop(kind, tone, Math.random() * 3);
    return { level: level.gain, frequency: tone.frequency };
  }

  const motorGain = gain(0, mixer), motorFilter = filter('bandpass', 400, motorGain, .6);
  const motor = oscillator('sawtooth', 80, gain(.26, motorFilter));
  const motorSine = oscillator('sine', 80, gain(.7, motorFilter));
  motor.detune.value = -7;
  motorSine.detune.value = 7;
  const whine = oscillator('sine', 240, gain(.065, motorFilter));
  const evGain = gain(0, mixer);
  const evWhine = oscillator('sine', 300, evGain);
  const evWhine2 = oscillator('triangle', 450, gain(.32, evGain));
  const surge = layer('pink', 'bandpass', 700, mixer, .8);
  const tires = layer('white', 'bandpass', 1800, mixer, 2.2);
  const road = layer('pink', 'bandpass', 900);
  const wind = layer('pink', 'lowpass', 450);

  const hornGain = gain(0, mixer);
  const hornTone = filter('lowpass', 3200, filter('bandpass', 1050, hornGain, .6));
  for (const frequency of [370, 466]) oscillator('square', frequency, gain(.5, hornTone));

  const flutter = gain(.88, mixer);
  loop('brown', filter('lowpass', 16, gain(.4, flutter.gain)));
  // 原推力 .045 秒响应保留，独立的点火和熄火门按要求放在推进器通道。
  const envelope = gain(0, flutter), thrust = gain(0, envelope);
  layer('white', 'highpass', 1500, thrust).level.value = .28;
  layer('brown', 'lowpass', 300, thrust).level.value = .9;

  function shot({ kind = 'sine', frequency = 160, end = frequency, duration, level, type = 'lowpass',
    cutoff, cutoffEnd = cutoff, delay = 0, attack = .008, hold = .2 }) {
    const start = context.currentTime + delay;
    const source = buffers[kind] ? context.createBufferSource() : context.createOscillator();
    if (buffers[kind]) source.buffer = buffers[kind];
    else {
      source.type = kind;
      source.frequency.value = frequency;
      source.frequency.setTargetAtTime(end, start, duration / 5);
    }
    const owned = [source];
    const output = gain(0, mixer, owned);
    const tone = filter(type, cutoff, output, .7, owned);
    tone.frequency.setTargetAtTime(cutoffEnd, start, duration / 4);
    source.connect(tone);
    output.gain.setTargetAtTime(level, start, attack);
    output.gain.setTargetAtTime(0, start + duration * hold, duration / 12);
    const clear = () => {
      shots.delete(cancel);
      source.onended = null;
      for (const node of owned) node.disconnect();
    };
    const cancel = () => { clear(); source.stop(context.currentTime); };
    shots.add(cancel);
    source.onended = clear;
    source.start(start);
    source.stop(start + duration + .12);
  }

  function update(signals) {
    const speed = clamp(signals.speedKmh, 600), throttle = clamp(signals.throttle), brake = clamp(signals.brake);
    const sp = clamp(speed / 400), boost = clamp(signals.boost), accel = clamp(signals.accel);
    const climb = signals.mode === climbMode;
    const power = Math.max(clamp(signals.lift), boost * .8, signals.jet ? Math.max(throttle, .35) : 0);
    const pitch = 80 + sp * 820, motorHz = 300 + 2300 * sp ** .8;
    const surgeLevel = accel * throttle * SURGE_GAIN;
    smooth(motor.frequency, pitch, .08);
    smooth(motorSine.frequency, pitch, .08);
    smooth(whine.frequency, pitch * 3, .1);
    smooth(motorFilter.frequency, pitch * 1.7, .12);
    smooth(motorGain.gain, (.015 + .17 * throttle) * (1 - .4 * brake), .07);
    smooth(evWhine.frequency, motorHz, .05);
    smooth(evWhine2.frequency, motorHz * 1.5, .05);
    smooth(evGain.gain, throttle * (.05 + .13 * clamp(speed / 30)) + brake * .05 * clamp(speed / 120) + .012 * clamp(speed / 40), .06);
    smooth(surge.level, surgeLevel, .05);
    smooth(surge.frequency, 500 + sp * 1500, .1);
    smooth(tires.level, clamp(signals.tireSlip) * clamp(speed / 60) * .24, .04);
    smooth(tires.frequency, 1300 + clamp(speed / 300) * 1700, .08);
    smooth(road.level, clamp(speed / 250) * .14, .15);
    smooth(wind.level, clamp(speed / 350) * .2 + (climb ? .23 : 0), .25);
    smooth(wind.frequency, 450 + sp * 6500 + (climb ? 2500 : 0), .2);
    if (power > .001) smooth(thrust.gain, power * THRUST_GAIN, .045);
    smooth(envelope.gain, Number(power > .001), power > .001 ? .08 / 3 : .6 / 3);
    return { motorHz, surge: surgeLevel, thrust: power };
  }

  return {
    update,
    open() { smooth(mixer.gain, SFX_LEVEL, .04); },
    close() {
      smooth(mixer.gain, 0, .008);
      smooth(envelope.gain, 0, .008);
      smooth(hornGain.gain, 0, .008);
      for (const cancel of shots) cancel();
    },
    horn(on) { smooth(hornGain.gain, on ? .34 : 0, on ? .008 : .035); },
    launch() {
      shot({ kind: 'white', duration: .8, level: .7, type: 'bandpass', cutoff: 180, cutoffEnd: 5500 });
      shot({ frequency: 75, end: 38, duration: .35, level: .48, cutoff: 4000 });
    },
    landing(impact) {
      shot({ frequency: 110, end: 32, duration: .55, level: impact * .8, cutoff: 350 });
      shot({ kind: 'brown', duration: .3, level: impact * .85, cutoff: 550 });
    },
    roll() {
      shot({ kind: 'pink', duration: 1.1, level: .55, type: 'bandpass', cutoff: 300, cutoffEnd: 2600 });
    },
    chaseHit() {
      shot({ kind: 'triangle', frequency: 710, end: 1480, duration: .32, level: .28, cutoff: 2900, attack: .02 });
      shot({ frequency: 52, end: 104, duration: .39, level: .65, cutoff: 420, delay: .12, attack: .05 });
      shot({ kind: 'brown', duration: .36, level: .43, cutoff: 680, delay: .15 });
    },
    warp() {
      shot({ kind: 'triangle', frequency: 110, end: 810, duration: .27, level: .19,
        cutoff: 1300, attack: .075, hold: .82 });
      shot({ kind: 'pink', duration: .55, level: .48, type: 'bandpass', cutoff: 700,
        cutoffEnd: 4100, delay: .25, attack: .08, hold: .74 });
      shot({ frequency: 120, end: 42, duration: .19, level: .38, cutoff: 380, delay: .8 });
    },
    dispose() {
      for (const cancel of shots) cancel();
      for (const source of sources) source.stop();
      for (const node of nodes) node.disconnect();
    },
    get sourceCount() { return sources.length + shots.size; },
  };
}

export function createRoamAudio({ getOutput }) {
  let synth, engaged = false, active = false, disposed = false, flying = false, horn = false;
  let motorHz = 300, surge = 0, thrust = 0, launches = 0, landings = 0, rolls = 0, warps = 0;

  function quiet() {
    if (active) synth.close();
    active = horn = false;
    motorHz = 300;
    surge = thrust = 0;
  }

  function connection(unlock = false) {
    if (!engaged || disposed) return null;
    const output = getOutput(unlock);
    if (!output) { quiet(); return null; }
    synth ??= createSynth(output);
    if (!active) synth.open();
    active = true;
    return synth;
  }

  const offMute = bus.on('mute', muted => { if (muted) quiet(); });
  return {
    engage() {
      if (engaged || disposed) return;
      engaged = true;
      connection(true);
    },
    update(dt, signals = {}) {
      const nextFlight = signals.mode === climbMode;
      const launch = !flying && nextFlight && signals.jet;
      flying = nextFlight;
      const mixer = connection();
      if (!mixer) return;
      ({ motorHz, surge, thrust } = mixer.update(signals));
      if (launch) { mixer.launch(); launches++; }
      // 音频包络以内部时钟推进，不受动画帧间隔影响。
      void dt;
    },
    stop: quiet,
    horn(on) {
      if (!on && !active) return;
      const mixer = connection();
      if (mixer) { mixer.horn(on); horn = Boolean(on); }
    },
    landing(impact) {
      const level = clamp(impact);
      if (!level) return;
      const mixer = connection();
      if (mixer) { mixer.landing(level); landings++; }
    },
    roll() {
      const mixer = connection();
      if (mixer) { mixer.roll(); rolls++; }
    },
    chaseHit() { connection()?.chaseHit(); },
    warp() {
      const mixer = connection();
      if (mixer) {
        mixer.update({});
        mixer.warp();
        warps++;
      }
    },
    snapshot() { return { active, sources: synth?.sourceCount ?? 0, motorHz, surge, thrust, horn, launches, landings, rolls, warps }; },
    dispose() {
      if (disposed) return;
      disposed = true;
      quiet();
      offMute();
      synth?.dispose();
      synth = null;
    },
  };
}
