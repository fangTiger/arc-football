import { createCarolSynth } from './audio/synth.js';
import { SCORES } from './audio/scores.js';

const phrase = SCORES.tannenbaum.bars.slice(0, 4).flatMap(bar => bar.notes);

export function hearthAudio(audio) {
  let synth, output, crackle, phraseAt = 0, queueAt = 0;
  const nodes = new Set();
  function clear() {
    synth?.stop();
    synth = undefined;
    for (const { source, gain } of nodes) {
      try { source.stop(); } catch { /* 声音已停止。 */ }
      source.disconnect();
      gain.disconnect();
    }
    nodes.clear();
    phraseAt = queueAt = 0;
  }
  function sync(unlock) {
    const next = audio?.citySfxOutput?.(unlock, 'yule');
    if (!next || next.context.state !== 'running') return false;
    if (output?.context !== next.context) { clear(); output = next; crackle = undefined; }
    synth ??= createCarolSynth(output);
    return true;
  }
  function makeCrackle(context) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * .12), context.sampleRate);
    const samples = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < samples.length; i++) {
      previous = .28 * previous + (Math.random() * 2 - 1) * .72;
      samples[i] = previous * Math.exp(-i / (samples.length * .22)) * (i % 37 < 5 ? 1 : .15);
    }
    return buffer;
  }
  return {
    clear,
    unlock: () => sync(true),
    pop({ large }) {
      if (!sync()) return;
      const { context, destination } = output, now = context.currentTime;
      // 一批同时送达的转账排成短串，过密时合用同一段声学尾音。
      if (queueAt - now > .30 || nodes.size > 16) return;
      const start = Math.max(now + .01, queueAt);
      queueAt = start + .032;
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = crackle ??= makeCrackle(context);
      source.playbackRate.value = large ? .72 : 1.26;
      gain.gain.value = large ? .25 : .105;
      source.connect(gain);
      gain.connect(destination);
      const node = { source, gain };
      nodes.add(node);
      source.onended = () => { nodes.delete(node); source.disconnect(); gain.disconnect(); };
      source.start(start);
    },
    music() {
      if (!audio?.state?.().music || !sync()) return;
      const now = output.context.currentTime;
      if (now < phraseAt) return;
      phraseAt = now + 14;
      let at = now + .10;
      for (const [pitch, length] of phrase) {
        synth.play({ instrument: 'musicBox', pitch: pitch + 12, at, duration: length * .22, volume: .022 });
        at += length * .24;
      }
    },
  };
}
