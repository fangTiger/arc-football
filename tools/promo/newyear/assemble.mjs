// 合成跨年短片：按片内时间拼接镜头、叠双语字卡与倒数数字、配乐和音效，输出 X 发布用 1080p60。
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { H, W } from '../xmas/lib.mjs';
import { MIDNIGHT, shots } from './shots.mjs';
import { renderSound } from './sound.mjs';

const root = new URL('../../../', import.meta.url).pathname, out = root + 'output/promo/newyear/';
const fonts = root + 'src/season/xmas/house/fonts/', cards = out + 'titles/';
mkdirSync(cards, { recursive: true });
const TOTAL = 22.4;

const page = body => `<!doctype html><style>
@font-face { font-family: Alegreya; src: url('file://${fonts}alegreya-latin-500-normal.woff2'); }
@font-face { font-family: AlegreyaSC; src: url('file://${fonts}alegreya-sc-latin-500-normal.woff2'); }
html, body { margin: 0; width: ${W}px; height: ${H}px; background: transparent; color: #fff6e6; text-align: center; }
div { text-shadow: 0 3px 26px #000d, 0 0 5px #000a; }
.zh { font-family: 'PingFang SC', sans-serif; }
.box { position: absolute; left: 0; right: 0; }</style>${body}`;
const card = (top, en, size, zh, zhSize, extra = '') => page(`<div class="box" style="top:${top}px">
  <div style="font:500 ${size}px/1 AlegreyaSC;letter-spacing:${size / 16}px">${en}</div>
  <div class="zh" style="margin-top:${zhSize * .7}px;font-size:${zhSize}px;letter-spacing:${zhSize * .32}px">${zh}</div>${extra}</div>`);
const url = `<div style="margin-top:36px;font:500 32px/1 Alegreya;letter-spacing:1.5px;color:#f6d48c">nightcity.captain-dock.xyz</div>
  <div style="margin-top:14px;font:500 24px/1 Alegreya;letter-spacing:1px;opacity:.8">built on Arc</div>`;
// [文件名, 页面, 起点, 终点, 淡入, 淡出]
const layers = [
  ['title', card(96, 'New Year’s Eve in Night City', 84, '不夜城 · 跨年夜', 38), .5, 3.3, .5, .4],
  // 全景段叠大数字；钟楼段由表盘自己倒数。
  ...[10, 9, 8, 7].map((v, i) => ['n' + v, page(`<div class="box" style="bottom:90px;font:500 150px/1 Alegreya">${v}</div>`), i, Math.min(i + 1, 3.5), .08, .2]),
  ['happy', card(800, 'Happy New Year', 104, '新年快乐', 44), 10.3, 14.2, .35, .5],
  ['end', card(640, '2027', 190, '不夜城祝你新年快乐', 36, url), 17.9, TOTAL, .6, 0],
];

const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files'] });
try {
  const tab = await browser.newPage({ viewport: { width: W, height: H } });
  await tab.goto('file://' + root + 'index.html', { waitUntil: 'commit' });
  for (const [name, html] of layers) {
    await tab.setContent(html, { waitUntil: 'load' });
    await tab.evaluate(() => document.fonts.ready.then(() => {}));
    await tab.screenshot({ path: cards + name + '.png', omitBackground: true });
  }
} finally { await browser.close(); }
renderSound(out + 'sound.wav', TOTAL);

const inputs = [], filters = [], order = ['city', 'clock', 'sea', 'tree', 'finale'];
order.forEach((id, i) => {
  inputs.push('-i', out + 'takes/' + id + '.mp4');
  filters.push(`[${i}:v]setpts=PTS-STARTPTS,fps=60,format=yuv420p,settb=1/60[v${i}]`);
});
// 相邻镜头在时间表里重叠，转场后片内时间仍与倒数一致。
let chain = 'v0';
order.slice(1).forEach((id, i) => {
  const start = shots[id].from, length = shots[order[i]].to - start;
  filters.push(`[${chain}][v${i + 1}]xfade=transition=fade:duration=${length.toFixed(3)}:offset=${start.toFixed(3)}[x${i}]`);
  chain = 'x' + i;
});
layers.forEach(([name, , from, to, fadeIn, fadeOut], i) => {
  const length = to - from, index = order.length + i;
  inputs.push('-loop', '1', '-framerate', '60', '-t', length.toFixed(3), '-i', cards + name + '.png');
  filters.push(`[${index}:v]format=rgba,fade=t=in:st=0:d=${fadeIn}:alpha=1${fadeOut ? `,fade=t=out:st=${(length - fadeOut).toFixed(3)}:d=${fadeOut}:alpha=1` : ''},setpts=PTS-STARTPTS+${from}/TB[c${i}]`);
  filters.push(`[${chain}][c${i}]overlay=eof_action=pass:format=auto[o${i}]`);
  chain = 'o' + i;
});
filters.push(`[${chain}]fade=t=out:st=${TOTAL - .8}:d=0.8[v]`);
const sound = order.length + layers.length;
// 《友谊地久天长》（美国海军军乐团，公有领域）从零点进入。
inputs.push('-i', out + 'sound.wav', '-i', root + 'public/audio/xmas/auld-lang-syne.mp3');
filters.push(`[${sound + 1}:a]aresample=48000,atrim=0:${TOTAL - MIDNIGHT},afade=t=in:st=0:d=0.4,volume=1.1,adelay=${MIDNIGHT * 1000}|${MIDNIGHT * 1000}[m]`);
filters.push(`[${sound}:a][m]amix=inputs=2:normalize=0:duration=first,afade=t=out:st=${TOTAL - 1.6}:d=1.6,loudnorm=I=-14:TP=-1.5:LRA=14,aresample=48000[a]`);
const file = out + 'night-city-newyear-x.mp4';
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[v]', '-map', '[a]',
  '-t', String(TOTAL), '-r', '60', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '19', '-maxrate', '20M', '-bufsize', '40M', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', file], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '11.6', '-i', file, '-frames:v', '1', '-q:v', '2', out + 'night-city-newyear-cover.jpg']);
console.log('输出', file);
