import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { barSeconds, beatSeconds, beatmap, duration, ffmpeg, output, segments } from './common.mjs';
import { measureAudio } from './narration.mjs';

const rate = 48_000;
const tau = Math.PI * 2;
const wave = Math.sin;
const noteHz = note => 440 * 2 ** ((note - 69) / 12);
const chords = [[0, 3, 7, 12], [-4, 0, 3, 10], [-2, 2, 5, 9], [-5, -2, 2, 7]];
const variants = [
  { id: 'a', name: '港区脉冲', root: 42, bass: .33, pad: .20, arp: .125, kick: .38, bite: .57, spread: .63,
    melody: [0, 2, 3, 1, 2, 1, 3, 2, 0, 1, 3, 2, 3, 2, 1, 0] },
  { id: 'b', name: '深雾信标', root: 39, bass: .26, pad: .27, arp: .113, kick: .32, bite: .26, spread: .87,
    melody: [0, 1, 2, 1, 3, 2, 1, 2, 0, 2, 3, 2, 1, 2, 0, 1] },
];
const scoreByChapter = {
  C0: { kick: 0, snare: 0, hats: .11, bass: .3, pad: .68, arp: .12, cutoff: .022 },
  S1: { kick: .74, snare: .47, hats: .55, bass: .60, pad: .83, arp: .25, cutoff: .056 },
  N: { kick: .76, snare: .55, hats: .53, bass: .66, pad: .90, arp: .45, cutoff: .066 },
  S2: { kick: .84, snare: .57, hats: .62, bass: .64, pad: .77, arp: .36, cutoff: .062 },
  S3: { kick: .34, snare: .13, hats: .26, bass: .28, pad: .93, arp: .28, cutoff: .032, half: true },
  L: { kick: .35, snare: .07, hats: .22, bass: .24, pad: .98, arp: .35, cutoff: .043, half: true },
  S4: { kick: .93, snare: .75, hats: .72, bass: .91, pad: .79, arp: .76, cutoff: .074 },
  S5: { kick: 1.11, snare: 1, hats: .98, bass: 1.13, pad: 1.09, arp: 1.24, cutoff: .110 },
  S6: { kick: .88, snare: .58, hats: .62, bass: .81, pad: .83, arp: .52, cutoff: .077 },
  Q: { kick: .91, snare: .63, hats: .89, bass: .78, pad: .76, arp: .89, cutoff: .088 },
  S7: { kick: .26, snare: 0, hats: .10, bass: .24, pad: .73, arp: .24, cutoff: .029, half: true },
  S8: { kick: .30, snare: .12, hats: .42, bass: .45, pad: 1, arp: .32, cutoff: .045, half: true },
  S9: { kick: .43, snare: .21, hats: .40, bass: .52, pad: .76, arp: .35, cutoff: .033, half: true },
  T: { kick: .64, snare: .42, hats: .67, bass: .61, pad: .77, arp: .53, cutoff: .066 },
  S10: { kick: 1.16, snare: 1.09, hats: .91, bass: 1.02, pad: 1.14, arp: 1.20, cutoff: .103 },
};
const clamp = value => Math.max(0, Math.min(1, value));
const ramp = (time, from, to) => clamp((time - from) / (to - from));
const envelope = (time, attack, decay) => clamp(time / attack) * Math.exp(-time / decay);
const chapter = id => id.split(':')[0];

export function scoreSilences(structure, cuts) {
  const cold = cuts.filter(cut => cut.id.startsWith('C0:')).at(-1);
  const end = cold.start + cold.duration;
  const secondsPerBar = 60 * structure.beatsPerBar / structure.bpm;
  const drops = [structure.cueBars.liftoff, structure.cueBars.grandDrop].map(bar => bar * secondsPerBar);
  return [[end - (cold.blackTail ?? .5), end], ...drops.map(at => [at - .125, at])];
}

