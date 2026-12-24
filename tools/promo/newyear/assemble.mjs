// 合成跨年短片：按片内时间拼接镜头、叠双语字卡与倒数数字、配乐和音效，输出 X 发布用 1080p60。
// 全片 43 秒：倒数 10 秒，零点后 33 秒逐级加密，第 32.5 秒总爆发，第 37.3 秒天幕亮起 2027。
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { H, W } from '../xmas/lib.mjs';
import { MIDNIGHT, shots } from './shots.mjs';
import { renderSound } from './sound.mjs';

const root = new URL('../../../', import.meta.url).pathname, out = root + 'output/promo/newyear/';
const fonts = root + 'src/season/xmas/house/fonts/', cards = out + 'titles/';
mkdirSync(cards, { recursive: true });
const TOTAL = 43;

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
  ['happy', card(800, 'Happy New Year', 104, '新年快乐', 44), 10.3, 14.9, .35, .5],
  ['end', card(800, 'Happy New Year from Night City', 58, '不夜城祝你新年快乐', 34, url), 38.4, TOTAL, .6, 0],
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

const inputs = [], filters = [], order = Object.keys(shots);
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
// 取第一段前两句，在换气处接副歌末两句，正好带上原曲的停顿和收尾长和弦；接点改动时要同步 fireworks.mjs 的 beats。
filters.push(`[${sound + 1}:a]aresample=48000,asplit[m0][m1]`, '[m0]atrim=0.3:14.44,asetpts=PTS-STARTPTS[p0]', '[m1]atrim=42.96:60.6,asetpts=PTS-STARTPTS[p1]',
  `[p0][p1]acrossfade=d=0.08:c1=tri:c2=tri,volume='if(lt(t,21),1.1,1.75)':eval=frame,adelay=${MIDNIGHT * 1000}|${MIDNIGHT * 1000}[m]`);
filters.push(`[${sound}:a][m]amix=inputs=2:normalize=0:duration=first,afade=t=out:st=${TOTAL - 1.6}:d=1.6[mix]`);
// 先量整段响度再给固定增益，保住倒数、停顿和总爆发之间的强弱差。
const audioOnly = ['-i', out + 'sound.wav', '-i', root + 'public/audio/xmas/auld-lang-syne.mp3'];
const audioGraph = filters.slice(-5).join(';').replaceAll(`[${sound + 1}:a]`, '[1:a]').replaceAll(`[${sound}:a]`, '[0:a]');
const probe = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...audioOnly, '-filter_complex', audioGraph + ';[mix]ebur128[e]', '-map', '[e]', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
const loudness = Number(probe.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)/)[1]);
filters.push(`[mix]volume=${(-14 - loudness).toFixed(2)}dB,alimiter=limit=0.8:attack=3:release=80:level=0,aresample=48000[a]`);
console.log('混音原始响度', loudness);
const file = out + 'night-city-newyear-x.mp4';
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[v]', '-map', '[a]',
  '-t', String(TOTAL), '-r', '60', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '19', '-maxrate', '20M', '-bufsize', '40M', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', file], { stdio: 'inherit' });
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '34.2', '-i', file, '-frames:v', '1', '-q:v', '2', out + 'night-city-newyear-cover.jpg']);
console.log('输出', file);
