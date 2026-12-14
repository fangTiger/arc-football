import { mkdtempSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { duration, ffmpeg, fps, height, output, probe, width } from './common.mjs';
import { measureAudio } from './narration.mjs';

const work = mkdtempSync(join(output, '.publish-v2-'));
const master = join(output, 'night-city-v2.mp4');
const encoded = join(work, 'night-city-v2-x.mp4');
const peakAdjusted = join(work, 'peak-adjusted.mp4');
const maxBytes = 180_000_000;
const audioRate = '192k';
// 发布码率的 AAC 会抬高短促冲击音的重建峰值，先限制瞬态再编码。
const releaseLimiter = 'aresample=192000,alimiter=limit=0.59:attack=5:release=45:level=0:latency=1,aresample=48000';
try {
  // 270 秒的 5 Mbps 视频与 192 kbps 音频，给容器和瞬时码率留余量。
  for (const ceiling of ['5000k', '4500k']) {
    ffmpeg(['-i', master, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.2',
      '-preset', 'fast', '-threads', '6', '-pix_fmt', 'yuv420p', '-r', String(fps), '-crf', '20',
      '-maxrate', ceiling, '-bufsize', '8500k', '-g', '120', '-af', releaseLimiter,
      '-c:a', 'aac', '-b:a', audioRate, '-movflags', '+faststart', encoded],
    { timeout: 420_000 });
    if (statSync(encoded).size <= maxBytes) break;
  }
  let result = encoded;
  let measurement = measureAudio(result);
  if (Number(measurement.input_tp) > -1.15) {
    // AAC 重编码可能抬高真峰值。用母版音轨调整增益，保留发布版已压缩的视频。
    const gain = -1.6 - Number(measurement.input_tp);
    ffmpeg(['-i', encoded, '-i', master, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy',
      '-af', `${releaseLimiter},volume=${gain}dB`, '-c:a', 'aac', '-b:a', audioRate, '-movflags', '+faststart', peakAdjusted]);
    result = peakAdjusted;
    measurement = measureAudio(result);
  }
  const peak = Number(measurement.input_tp);
  if (!Number.isFinite(peak) || peak > -1) throw new Error('发布版真峰值超过 −1 dBTP');
  const bytes = statSync(result).size;
  const media = probe(result);
  const video = media.streams.find(stream => stream.codec_type === 'video');
  const audio = media.streams.find(stream => stream.codec_type === 'audio');
  if (bytes > maxBytes || video?.profile !== 'High' || video.codec_name !== 'h264' || video.avg_frame_rate !== fps + '/1' ||
    video.width !== width || video.height !== height || Number(video.nb_frames) !== fps * duration ||
    audio?.codec_name !== 'aac' || Math.abs(Number(media.format.duration) - duration) > 1 / fps) {
    throw new Error('发布版的体积、编码或时长不合规格');
  }
  renameSync(result, join(output, 'night-city-v2-x.mp4'));
  console.log(`发布版通过核验，文件字节数 ${bytes}，响度 ${measurement.input_i} LUFS，真峰值 ${peak} dBTP`);
} finally { rmSync(work, { recursive: true, force: true }); }