export function cueEffects(structure, cuts) {
  const secondsPerBar = 60 * structure.beatsPerBar / structure.bpm;
  const cueBars = structure.cueBars;
  const cues = [];
  function add(kind, at, length, gain = 1, pan = 0) {
    cues.push({ kind, at, length, gain, pan });
  }
  const styles = {
    C0: ['impact', .66, .95],
    N: ['whoosh', .48, .44],
    L: ['whoosh', .61, .44],
    S6: ['whoosh', .60, .69],
    Q: ['whoosh', .45, .43],
    S7: ['whoosh', .67, .45],
    S9: ['glitch', .44, .55],
    T: ['glitch', .37, .39],
  };
  for (const [index, cut] of cuts.entries()) {
    const style = styles[chapter(cut.id)];
    const pan = index % 2 ? .40 : -.40;
    if (style) add(style[0], cut.start, style[1], style[2], pan);
    if (cut.id === 'N') {
      add('rise', cut.start + secondsPerBar - .38, .38, .64, -.33);
      add('subdrop', cut.start + secondsPerBar, 1.4, .78);
    }
    if (cut.id === 'S8') add('rewind', cut.start, 1.48, .8, -.37);
    if (cut.id === 'S8:spectacle') {
      add('impact', cut.start, 1.32, .88);
      add('subdrop', cut.start, 1.14, .55);
    }
    if (cut.flash && !style && cut.id !== 'S5' && cut.id !== 'S10') add('whoosh', cut.start, .50, .50, pan);
  }
  const seconds = bar => bar * secondsPerBar;
  const firstDrop = seconds(cueBars.liftoff);
  const secondDrop = seconds(cueBars.grandDrop);
  for (const [index, at] of [firstDrop, secondDrop].entries()) {
    add('rise', at - 2.3, 2.17, .87, index ? -.50 : .50);
    add('impact', at, .91, 1);
    add('subdrop', at, 1.36, .94);
  }
  add('rise', secondsPerBar * .125, secondsPerBar * 3.625, .40, -.1);
  for (const [index, bar] of [...cueBars.rolls, cueBars.finaleRoll].entries()) {
    add('roll', seconds(bar), 1.53, .83, index % 2 ? .70 : -.70);
  }
  const finalBeat = cuts.at(-1).start + cuts.at(-1).duration - 60 / structure.bpm;
  add('tail', finalBeat - .035, .53, .63);
  return cues.sort((left, right) => left.at - right.at);
}

function waveFile(count) {
  const wav = Buffer.alloc(44 + count * 6);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 6, 28);
  wav.writeUInt16LE(6, 32); wav.writeUInt16LE(24, 34);
  wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  return wav;
}

function sample(wav, index, left, right) {
  wav.writeIntLE(Math.round(Math.tanh(left) * 8388607), 44 + index * 6, 3);
  wav.writeIntLE(Math.round(Math.tanh(right) * 8388607), 47 + index * 6, 3);
}

