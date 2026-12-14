import { spawnSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { barSeconds, beatSeconds, duration, ffmpeg, output, segments } from './common.mjs';

const rate = 48_000;
const tau = 2 * Math.PI;
const wave = Math.sin;
const frequency = note => 440 * 2 ** ((note - 69) / 12);
const chords = [[0, 3, 7, 12], [-4, 0, 3, 7], [-2, 2, 5, 10], [-5, -2, 2, 7]];
const variants = [
  { id: 'v1', name: 'Darksynth', root: 38, pad: .18, bass: .28, arp: .10, kick: .42, bite: .55, stereo: .65, notes: [0, 2, 1, 3, 2, 1, 3, 2] },
  { id: 'v2', name: 'Outrun', root: 45, pad: .24, bass: .23, arp: .16, kick: .35, bite: .26, stereo: .82, notes: [0, 1, 2, 3, 2, 1, 3, 2] },
  { id: 'v3', name: 'Minimal Techno', root: 41, pad: .10, bass: .25, arp: .08, kick: .48, bite: .39, stereo: .45, notes: [0, 0, 2, 0, 1, 0, 2, 0] },
];
const dir = join(output, 'music');
const starts = Object.fromEntries(segments.map(segment => [segment.id, segment.start]));
const hits = segments.filter(segment => segment.id.startsWith('S6:')).map(segment => segment.start);
const envelope = (time, attack, decay) => Math.min(1, time / attack) * Math.exp(-time / decay);
const ramp = (value, low, high) => Math.max(0, Math.min(1, (value - low) / (high - low)));

function render(variant, seed) {
  const count = duration * rate;
  const wav = Buffer.alloc(44 + count * 6);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 6, 28);
  wav.writeUInt16LE(6, 32); wav.writeUInt16LE(24, 34);
  wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);

  const echoL = new Float32Array(Math.round(rate * beatSeconds * .75));
  const echoR = new Float32Array(echoL.length);
  const pulse = beatSeconds / 2;
  const step = beatSeconds / 4;
  const cut = duration - beatSeconds;
  let random = seed, noiseLP = 0, padL = 0, padR = 0, back = 0, phase = 0;
  let chord = [], lead = 0, bassHz = 0, lastBar = -1, lastStep = -1, lastPulse = -1;
  let segment = segments[0], section = segment.id, nextSegment = 1, hit = -Infinity;

  for (let i = 0; i < count; i++) {
    const t = i / rate;
    if (nextSegment < segments.length && t >= segments[nextSegment].start) {
      segment = segments[nextSegment++];
      section = segment.id.split(':')[0];
      if (hits.includes(t)) hit = t;
    }
    const bar = Math.floor(t / barSeconds), eighth = Math.floor(t / pulse), sixteenth = Math.floor(t / step);
    const beat = Math.floor(t / beatSeconds);
    const beatAge = t - beat * beatSeconds;
    const pulseAge = t - eighth * pulse;
    const arpAge = t - sixteenth * step;
    if (bar !== lastBar) {
      chord = chords[Math.floor(bar / 2) % chords.length];
      lastBar = bar;
    }
    if (eighth !== lastPulse) {
      bassHz = frequency(variant.root + chord[eighth % 8 === 7 ? 2 : 0] - 12);
      lastPulse = eighth;
    }
    if (sixteenth !== lastStep) {
      lead = frequency(variant.root + 24 + chord[variant.notes[sixteenth % variant.notes.length]]);
      lastStep = sixteenth;
    }

    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    const white = random / 2147483648 - 1;
    noiseLP += .11 * (white - noiseLP);
    const cymbal = white - noiseLP;
    const running = t < cut;
    const drums = running && section !== 'S1' && section !== 'S3';
    const half = section === 'S7' || section === 'S9';
    const kickLevel = drums && (!half || beat % 2 === 0) ? 1 : 0;
    const duck = 1 - kickLevel * .74 * Math.exp(-beatAge / .115);
    const kick = kickLevel * variant.kick * wave(tau * (47 * beatAge + 3.8 * (1 - Math.exp(-beatAge * 39))))
      * envelope(beatAge, .004, .154);
    const snare = drums && beat % 2 === 1
      ? (.11 * cymbal + .05 * wave(tau * 174 * beatAge)) * envelope(beatAge, .003, .077) : 0;
    const hats = drums ? cymbal * (eighth % 2 ? .096 : .041) * envelope(pulseAge, .002, half ? .025 : .044) : 0;

    const intro = ramp(t, 0, (starts.S2 - starts.S1) * .8);
    const close = 1 - .68 * ramp(t, starts.S9, cut);
    const middle = section === 'S3' || section === 'S8';
    const filter = middle ? .012 : .078;
    const age = t - bar * barSeconds;
    const swell = .72 + .28 * wave(tau * .135 * t);
    let left = 0, right = 0;
    for (let voice = 0; voice < chord.length; voice++) {
      // 每小节平滑门控，避免和弦切换产生爆音。
      const hz = frequency(variant.root + chord[voice] + 12);
      const angle = tau * hz * age;
      const detune = age * (.4 + voice * .23) * variant.stereo;
      const drift = .25 * wave(tau * .22 * age + voice);
      left += wave(angle - detune + drift) + variant.bite * wave(angle * 2 - detune);
      right += wave(angle + detune + drift) + variant.bite * wave(angle * 2 + detune);
    }
    const padGain = variant.pad * swell * intro * close * duck * .23
      * Math.min(ramp(age, 0, .055), ramp(barSeconds - age, 0, .055));
    padL += filter * (left * padGain - padL);
    padR += filter * (right * padGain - padR);

    phase = (phase + bassHz / rate) % 1;
    const saw = wave(tau * phase) + variant.bite * (.44 * wave(2 * tau * phase) + .21 * wave(3 * tau * phase));
    const bass = saw * variant.bass * intro * close * duck * envelope(pulseAge, .009, middle ? .068 : .19)
      * (section === 'S1' ? .38 : middle ? .42 : 1);
    const peak = section === 'S5' || section === 'S6';
    const arpGain = peak ? 1 : section === 'S4' ? .81 : middle ? .20 : section === 'S9' ? close : 0;
    const arp = variant.arp * arpGain * envelope(arpAge, .012, peak ? .13 : .076)
      * wave(tau * lead * arpAge + variant.bite * wave(tau * lead * 2 * arpAge));
    const rise = ramp(t, starts.S5 - barSeconds, starts.S5);
    const whoosh = rise < 1 ? rise ** 3 * (noiseLP + .20 * wave(tau * (45 * rise + 150 * rise ** 3))) * .44 : 0;
    const sinceHit = Math.min(t - starts.S5 >= 0 ? t - starts.S5 : Infinity, t - hit);
    const impact = sinceHit < .75
      ? (.21 * wave(tau * (32 * sinceHit + 4 * (1 - Math.exp(-18 * sinceHit)))) + .20 * cymbal)
        * envelope(sinceHit, .003, .19) : 0;
    let rewind = 0;
    if (section === 'S7') {
      const reverse = 1 - ((t - starts.S7) % barSeconds) / barSeconds;
      const gain = ramp(t, starts.S7, starts.S8);
      back += .035 * (white - back);
      rewind = (back * .59 + .11 * wave(tau * (65 * reverse + 170 * reverse ** 3)))
        * (1 - reverse) ** 2 * (.45 + gain);
    }
    const panning = (sixteenth % 2 ? 1 : -1) * variant.stereo * .55;
    const idx = i % echoL.length;
    const tailL = echoL[idx], tailR = echoR[idx];
    // 最后一拍切断直达声，交叉延迟保留一拍的尾音。
    const fade = running ? 1 : 1 - ramp(t, cut, duration);
    echoL[idx] = (running ? arp * (1 - panning) * .53 + padL * .30 : 0) + tailR * .30;
    echoR[idx] = (running ? arp * (1 + panning) * .53 + padR * .30 : 0) + tailL * .30;
    const mono = kick + snare + bass + whoosh + impact + rewind;
    const directL = mono + padL + (arp + hats) * (1 - panning);
    const directR = mono + padR + (arp + hats) * (1 + panning);
    wav.writeIntLE(Math.round(Math.tanh((running ? directL : 0) + tailL * fade) * 8388607), 44 + i * 6, 3);
    wav.writeIntLE(Math.round(Math.tanh((running ? directR : 0) + tailR * fade) * 8388607), 47 + i * 6, 3);
  }
  return wav;
}

