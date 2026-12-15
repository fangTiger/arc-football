const MAX_VOICES = 24;
const MAX_SAMPLES = 64;
const SAMPLE_RATE = 22050;
const TAU = 2 * Math.PI;
const frequencyOf = pitch => 440 * 2 ** ((pitch - 69) / 12);

const METALS = {
  musicBox: { length: .72, partials: [[1, .76, 6], [2.02, .16, 10], [5.12, .05, 24]] },
  celesta: { length: 1, partials: [[1, .77, 4.4], [2.76, .14, 9], [4.08, .06, 15]] },
  glockenspiel: { length: .95, partials: [[1, .68, 4], [2.8, .22, 7], [5.41, .08, 12]] },
  // 大钟按 hum、prime、tierce、quint、nominal 的典型比例配平。
  churchBell: { length: 2.2, partials: [[.5, .24, 1.7], [1, .53, 2.1], [1.2, .1, 2.9], [1.5, .08, 3.4], [2, .12, 5.1]] },
};

function metalSample(data, frequency, instrument) {
  for (const [ratio, level, decay] of METALS[instrument].partials) {
    if (frequency * ratio >= SAMPLE_RATE / 2) continue;
    const step = TAU * frequency * ratio / SAMPLE_RATE;
    const damping = Math.exp(-decay / SAMPLE_RATE);
    let amplitude = level;
    for (let i = 0; i < data.length; i++, amplitude *= damping) data[i] += amplitude * Math.sin(i * step);
  }
  if (instrument === 'musicBox') {
    // 金属簧片碰到滚筒的短促噪声。
    let previous = 0;
    for (let i = 0; i < SAMPLE_RATE * .026; i++) {
      const white = Math.random() - .5;
      data[i] += (white - previous) * .085 * Math.exp(-i / 96);
      previous = white;
    }
  }
}

function handbellSample(data, frequency) {
  const step = TAU * frequency / SAMPLE_RATE;
  for (let i = 0; i < data.length; i++) {
    const time = i / SAMPLE_RATE, phase = i * step;
    const mod = .92 * Math.exp(-time * 8) * Math.sin(phase * 2.37);
    const beat = .84 + .16 * Math.cos(TAU * 4 * time);
    data[i] = .83 * Math.exp(-time * 4) * beat * Math.sin(phase + mod);
  }
}

function harpSample(data, frequency) {
  const period = Math.round(SAMPLE_RATE / frequency - .5);
  for (let i = 0; i < period; i++) data[i] = (Math.random() * 2 - 1) * .8;
  for (let i = period; i < data.length; i++) {
    const prior = i - period;
    data[i] = .497 * (data[prior] + data[Math.max(0, prior - 1)]);
  }
  return frequency * (period + .5) / SAMPLE_RATE;
}

function sleighSample(data) {
  // 对同一条噪声加宽带通与三次衰减，合成一串轻铃。
  let low = 0, high = 0;
  const spacing = Math.floor(.056 * SAMPLE_RATE);
  for (let i = 0; i < data.length; i++) {
    const noise = Math.random() * 2 - 1;
    low += .32 * (noise - low);
    high += .79 * (noise - high);
    const pulse = (i % spacing) / SAMPLE_RATE;
    data[i] = .7 * (high - low) * Math.exp(-pulse * 105);
  }
}

function skateSample(data) {
  let smooth = 0, coarse = 0;
  for (let i = 0; i < data.length; i++) {
    const noise = Math.random() * 2 - 1, phase = i / data.length;
    smooth += .12 * (noise - smooth);
    coarse += .48 * (noise - coarse);
    data[i] = (coarse - smooth) * Math.sin(Math.PI * phase) * (.8 + .2 * Math.sin(i * .037));
  }
}

function buildSample(context, instrument, pitch) {
  const length = METALS[instrument]?.length ?? { handbell: 1.25, harp: 1.4, sleigh: .168, skate: .23 }[instrument];
  const buffer = context.createBuffer(1, Math.round(length * SAMPLE_RATE), SAMPLE_RATE);
  const data = buffer.getChannelData(0);
  const frequency = frequencyOf(pitch);
  let rate = 1;
  if (instrument === 'handbell') handbellSample(data, frequency);
  else if (instrument === 'sleigh') sleighSample(data);
  else if (instrument === 'skate') skateSample(data);
  else if (instrument === 'harp') rate = harpSample(data, frequency);
  else metalSample(data, frequency, instrument);
  return { buffer, rate };
}

export function createCarolSynth({ context, destination }) {
  const voices = new Set();
  const samples = new Map();

  function makeSampleSource(instrument, pitch) {
    const key = instrument === 'sleigh' ? instrument : `${instrument}:${pitch}`;
    if (!samples.has(key)) {
      if (samples.size === MAX_SAMPLES) samples.delete(samples.keys().next().value);
      samples.set(key, buildSample(context, instrument, pitch));
    }
    const { buffer, rate } = samples.get(key);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    return source;
  }

  function makeVoice({ instrument, pitch, at, end, gain, brightness }) {
    if (instrument === 'brass' || instrument === 'choir') {
      const source = context.createOscillator();
      source.type = 'sawtooth';
      source.frequency.value = frequencyOf(pitch);
      if (instrument === 'brass') {
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.value = .85;
        filter.frequency.setValueAtTime(530, at);
        filter.frequency.exponentialRampToValueAtTime(2600, at + .035);
        filter.frequency.exponentialRampToValueAtTime(840, end);
        source.connect(filter);
        filter.connect(gain);
        return { source, filters: [filter] };
      }
      // 合成“呜”元音的两道共振峰，留出低音和铃声的位置。
      const filters = [375, 910].map((frequency, index) => {
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = frequency;
        filter.Q.value = index === 0 ? 2.5 : 4.5;
        source.connect(filter);
        filter.connect(gain);
        return filter;
      });
      return { source, filters };
    }
    const source = makeSampleSource(instrument, pitch);
    if (brightness === undefined) {
      source.connect(gain);
      return { source, filters: [] };
    }
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1550 + 4400 * brightness;
    source.connect(filter);
    filter.connect(gain);
    return { source, filters: [filter] };
  }

  function play({ instrument, pitch, at, duration, volume, brightness }) {
    if (voices.size >= MAX_VOICES) return false;
    at = Math.max(at, context.currentTime);
    const length = Math.max(.08, duration);
    const end = at + length;
    const attack = instrument === 'choir' ? Math.min(.18, length / 3) : instrument === 'brass' ? .027 : .005;
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.setValueAtTime(volume, at + Math.max(attack, length * .65));
    gain.gain.exponentialRampToValueAtTime(.0001, end);
    gain.connect(destination);
    const { source, filters } = makeVoice({ instrument, pitch, at, end, gain, brightness });
    const release = () => {
      voices.delete(cancel);
      source.onended = null;
      source.disconnect();
      filters.forEach(filter => filter.disconnect());
      gain.disconnect();
    };
    const cancel = () => {
      source.stop(context.currentTime);
      release();
    };
    voices.add(cancel);
    source.onended = release;
    source.start(at);
    source.stop(end);
    return true;
  }

  return {
    play,
    stop() { for (const cancel of voices) cancel(); },
    voiceCount: () => voices.size,
  };
}
