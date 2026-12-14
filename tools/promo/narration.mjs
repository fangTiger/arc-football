import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { barSeconds, duration, ffmpeg, segments } from './common.mjs';

const spacing = .3;
const attack = .15;
const gain = 10 ** (-8 / 20);
const sampleRate = 48_000;
export const captionFade = .12;

export function narrationTimeline(lines, manifest) {
  const sorted = [...lines].sort((a, b) => a.bar - b.bar);
  const lift = segments.find(segment => segment.id === 'S5')?.start;
  const ids = new Set();
  return sorted.map((line, i) => {
    if (!/^n\d+$/.test(line.id) || ids.has(line.id)) throw new Error('旁白编号无效：' + line.id);
    ids.add(line.id);
    if (!Number.isInteger(line.bar * 2)) throw new Error('旁白起点须在小节或半小节线：' + line.id);
    const cut = segments.find(segment => segment.id === line.segment);
    const start = line.bar * barSeconds;
    if (!cut || start < cut.start || start >= cut.start + cut.duration) throw new Error('旁白起点超出段落：' + line.id);
    const limit = Math.round(((sorted[i + 1]?.bar * barSeconds || duration) - start - spacing) * 1e6) / 1e6;
    if (limit <= 0) throw new Error('旁白起始位置重叠：' + line.id);
    const take = manifest[line.id];
    if (take?.say !== line.say || !(Number.isFinite(take?.dur) && take.dur > 0)) {
      return { ...line, start, limit, issue: '无对应音频' };
    }
    const end = start + take.dur;
    const issue = take.dur > limit ? '超时' :
      start < lift + barSeconds && end > lift - barSeconds ? '侵入起飞留白' : null;
    return { ...line, start, end, dur: take.dur, limit, issue };
  });
}

export function duckingExpression(cues) {
  const pulses = cues.map(({ start, end }) =>
    `clip(min((t-(${start}-${attack}))/${attack},((${end}+${attack})-t)/${attack}),0,1)`);
  return pulses.length ? `1-${1 - gain}*(${pulses.join('+')})` : '1';
}

export function measureAudio(file, target = 'loudnorm=I=-14:TP=-1:LRA=11') {
  const measurement = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', file, '-vn',
    '-af', target + ':print_format=json', '-f', 'null', '-'], { encoding: 'utf8', timeout: 90_000 });
  if (measurement.status !== 0) throw new Error(measurement.stderr || String(measurement.error));
  return JSON.parse(measurement.stderr.match(/\{\s*"input_i"[\s\S]+?\}/)[0]);
}

export function mixAudio(music, cues, voiceDir, work) {
  const raw = join(work, 'mix-raw.wav');
  const mixed = join(work, 'mix.wav');
  const cueInputs = cues.flatMap(cue => ['-i', join(voiceDir, cue.id + '.wav')]);
  const filters = [`[0:a]volume='${duckingExpression(cues)}':eval=frame[music]`];
  for (const [i, cue] of cues.entries()) {
    const delay = Math.round(cue.start * sampleRate);
    filters.push(`[${i + 1}:a]highpass=f=80,acompressor=threshold=0.13:ratio=2:attack=8:release=85:makeup=1.2,` +
      `aecho=0.95:0.92:43:0.095,atrim=duration=${cue.dur},pan=stereo|c0=c0|c1=c0,` +
      `adelay=${delay}S:all=1[voice${i}]`);
  }
  const voices = cues.map((_, i) => `[voice${i}]`).join('');
  const mix = cues.length
    ? `[music]${voices}amix=inputs=${cues.length + 1}:duration=first:normalize=0:weights='0.60 ${cues.map(() => '1').join(' ')}'[mixed]`
    : '[music]anull[mixed]';
  ffmpeg(['-i', music, ...cueInputs, '-filter_complex', [...filters, mix].join(';'), '-map', '[mixed]',
    '-ar', String(sampleRate), '-c:a', 'pcm_f32le', raw]);

  // 为 AAC 编码后的重建峰值预留余量。
  const target = 'loudnorm=I=-14:TP=-2.4:LRA=11';
  const measured = measureAudio(raw, target);
  const measuredOptions = Object.entries({
    measured_I: measured.input_i, measured_TP: measured.input_tp, measured_LRA: measured.input_lra,
    measured_thresh: measured.input_thresh, offset: measured.target_offset,
  }).map(([key, value]) => ':' + key + '=' + value).join('');
  ffmpeg(['-i', raw, '-af', target + ':linear=true' + measuredOptions, '-ar', String(sampleRate), '-c:a', 'pcm_s24le', mixed]);
  return mixed;
}

export function muxWithPeakCheck(videoInputs, mixed, movie) {
  const limit = 'aresample=192000,alimiter=limit=0.68:attack=5:release=45:level=0:latency=1,aresample=48000';
  function mux(trimDb = 0) {
    ffmpeg([...videoInputs, '-i', mixed, '-map', '0:v:0', '-map', '1:a:0', '-t', String(duration),
      '-c:v', 'copy', '-af', limit + `,volume=${trimDb}dB`, '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', movie]);
    const { input_i: integrated, input_tp: peak } = measureAudio(movie);
    return { integrated: Number(integrated), peak: Number(peak) };
  }
  let result = mux();
  // AAC 可能抬高重建真峰值，因此检测解码后的成片并从无损混音重编码。
  if (result.peak > -1.15) result = mux(-1.3 - result.peak);
  if (!Number.isFinite(result.peak) || result.peak > -1) throw new Error('成片真峰值超过 −1 dBTP');
  console.log(`成片响度 ${result.integrated} LUFS，真峰值 ${result.peak} dBTP`);
  return result;
}
