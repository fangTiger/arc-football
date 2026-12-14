import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const output = join(root, 'output/promo');
export const width = 1920;
export const height = 1080;
export const fps = 60;
export const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

export const beatmap = readJson(new URL('./beatmap.json', import.meta.url));
export const beatSeconds = 60 / beatmap.bpm;
export const barSeconds = beatSeconds * beatmap.beatsPerBar;
export const segments = beatmap.segments.map((segment, index, all) => {
  const [start, end] = segment.bars;
  if (start !== (all[index - 1]?.bars[1] ?? 0) || !Number.isInteger(end) || end <= start) {
    throw new Error('小节区间不连续：' + segment.id);
  }
  return { ...segment, start: start * barSeconds, duration: (end - start) * barSeconds };
});
export const duration = segments.at(-1).bars[1] * barSeconds;
export const takeName = (id, take) => id.replace(':', '-') + '-' + take;
export const takeId = value => /^[a-zA-Z0-9_-]+$/.test(value);
export const encodeVideo = ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '4',
  '-pix_fmt', 'yuv420p', '-color_range', 'tv'];

export function ffmpeg(args, { timeout = 180_000, capture = false } = {}) {
  return execFileSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-filter_threads', '2',
    '-filter_complex_threads', '2', ...(capture ? [] : ['-loglevel', 'error']), ...args], {
    timeout, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });
}

export function probe(path) {
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], {
    timeout: 15_000, encoding: 'utf8',
  }));
}

export function parseFlags(args, allowed) {
  const flags = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].slice(2);
    if (!args[i].startsWith('--') || !allowed.includes(key) || !args[i + 1] || args[i + 1].startsWith('--') || Object.hasOwn(flags, key)) {
      throw new Error('无法识别参数：' + args[i]);
    }
    flags[key] = args[i + 1];
  }
  return flags;
}
