// 合成短片音效：倒数滴答、零点钟声、每发烟花的闷响与噼啪，按分镜时间表对齐，写成 48k 立体声 WAV。
import { writeFileSync } from 'node:fs';
import { MIDNIGHT, schedule } from './shots.mjs';

const RATE = 48000;
export function renderSound(file, seconds) {
  const n = Math.round(seconds * RATE), left = new Float32Array(n), right = new Float32Array(n);
  let seed = 7;
  const noise = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 31 - 1; };
  const mix = (at, length, pan, voice) => {
    const start = Math.round(at * RATE), l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < length * RATE; i++) {
      const k = start + i;
      if (k < 0) continue;
      if (k >= n) break;
      const v = voice(i / RATE);
      left[k] += v * l; right[k] += v * r;
    }
  };
  // 倒数：10 到 1，每秒一下，最后三下更重。
  for (let s = 0; s < MIDNIGHT; s++) {
    const gain = s >= MIDNIGHT - 3 ? .3 : .17;
    mix(s, .25, 0, t => gain * (Math.sin(2 * Math.PI * 880 * t) + .5 * Math.sin(2 * Math.PI * 1320 * t)) * Math.exp(-t * 26));
  }
  // 零点起每两秒一声大钟，泛音取自教堂钟的常见比例。
  for (let k = 0; k < 6; k++) mix(MIDNIGHT + k * 2, 5, 0, t => .16 * [[.5, .8, .5], [1, 1, .8], [1.2, .7, 1.1], [1.5, .4, 1.5], [2, .6, 1.9], [2.67, .25, 3]]
    .reduce((sum, [ratio, gain, decay]) => sum + gain * Math.sin(2 * Math.PI * 196 * ratio * t) * Math.exp(-t * decay), 0) * Math.min(1, t * 300));
  for (const shell of schedule.shells) {
    const at = MIDNIGHT + shell.at + shell.climb + .12, pan = Math.max(-.8, Math.min(.8, (800 - shell.burst[0]) / 700));
    let low = 0, mid = 0;
    const gain = shell.radius > 120 ? .34 : .17;
    mix(at, 1.1, pan, t => {
      const w = noise();
      low += (w - low) * .012; mid += (w - mid) * .12;
      return gain * (low * 9 * Math.exp(-t * 5) + mid * .8 * Math.exp(-t * 22) + .6 * Math.sin(2 * Math.PI * (62 - 18 * t) * t) * Math.exp(-t * 7));
    });
    if (shell.kind === 'crackle' || shell.kind === 'willow') mix(at + .5, 1.6, pan, t => noise() > .9965 ? noise() * .16 * Math.exp(-t * 1.1) : 0);
  }
  const wav = Buffer.alloc(44 + n * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 4, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 4, 28);
  wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    wav.writeInt16LE(Math.round(Math.tanh(left[i]) * 32000), 44 + i * 4);
    wav.writeInt16LE(Math.round(Math.tanh(right[i]) * 32000), 46 + i * 4);
  }
  writeFileSync(file, wav);
}
