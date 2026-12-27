// 合成圣诞宣传片：剪辑拍次、交叉淡化、叠双语字幕、配乐，输出 X 发布用 1080p60 成片。
import { execFileSync } from 'node:child_process';
import { takesDir } from './lib.mjs';
import { titlesDir } from './titles.mjs';

const root = new URL('../../../', import.meta.url).pathname;
const out = takesDir + '../';
const XF = .5;
// [拍次文件, 入点, 时长, 字幕, 字幕起点（相对本段）, 字幕时长, 进入本段的转场]
const edit = [
  ['pano-3', 0, 8, 'title', 1.2, 5.4],
  ['descend-3', 0, 7.5],
  ['tree-3', 0, 7, 'tree', .4, 5.8],
  ['roam-1', 0, 11.5, 'tunnel', .5, 4.3, null, ['fly', 5.6, 4.6]],
  ['rink-3', 0, 6.5, 'rink', .5, 5.4],
  ['market-3', 0, 7, 'market', .6, 5.4],
  ['house-3', 0, 6.5, 'house', .6, 5.2],
  ['house-tree-2', 0, 6.5, 'lights', 1.6, 4.4, 'fadeblack'],
  ['house-fire-2', 0, 7, 'fire', 1.8, 4.6],
  ['house-story-2', .2, 6.8, 'story', 1.1, 5],
  ['house-cracker-2', .9, 5.9, 'cracker', .6, 4.6],
  ['finale-3', 0, 7.5],
  [titlesDir + 'endcard', 0, 9, null, 0, 0, 'fadeblack'],
];

const inputs = [], filters = [];
let starts = [], t = 0;
edit.forEach(([file, from, length], i) => {
  inputs.push('-i', (file.startsWith('/') ? file : takesDir + file) + '.mp4');
  filters.push(`[${i}:v]trim=start=${from}:duration=${length},setpts=PTS-STARTPTS,fps=60,format=yuv420p[v${i}]`);
  starts.push(i ? t - XF : 0);
  t = (i ? t - XF : 0) + length;
});
const total = t;
let chain = 'v0';
for (let i = 1; i < edit.length; i++) {
  const offset = starts[i].toFixed(3);
  filters.push(`[${chain}][v${i}]xfade=transition=${edit[i][6] ?? 'fade'}:duration=${XF}:offset=${offset}[x${i}]`);
  chain = 'x' + i;
}
// 字幕：透明 PNG 循环成片段，alpha 淡入淡出后按时间叠加。
let caption = 0;
const cues = edit.flatMap(([, , , id, at, length, , extra], i) => [id && [id, at, length, i], extra && [...extra, i]].filter(Boolean));
cues.forEach(([id, at, length, i]) => {
  const index = edit.length + caption;
  inputs.push('-loop', '1', '-framerate', '60', '-t', String(length), '-i', titlesDir + id + '.png');
  const begin = (starts[i] + at).toFixed(3);
  filters.push(`[${index}:v]format=rgba,fade=t=in:st=0:d=0.45:alpha=1,fade=t=out:st=${(length - .5).toFixed(2)}:d=0.5:alpha=1,setpts=PTS-STARTPTS+${begin}/TB[c${caption}]`);
  filters.push(`[${chain}][c${caption}]overlay=eof_action=pass:format=auto[o${caption}]`);
  chain = 'o' + caption;
  caption++;
});
// 配乐：经典《Jingle Bells》（美国空军中部军乐团录音，公有领域），让乐曲结尾落在结尾卡上。
const musicEnd = 118.8, musicStart = Math.max(0, musicEnd + 1 - total);
const music = edit.length + caption;
inputs.push('-ss', musicStart.toFixed(3), '-t', total.toFixed(3), '-i', root + 'public/audio/xmas/jingle-bells.m4a');
filters.push(`[${music}:a]afade=t=in:st=0:d=1.2,afade=t=out:st=${(total - 1.2).toFixed(2)}:d=1.2,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]`);

const file = out + 'night-city-xmas-x.mp4';
console.log('成片时长', total.toFixed(2), '秒；配乐入点', musicStart.toFixed(2), '秒；字幕', caption, '条');
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'),
  '-map', `[${chain}]`, '-map', '[a]', '-t', total.toFixed(3), '-r', '60',
  '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '20', '-maxrate', '16M', '-bufsize', '32M', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', file], { stdio: 'inherit' });
console.log('输出', file);
// 封面取自不带字幕的漫游拍次：车穿过灯光隧道。
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '2.2', '-i', takesDir + 'roam-1.mp4', '-frames:v', '1', '-q:v', '2', out + 'night-city-xmas-cover.jpg']);
