export function createSorterAudio(ctx, signal) {
  let audio, output, unsubscribe;
  let muted = ctx.muted();
  const voices = new Set();

  function setMuted(value) {
    muted = typeof value === 'boolean' ? value : ctx.muted();
    if (output) output.gain.setValueAtTime(muted ? 0 : .34, audio.currentTime);
    if (audio) {
      const task = muted ? audio.suspend() : audio.resume();
      void task.catch(() => {});
    }
  }

  function wake() {
    if (signal.aborted || muted) return;
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return;
    try {
      if (!audio) {
        audio = new Context();
        output = audio.createGain();
        output.gain.value = .34;
        output.connect(audio.destination);
      }
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
    } catch {
      // 音频设备不可用时，视觉反馈仍可使用。
    }
  }

  function play(cue) {
    if (audio?.state !== 'running' || muted || signal.aborted) return;
    const spec = {
      stamp: ['triangle', 235, 68, .085, .42],
      land: ['sine', 145, 63, .16, .68],
      error: ['sawtooth', 124, 89, .19, .22],
    }[cue];
    const [type, start, end, duration, volume] = spec;
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    const at = audio.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(start, at);
    oscillator.frequency.exponentialRampToValueAtTime(end, at + duration);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(.001, at + duration);
    oscillator.connect(gain); gain.connect(output);
    const release = () => {
      oscillator.onended = null;
      oscillator.disconnect();
      gain.disconnect();
      voices.delete(oscillator);
    };
    voices.add(oscillator);
    oscillator.onended = release;
    oscillator.start(at); oscillator.stop(at + duration);
  }

  unsubscribe = ctx.onMute(setMuted);
  signal.addEventListener('abort', () => {
    if (typeof unsubscribe === 'function') unsubscribe();
    for (const voice of voices) { voice.stop(); voice.onended?.(); }
    output?.disconnect();
    if (audio) void audio.close().catch(() => {});
    audio = output = undefined;
  }, { once: true });
  return { wake, play };
}