function renderMusic(variant, seed) {
  const count = duration * rate;
  const wav = waveFile(count);
  const echoLeft = new Float32Array(Math.round(rate * beatSeconds * .75));
  const echoRight = new Float32Array(echoLeft.length);
  const silence = [...scoreSilences(beatmap, segments), [Infinity, Infinity]];
  const pulse = beatSeconds / 2;
  const step = beatSeconds / 4;
  const finalBeat = duration - beatSeconds;
  const card = beatmap.endCardBar * barSeconds;
  let random = seed, noiseLP = 0, padLeft = 0, padRight = 0, phase = 0;
  let chord = [], padHz = [], lead = 0, bassHz = 0, lastBar = -1, lastStep = -1, lastPulse = -1;
  let section = chapter(segments[0].id), score = scoreByChapter[section], next = 1, pause = 0;

  for (let i = 0; i < count; i++) {
    const t = i / rate;
    if (next < segments.length && t >= segments[next].start) {
      section = chapter(segments[next++].id);
      score = scoreByChapter[section];
    }
    if (t >= silence[pause][1]) pause++;
    const bar = Math.floor(t / barSeconds), eighth = Math.floor(t / pulse), sixteenth = Math.floor(t / step);
    const beat = Math.floor(t / beatSeconds);
    const beatAge = t - beat * beatSeconds;
    const pulseAge = t - eighth * pulse;
    const arpAge = t - sixteenth * step;
    if (bar !== lastBar) {
      chord = chords[Math.floor(bar / 2) % chords.length];
      padHz = chord.map(note => noteHz(variant.root + note + 12));
      lastBar = bar;
    }
    if (eighth !== lastPulse) {
      bassHz = noteHz(variant.root + chord[eighth % 8 === 7 ? 2 : 0] - 12);
      lastPulse = eighth;
    }
    if (sixteenth !== lastStep) {
      lead = noteHz(variant.root + 24 + chord[variant.melody[sixteenth % variant.melody.length]]);
      lastStep = sixteenth;
    }
    const finalPush = section === 'S10' ? 1 - .57 * ramp(t, card, finalBeat) : 1;
    const chapterGain = section === 'C0' ? .49 + .51 * ramp(t, 0, silence[0][0]) : finalPush;
    const direct = t < finalBeat;
    const quietAt = silence[pause][0];
    const masked = t < quietAt - .026 ? 1 : 1 - ramp(t, quietAt - .026, quietAt);
    const kickLevel = !score.half || beat % 2 === 0 ? score.kick : 0;
    const sidechain = 1 - kickLevel * .62 * Math.exp(-beatAge / .135);

    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    const noise = random / 2147483648 - 1;
    noiseLP += .13 * (noise - noiseLP);
    const cymbal = noise - noiseLP;
    const kick = kickLevel * variant.kick * wave(tau * (46 * beatAge + 4.4 * (1 - Math.exp(-beatAge * 33))))
      * envelope(beatAge, .003, .158);
    const snare = beat % 2 ? score.snare * (.17 * cymbal + .068 * wave(tau * 161 * beatAge))
      * envelope(beatAge, .004, .089) : 0;
    const hats = score.hats * cymbal * (eighth % 2 ? .139 : .055) * envelope(pulseAge, .002, .046);

    const age = t - bar * barSeconds;
    const gate = Math.min(ramp(age, 0, .066), 1 - ramp(age, barSeconds - .07, barSeconds));
    const padVolume = variant.pad * score.pad * sidechain * gate * (.74 + .26 * wave(tau * .16 * t)) * .25;
    let left = 0, right = 0;
    for (let voice = 0; voice < padHz.length; voice++) {
      const angle = tau * padHz[voice] * age;
      const spacing = age * (.31 + voice * .32) * variant.spread;
      const harmonic = variant.bite * .62 * wave(angle * 2);
      left += wave(angle - spacing) + harmonic;
      right += wave(angle + spacing) + harmonic;
    }
    padLeft += score.cutoff * (left * padVolume - padLeft);
    padRight += score.cutoff * (right * padVolume - padRight);

    phase = (phase + bassHz / rate) % 1;
    const sawPhase = tau * phase;
    const saw = wave(sawPhase) + variant.bite * (.47 * wave(2 * sawPhase) + .23 * wave(3 * sawPhase));
    const bass = score.bass * variant.bass * sidechain * saw * envelope(pulseAge, .008, score.half ? .094 : .17);
    const arp = variant.arp * score.arp * envelope(arpAge, .007, .095)
      * wave(tau * lead * arpAge + variant.bite * wave(tau * lead * 2 * arpAge));
    const pan = (sixteenth % 2 ? 1 : -1) * variant.spread * .54;
    const echoIndex = i % echoLeft.length;
    const tailLeft = echoLeft[echoIndex], tailRight = echoRight[echoIndex];
    // 最后一拍硬切直达声，保留短叠回尾音。冷场与两次高潮前的停顿连回授也切断。
    const feed = direct ? chapterGain * masked : 0;
    const tailGain = masked * (direct ? 1 : 1 - ramp(t, finalBeat, duration));
    echoLeft[echoIndex] = feed * (arp * (1 - pan) * .49 + .24 * padLeft) + tailRight * .28 * masked;
    echoRight[echoIndex] = feed * (arp * (1 + pan) * .49 + .24 * padRight) + tailLeft * .28 * masked;
    const mono = kick + snare + bass;
    sample(wav, i, feed * (mono + padLeft + (arp + hats) * (1 - pan)) + tailLeft * tailGain,
      feed * (mono + padRight + (arp + hats) * (1 + pan)) + tailRight * tailGain);
  }
  return wav;
}