function normalize(raw, dest) {
  const target = 'loudnorm=I=-14:TP=-1.5:LRA=11';
  const measure = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', raw, '-af', target + ':print_format=json',
    '-f', 'null', '-'], { encoding: 'utf8', timeout: 90_000 });
  if (measure.status !== 0) throw new Error(measure.stderr || String(measure.error));
  const measured = JSON.parse(measure.stderr.match(/\{\s*"input_i"[\s\S]+?\}/)[0]);
  const filter = target + ':linear=true' + Object.entries({
    measured_I: measured.input_i, measured_TP: measured.input_tp, measured_LRA: measured.input_lra,
    measured_thresh: measured.input_thresh, offset: measured.target_offset,
  }).map(([key, value]) => ':' + key + '=' + value).join('');
  ffmpeg(['-i', raw, '-af', filter, '-ar', String(rate), '-c:a', 'pcm_s24le', dest]);
}

mkdirSync(dir, { recursive: true });
for (const [index, variant] of variants.entries()) {
  const scratch = join(dir, '.' + variant.id);
  try {
    writeFileSync(scratch + '-raw.wav', render(variant, 17 + index));
    normalize(scratch + '-raw.wav', scratch + '.wav');
    ffmpeg(['-ss', String(starts.S4), '-i', scratch + '.wav', '-t', '30', '-af', 'afade=t=in:d=0.12,afade=t=out:st=29.5:d=0.5',
      '-c:a', 'libmp3lame', '-b:a', '320k', scratch + '.mp3']);
    renameSync(scratch + '.wav', join(dir, variant.id + '.wav'));
    renameSync(scratch + '.mp3', join(dir, variant.id + '-preview.mp3'));
    console.log(variant.id, variant.name, duration + ' 秒');
  } finally {
    for (const suffix of ['-raw.wav', '.wav', '.mp3']) rmSync(scratch + suffix, { force: true });
  }
}
