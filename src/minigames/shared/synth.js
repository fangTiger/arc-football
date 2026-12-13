const MAX_SOURCES = 24;

// 每组音符依次为波形、起始与结束频率、时长、音量、可选延迟（秒）。
const CUES = {
  shoot: { interval: .04, notes: [['square', 390, 185, .034, .12]] },
  hit: { interval: .055, overlap: 2, notes: [['triangle', 245, 64, .075, .28]] },
  pop: { interval: .065, overlap: 2, notes: [['sine', 120, 570, .095, .3]] },
  coin: { interval: .085, notes: [['sine', 1047, 1047, .13, .20], ['sine', 1568, 1568, .17, .16, .055]] },
  power: { interval: .15, notes: [['triangle', 392, 392, .12, .17], ['triangle', 494, 494, .12, .17, .065], ['triangle', 784, 784, .24, .22, .13]] },
  hurt: { interval: .12, notes: [['sawtooth', 190, 76, .19, .21]] },
  boom: { interval: .13, notes: [['noise', 0, 0, .34, .23], ['sine', 108, 31, .3, .36]] },
  whale: { interval: .5, notes: [['triangle', 72, 38, 1.15, .32]] },
  clash: { interval: .075, overlap: 2, notes: [['noise', 0, 0, .08, .17], ['square', 1860, 934, .11, .09]] },
  dash: { interval: .1, notes: [['noise', 0, 0, .16, .18]] },
  gameover: { interval: .3, notes: [['triangle', 392, 392, .19, .19], ['triangle', 330, 330, .2, .19, .13], ['triangle', 196, 162, .43, .23, .27]] },
  newbest: { interval: .3, notes: [['triangle', 523, 523, .14, .15], ['triangle', 659, 659, .14, .15, .08], ['triangle', 784, 784, .17, .16, .16], ['sine', 1047, 1047, .36, .25, .24]] },
};

export function createSynth(ctx, signal = ctx.signal, extraCues) {
  const cues = extraCues ? { ...CUES, ...extraCues } : CUES;
  let audio, compressor, output, noise, unsubscribe;
  let muted = ctx.muted(), disposed = signal?.aborted ?? false;
  const active = new Set();
  const cueCounts = new Map();
  const lastPlay = new Map();

  function stopVoices() {
    for (const voice of active) {
      voice.source.stop();
      voice.release();
    }
    lastPlay.clear();
  }

  function setMuted(value) {
    if (disposed) return;
    const next = typeof value === 'boolean' ? value : ctx.muted();
    if (muted === next) return;
    muted = next;
    if (!audio || audio.state === 'closed') return;
    output.gain.setValueAtTime(muted ? 0 : .32, audio.currentTime);
    if (muted) stopVoices();
    const change = muted ? audio.suspend() : audio.resume();
    void change.catch(() => {});
  }

  // 从用户手势调用，静音期间保持惰性初始化。
  function wake() {
    if (disposed || muted) return;
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return;
    try {
      if (!audio) {
        audio = new Context();
        compressor = audio.createDynamicsCompressor();
        output = audio.createGain();
        output.gain.value = .32;
        compressor.connect(output);
        output.connect(audio.destination);
      }
      if (audio.state !== 'running' && audio.state !== 'closed') void audio.resume().catch(() => {});
    } catch {
      // 音频设备不可用时，保留游戏的视觉反馈。
      disposeAudio();
    }
  }

  function noiseSource(type, pitch) {
    if (!noise) {
      // 最长噪声 0.34 秒，四倍速也能使用同一份采样。
      noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 1.4), audio.sampleRate);
      const data = noise.getChannelData(0);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        low += (white - low) * .18;
        data[i] = .6 * white + .4 * low;
      }
    }
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.playbackRate.setValueAtTime(pitch, audio.currentTime);
    if (type === 'dash') {
      source.playbackRate.exponentialRampToValueAtTime(pitch * .45, audio.currentTime + .16);
    }
    return source;
  }

  function schedule(name, note, at, pitch, volume) {
    const [type, from, to, duration, level, delay = 0] = note;
    const start = at + delay, end = start + duration;
    const source = type === 'noise' ? noiseSource(name, pitch) : audio.createOscillator();
    if (type !== 'noise') {
      source.type = type;
      source.frequency.setValueAtTime(from * pitch, start);
      source.frequency.exponentialRampToValueAtTime(to * pitch, end);
    }
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001, level * volume), start + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, end);
    source.connect(gain);
    gain.connect(compressor);

    const voice = { source, release };
    function release() {
      if (!active.delete(voice)) return;
      source.onended = null;
      source.disconnect();
      gain.disconnect();
      const remaining = cueCounts.get(name) - 1;
      if (remaining) cueCounts.set(name, remaining);
      else cueCounts.delete(name);
    }

    active.add(voice);
    cueCounts.set(name, (cueCounts.get(name) ?? 0) + 1);
    source.onended = release;
    source.start(start);
    source.stop(end);
  }

  function play(name, { pitch = 1, volume = 1 } = {}) {
    if (disposed || muted || audio?.state !== 'running' || !Object.hasOwn(cues, name)) return;
    const cue = cues[name], at = audio.currentTime;
    if (at < (lastPlay.get(name) ?? -Infinity) + cue.interval) return;
    const count = cue.notes.length;
    if ((cueCounts.get(name) ?? 0) + count > (cue.overlap ?? 1) * count) return;
    if (active.size + count > MAX_SOURCES) return;
    const gain = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
    if (gain === 0) return;
    const tune = Number.isFinite(pitch) ? Math.min(4, Math.max(.25, pitch)) : 1;

    // 为多音符提示预留整组容量，以免只播放半段。
    lastPlay.set(name, at);
    for (const note of cue.notes) schedule(name, note, at, tune, gain);
  }

  function disposeAudio() {
    stopVoices();
    compressor?.disconnect();
    output?.disconnect();
    if (audio && audio.state !== 'closed') void audio.close().catch(() => {});
    audio = compressor = output = noise = undefined;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    unsubscribe?.();
    signal?.removeEventListener('abort', dispose);
    disposeAudio();
  }

  if (!disposed) {
    unsubscribe = ctx.onMute(setMuted);
    signal?.addEventListener('abort', dispose, { once: true });
  }

  return { wake, play, setMuted, dispose };
}