function renderEffects() {
  const count = duration * rate;
  const wav = waveFile(count);
  const mix = new Float32Array(count * 2);
  const windows = scoreSilences(beatmap, segments);
  const cues = cueEffects(beatmap, segments);
  let random = 91;

  for (const cue of cues) {
    const first = Math.round(cue.at * rate), length = Math.min(Math.round(cue.length * rate), count - first);
    let low = 0, mid = 0, phase = 0;
    for (let j = 0; j < length; j++) {
      const t = j / rate, p = j / length;
      const time = (first + j) / rate;
      const blackout = windows.find(([from, to]) => time >= from - .02 && time < to);
      if (time < 0 || time >= duration || (blackout && time >= blackout[0])) continue;
      const mute = blackout ? 1 - ramp(time, blackout[0] - .02, blackout[0]) : 1;
      const cut = Math.sin(Math.PI * p);
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      const noise = random / 2147483648 - 1;
      low += .009 * (noise - low);
      mid += (.024 + .10 * cut) * (noise - mid);
      const air = noise - mid;
      let voice, pan = cue.pan;
      if (cue.kind === 'impact') {
        voice = (.32 * wave(tau * (32 * t + 4.3 * (1 - Math.exp(-19 * t))))
          + .23 * air + .22 * mid) * envelope(t, .006, .22) * (1 - p) ** .6;
      } else if (cue.kind === 'subdrop') {
        phase += tau * (33 + 82 * Math.exp(-4.4 * t)) / rate;
        voice = (.40 * wave(phase) + .095 * wave(phase * 2)) * envelope(t, .016, .36) * (1 - p);
      } else if (cue.kind === 'rise') {
        phase += tau * (52 + 630 * p ** 2) / rate;
        voice = (.31 * mid + .11 * air + (.085 + .063 * p) * wave(phase + .55 * wave(phase * 1.51))) *
          p ** 1.23 * (1 - ramp(p, .95, 1));
      } else if (cue.kind === 'roll' || cue.kind === 'whoosh') {
        const roll = cue.kind === 'roll';
        phase += tau * ((roll ? 175 : 420) - (roll ? 132 : 280) * p) / rate;
        voice = (.14 * air + .52 * mid + .15 * low + .12 * wave(phase + mid)) * cut ** (roll ? 1.25 : 2.15);
        pan = cue.pan * (1 - 2 * p);
      } else if (cue.kind === 'rewind' || cue.kind === 'glitch') {
        const digital = cue.kind === 'glitch';
        const gate = digital ? (Math.floor(t * 75) % 5 < 3 ? 1 : .08)
          : .5 + .5 * wave(tau * (35 * t - 6.7 * t * t));
        phase += tau * ((digital ? 780 : 540) * (1 - .72 * p)) / rate;
        voice = (.103 * wave(phase + .85 * wave(phase * 2.7)) + .22 * mid + .08 * air) * cut ** 1.8 * gate;
      } else {
        voice = (.210 * wave(tau * (36 * t + .9 * (1 - Math.exp(-15 * t))))
          + .075 * mid) * envelope(t, .009, .135) * (1 - p);
      }
      const gain = cue.gain * mute;
      const point = (first + j) * 2;
      mix[point] += voice * gain * (1 - .76 * pan);
      mix[point + 1] += voice * gain * (1 + .76 * pan);
    }
  }
  for (let i = 0; i < count; i++) sample(wav, i, mix[i * 2], mix[i * 2 + 1]);
  return wav;
}

function normalize(raw, dest) {
  const target = 'loudnorm=I=-17:TP=-3:LRA=10';
  const measured = measureAudio(raw, target);
  const filter = target + ':linear=true' + Object.entries({
    measured_I: measured.input_i, measured_TP: measured.input_tp, measured_LRA: measured.input_lra,
    measured_thresh: measured.input_thresh, offset: measured.target_offset,
  }).map(([key, value]) => ':' + key + '=' + value).join('');
  ffmpeg(['-i', raw, '-af', filter, '-ar', String(rate), '-c:a', 'pcm_s24le', dest]);
}

export function writeEffects(dir = join(output, 'music-v2')) {
  mkdirSync(dir, { recursive: true });
  const effects = join(dir, '.sfx.wav');
  try {
    writeFileSync(effects, renderEffects());
    renameSync(effects, join(dir, 'sfx.wav'));
    const plan = { variants: variants.map(({ id, name }) => ({ id, name })), selected: 'a',
      sampleRate: rate, duration, silence: scoreSilences(beatmap, segments), effects: cueEffects(beatmap, segments) };
    writeFileSync(join(dir, 'cues.json'), JSON.stringify(plan, null, 2) + '\n');
    console.log('sfx 独立合成轨', duration + ' 秒');
  } finally {
    rmSync(effects, { force: true });
  }
}

export function writeSoundtrack() {
  const dir = join(output, 'music-v2');
  mkdirSync(dir, { recursive: true });
  for (const [index, variant] of variants.entries()) {
    const temporary = join(dir, '.' + variant.id);
    try {
      writeFileSync(temporary + '-raw.wav', renderMusic(variant, 58 + index));
      normalize(temporary + '-raw.wav', temporary + '.wav');
      renameSync(temporary + '.wav', join(dir, variant.id + '.wav'));
      console.log(variant.id, variant.name, duration + ' 秒');
    } finally {
      rmSync(temporary + '-raw.wav', { force: true });
      rmSync(temporary + '.wav', { force: true });
    }
  }
  writeEffects(dir);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeSoundtrack();
