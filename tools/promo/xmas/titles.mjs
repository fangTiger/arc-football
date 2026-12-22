// 生成双语字幕图层（透明 PNG）和结尾卡视频（28 号插画缓慢推近，60 帧逐帧渲染）。
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { W, H, takesDir } from './lib.mjs';
import { FPS } from './engine.mjs';

const root = new URL('../../../', import.meta.url).pathname;
const fonts = root + 'src/season/xmas/house/fonts/';
export const titlesDir = takesDir + '../titles/';
mkdirSync(titlesDir, { recursive: true });

export const captions = {
  title: ['Christmas in Night City', '不夜城 · 圣诞'],
  tree: ['Every USDC transfer on Arc lights a bulb on the tree', 'Arc 上每一笔 USDC 转账，都在大树上点亮一盏灯'],
  tunnel: ['A tunnel of lights pulses with the city’s transfers', '灯光隧道随全城的转账流动'],
  fly: ['Take the wheel, then take off', '开车穿过灯光隧道，再一飞冲天'],
  rink: ['Skaters on the ice in the park', '公园的冰场上，有人在溜冰'],
  market: ['A Christmas market in the Market District', '市集区摆起了圣诞木屋市集'],
  house: ['And in the park, a little Christmas House', '公园里，还有一间圣诞小屋'],
  lights: ['Light the tree', '点亮圣诞树'],
  fire: ['Fireside mode', '炉边模式'],
  story: ['A bedtime story from 1823', '睡前读一首 1823 年的圣诞诗'],
  cracker: ['Pull a Christmas cracker', '拉响圣诞拉炮'],
};

const fontFaces = `
@font-face { font-family: Alegreya; src: url('file://${fonts}alegreya-latin-400-normal.woff2'); font-weight: 400; }
@font-face { font-family: Alegreya; src: url('file://${fonts}alegreya-latin-500-normal.woff2'); font-weight: 500; }
@font-face { font-family: Alegreya; src: url('file://${fonts}alegreya-latin-400-italic.woff2'); font-style: italic; }
@font-face { font-family: AlegreyaSC; src: url('file://${fonts}alegreya-sc-latin-500-normal.woff2'); }`;

const captionHtml = ([en, zh], title) => `<!doctype html><html><head><style>${fontFaces}
html, body { margin: 0; width: ${W}px; height: ${H}px; background: transparent; }
.shade { position: absolute; left: 0; bottom: 0; width: 1500px; height: 420px;
  background: radial-gradient(ellipse 70% 80% at 18% 100%, #000000b0, #00000066 45%, #0000 75%); }
.cap { position: absolute; left: 96px; bottom: 92px; color: #fff6e6; text-shadow: 0 2px 14px #0009, 0 0 3px #000a; }
.cap .en { font: italic 400 46px/1.15 Alegreya, Georgia, serif; letter-spacing: .2px; }
.cap .zh { margin-top: 10px; font: 400 28px/1.3 'PingFang SC', sans-serif; letter-spacing: 2px; opacity: .9; }
.cap .rule { width: 64px; height: 2px; margin-bottom: 18px; background: linear-gradient(90deg, #f3c56b, #f3c56b00); }
.title { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; color: #fff8ea;
  text-shadow: 0 4px 30px #000c, 0 0 4px #000a; }
.title .en { font: 500 96px/1 AlegreyaSC, Alegreya, serif; letter-spacing: 6px; }
.title .zh { margin-top: 22px; font: 400 40px/1 'PingFang SC', sans-serif; letter-spacing: 14px; opacity: .92; }
.title .star { color: #f6cf72; font-size: 34px; margin-bottom: 18px; letter-spacing: 0; }
</style></head><body>${title
    ? `<div class="title"><div class="star">✦</div><div class="en">${en}</div><div class="zh">${zh}</div></div>`
    : `<div class="shade"></div><div class="cap"><div class="rule"></div><div class="en">${en}</div><div class="zh">${zh}</div></div>`}</body></html>`;

const endHtml = `<!doctype html><html><head><style>${fontFaces}
html, body { margin: 0; width: ${W}px; height: ${H}px; background: #120d0a; overflow: hidden; }
#glow { position: absolute; inset: -80px; background: url('file://${root}public/stories/28-Christmas-House-1800.webp') center/cover;
  filter: blur(44px) brightness(.38) saturate(1.2); }
#art { position: absolute; left: 50%; top: 40%; width: 1620px; aspect-ratio: 3 / 1; transform: translate(-50%, -50%) scale(var(--zoom));
  background: url('file://${root}public/stories/28-Christmas-House-1800.webp') center/cover; border-radius: 6px;
  box-shadow: 0 30px 80px #000a; }
#text { position: absolute; left: 0; right: 0; top: 74%; text-align: center; color: #fff6e6; opacity: var(--text);
  transform: translateY(calc((1 - var(--text)) * 14px)); }
.en { font: 500 64px/1 AlegreyaSC, Alegreya, serif; letter-spacing: 5px; }
.zh { margin-top: 16px; font: 400 30px/1 'PingFang SC', sans-serif; letter-spacing: 12px; opacity: .9; }
.url { margin-top: 30px; font: 400 30px/1 Alegreya, serif; letter-spacing: 1.5px; color: #f6d48c; opacity: var(--url); }
.arc { margin-top: 14px; font: italic 400 24px/1 Alegreya, serif; letter-spacing: 1px; opacity: calc(var(--url) * .75); }
#fade { position: absolute; inset: 0; background: #000; opacity: var(--black); }
</style></head><body><div id="glow"></div><div id="art"></div>
<div id="text"><div class="en">Christmas is Coming</div><div class="zh">圣诞将至</div>
<div class="url">nightcity.captain-dock.xyz</div><div class="arc">built on Arc</div></div><div id="fade"></div></body></html>`;

const clamp = v => Math.min(1, Math.max(0, v));
const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };

export async function renderTitles(endSeconds) {
  const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    for (const [id, text] of Object.entries(captions)) {
      await page.setContent(captionHtml(text, id === 'title'), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready.then(() => {}));
      await page.screenshot({ path: titlesDir + id + '.png', omitBackground: true });
    }
    // 结尾卡写成本地文件再打开，页面才能读到同目录外的插画。
    writeFileSync(titlesDir + 'endcard.html', endHtml);
    await page.goto('file://' + titlesDir + 'endcard.html', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    await page.waitForTimeout(300);
    const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS),
      '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p', titlesDir + 'endcard.mp4'],
    { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((resolve, reject) => ffmpeg.on('close', code => code ? reject(new Error('结尾卡编码失败')) : resolve()));
    const frames = Math.round(endSeconds * FPS);
    for (let i = 0; i < frames; i++) {
      const t = i / FPS;
      await page.evaluate(vars => { for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v); }, {
        '--zoom': String(1 + .06 * t / endSeconds), '--text': String(smooth((t - .8) / 1.2)),
        '--url': String(smooth((t - 2.2) / 1.2)), '--black': String(smooth((t - (endSeconds - 1.2)) / 1.1)),
      });
      const shot = await page.screenshot({ type: 'jpeg', quality: 94 });
      if (!ffmpeg.stdin.write(shot)) await new Promise(resolve => ffmpeg.stdin.once('drain', resolve));
    }
    ffmpeg.stdin.end();
    await done;
  } finally {
    await browser.close();
  }
}

if (import.meta.url === 'file://' + process.argv[1]) await renderTitles(Number(process.argv[2] ?? 9));
