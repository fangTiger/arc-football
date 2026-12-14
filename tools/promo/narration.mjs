import { execFileSync, spawnSync } from 'node:child_process';
import { closeSync, ftruncateSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { beatmap, barSeconds, duration, ffmpeg, segments } from './common.mjs';

const spacing = .3;
const attack = .15;
const sampleRate = 48_000;
export const captionFade = .12;

export function narrationTimeline(lines, manifest) {
  const sorted = [...lines].sort((a, b) => a.bar - b.bar);
  // 起飞和翻滚的留白包含标注的最后一小节。
  const silent = (beatmap.silentBars ?? []).map(([first, last]) => [first * barSeconds, (last + 1) * barSeconds]);
  const ids = new Set();
  return sorted.map((line, i) => {
    if (!/^n\d+$/.test(line.id) || ids.has(line.id)) throw new Error('旁白编号无效：' + line.id);
    ids.add(line.id);
    if (!Number.isInteger(line.bar * 2)) throw new Error('旁白起点须在小节或半小节线：' + line.id);
    const index = segments.findIndex(segment => segment.id === line.segment);
    const cut = segments[index];
    const start = line.bar * barSeconds;
    if (!cut || start < cut.start || start >= cut.start + cut.duration) throw new Error('旁白起点超出段落：' + line.id);
    const lastIndex = line.through ? segments.findIndex(segment => segment.id === line.through) : index;
    const last = segments[lastIndex];
    const group = cut.id.split(':')[0];
    if (lastIndex < index || segments.slice(index, lastIndex + 1).some(segment => segment.id.split(':')[0] !== group)) {
      throw new Error('旁白跨段无效：' + line.id);
    }
    const next = sorted[i + 1];
    const deadline = next ? next.bar * barSeconds - spacing : duration;
    const limit = Math.round((Math.min(last.start + last.duration, deadline) - start) * 1e6) / 1e6;
    if (limit <= 0) throw new Error('旁白起始位置重叠：' + line.id);
    const take = manifest[line.id];
    if (take?.say !== line.say || !(Number.isFinite(take?.dur) && take.dur > 0)) {
      return { ...line, start, limit, issue: '无对应音频' };
    }
    const end = start + take.dur;
    const issue = take.dur > limit ? '超时' : silent.some(([from, to]) => start < to && end > from) ? '侵入电影动作留白' : null;
    return { ...line, start, end, dur: take.dur, limit, issue };
  });
}

export function duckingExpression(cues, attenuation = 8) {
  const gain = 10 ** (-attenuation / 20);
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

export function writeVoiceStem(cues, voiceDir, work, length = duration) {
  const stem = join(work, 'voice-f32le.pcm');
  const file = openSync(stem, 'w');
  const bytesPerSample = 4;
  try {
    // 用稀疏文件写入逐句旁白，长片不用为每条轨道各分配数分钟的延时缓冲。
    ftruncateSync(file, Math.round(length * sampleRate) * bytesPerSample);
    for (const cue of cues) {
      const frames = Math.round(cue.dur * sampleRate);
      const pcm = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-filter_threads', '2',
        '-i', join(voiceDir, cue.id + '.wav'), '-af',
        'highpass=f=80,acompressor=threshold=0.13:ratio=2:attack=8:release=85:makeup=1.2,' +
        `aecho=0.95:0.92:43:0.095,atrim=end_sample=${frames}`, '-ac', '1', '-ar', String(sampleRate),
        '-c:a', 'pcm_f32le', '-f', 'f32le', 'pipe:1'], { timeout: 30_000, maxBuffer: (frames + 4096) * bytesPerSample });
      const offset = Math.round(cue.start * sampleRate) * bytesPerSample;
      writeSync(file, pcm, 0, pcm.length, offset);
    }
  } finally { closeSync(file); }
  return stem;
}

export function mixAudio(music, cues, voiceDir, work, effects) {
  const raw = join(work, 'mix-raw.wav');
  const mixed = join(work, 'mix.wav');
  const voiceInput = cues.length ? ['-f', 'f32le', '-ar', String(sampleRate), '-ch_layout', 'mono',
    '-i', writeVoiceStem(cues, voiceDir, work)] : [];
  const filters = [`[0:a]volume='${duckingExpression(cues)}':eval=frame[music]`];
  if (cues.length) filters.push('[1:a]pan=stereo|c0=c0|c1=c0[voice]');
  if (effects) filters.push(`[${cues.length ? 2 : 1}:a]volume='${duckingExpression(cues, 3)}':eval=frame[effects]`);
  const weights = ['0.60', ...(cues.length ? ['1'] : []), ...(effects ? ['0.72'] : [])];
  const mix = weights.length === 1 ? '[music]anull[mixed]' : `[music]${cues.length ? '[voice]' : ''}${effects ? '[effects]' : ''}` +
    `amix=inputs=${weights.length}:duration=first:normalize=0:weights='${weights.join(' ')}'[mixed]`;
  ffmpeg(['-i', music, ...voiceInput, ...(effects ? ['-i', effects] : []), '-filter_complex', [...filters, mix].join(';'), '-map', '[mixed]',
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
