import { soundControls } from '../../../ui/sound.js';
import { createCarolSynth } from '../audio/synth.js';
import { SCORES } from '../audio/scores.js';

const notes = {
  glass: ['celesta', 88, .62, .045], metal: ['glockenspiel', 78, .5, .04],
  wood: ['harp', 53, .16, .06], straw: ['skate', 60, .13, .038],
  paper: ['skate', 60, .23, .063], pencil: ['skate', 60, .16, .035],
  bell: ['handbell', 83, .79, .046], thump: ['harp', 37, .18, .07],
};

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

// 重用场景主混音和节日乐器。环境声跟随小屋的帧循环，不在后台另开定时器。
export function createHouseAudio(audio = soundControls, radio) {
  const nodes = new Set();
  const duckUntil = new Map();
  let output, synth, crackle, nextPop = 0, nextTick = 0, nextWind = 0, phraseAt = 0;
  function endDuck(reason) {
    if (duckUntil.delete(reason)) radio.duck(reason, false);
  }
  function duckFor(reason, seconds) {
    if (!radio) return;
    const end = output.context.currentTime + seconds;
    duckUntil.set(reason, Math.max(duckUntil.get(reason) ?? 0, end));
    radio.duck(reason, true);
  }
  function stopTune() {
    synth?.stop();
    endDuck('music-box');
    phraseAt = 0;
  }
  function clear() {
    stopTune();
    for (const cancel of nodes) cancel();
    for (const reason of duckUntil.keys()) endDuck(reason);
  }
  function sync(unlock) {
    const next = audio?.citySfxOutput?.(unlock, 'xmas-house');
    if (!next || next.context.state !== 'running' || globalThis.document?.hidden) {
      clear();
      return false;
    }
    if (output?.context !== next.context || output.destination !== next.destination) {
      clear();
      output = next;
      synth = createCarolSynth(next);
      crackle = makeCrackle(next.context);
    }
    return true;
  }

  function pop(rate, volume) {
    if (nodes.size >= 8 || nodes.size + synth.voiceCount() >= 24) return;
    const { context, destination } = output;
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = crackle;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(destination);
    function release() {
      nodes.delete(cancel);
      source.onended = null;
      source.disconnect();
      gain.disconnect();
    }
    function cancel() { source.stop(); release(); }
    nodes.add(cancel);
    source.onended = release;
    source.start(context.currentTime);
  }

  function note([instrument, pitch, duration, volume], at) {
    // 先让短促噼啪声让位给正在弹奏的八音盒。
    if (nodes.size + synth.voiceCount() >= 24) nodes.values().next().value?.();
    synth.play({ instrument, pitch, duration, volume, at });
  }

  function play(name, value) {
    if (!sync(true)) return;
    const now = output.context.currentTime;
    if (name === 'midnight') {
      // 让八音盒中已排程的乐句为屋顶铃声和脚步腾出声部。
      stopTune();
      for (let i = 0; i < 7; i++) {
        note(['sleigh', 80, .16, .13], now + i * .145);
        if (!(i % 2)) note(['handbell', 86 + i, .54, .052], now + i * .145);
      }
      for (const delay of [1.22, 1.67]) note(['harp', 34, .24, .09], now + delay);
      duckFor('midnight', 1.91);
    } else if (name === 'unfold') {
      [72, 76, 79, 84].forEach((pitch, i) => note(['celesta', pitch, .58, .05], now + i * .095));
    } else if (name === 'cylinder') {
      if (audio.state().music) {
        note(['musicBox', value + 12, .68, .071], now);
        duckFor('music-box', .68);
      }
    } else if (name === 'seek') {
      note(['handbell', 62 + Math.round(value * 22), .23 + .48 * value, .018 + .042 * value], now);
    } else if (name === 'tear') {
      note(['skate', 60, .14, .13], now);
      pop(1.2, .12);
    } else if (name === 'snip') { pop(2.1, .12); pop(1.28, .11); }
    else if (name === 'sizzle' || name === 'burn') note(['skate', 68, .23, .14], now);
    else if (name === 'burst' || name === 'cracker') {
      pop(.49, .47);
      pop(1.1, .29);
      if (name === 'cracker') duckFor('cracker', crackle.duration / .49);
    } else if (name === 'firstTune' || name === 'lastTune') {
      if (!audio.state().music) return;
      const start = name === 'firstTune' ? 0 : 2;
      phraseAt = Math.max(now + .04, phraseAt);
      for (const bar of SCORES.tannenbaum.bars.slice(start, start + 2)) {
        for (const [pitch, length] of bar.notes) {
          note(['musicBox', pitch + 12, length * .103, .035], phraseAt);
          phraseAt += length * .119;
        }
      }
      duckFor('music-box', phraseAt - now);
    } else if (notes[name]) note(notes[name], now);
    else if (name === 'click') pop(1.85, .065);
    else if (name === 'plug') pop(.82, .17);
    else if (name === 'poke' || name === 'log') pop(.65, .21);
  }

  return {
    play, stopTune,
    readStory(active) { radio?.duck('story', active); },
    update(dt, now) {
      // 音频上下文挂起时，声音尾音和压低区间一起停住。
      for (const [reason, end] of duckUntil) {
        if (output.context.currentTime >= end) endDuck(reason);
      }
      if (now < Math.min(nextPop, nextTick, nextWind) || !sync(false)) return;
      if (now >= nextPop) {
        nextPop = now + 145 + Math.random() * 790;
        pop(.73 + Math.random() * .84, .043 + Math.random() * .08);
      }
      if (now >= nextTick) {
        nextTick = now + 1000;
        pop(2.9, .023);
      }
      if (now >= nextWind) {
        nextWind = now + 3000 + Math.random() * 7000;
        pop(.045, .011);
      }
    },
    dispose() {
      clear();
      radio?.duck('story', false);
    },
  };
}
