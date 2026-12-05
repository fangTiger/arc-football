// 截图：headless Chrome（真实 GPU），2x 像素比（手机 3x）；node shoot.mjs <输出目录> [视图...]
// v7：SS=2 时超采样——按 SS 倍像素比渲染（&pr=），再用 Lanczos 缩回目标尺寸；EXTRA= 追加 URL 参数
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('playwright');
const out = process.argv[2], suffix = process.env.SUFFIX || '', only = process.argv.slice(3), SS = Number(process.env.SS || 1), EXTRA = process.env.EXTRA || '';
const chrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
// v5：view 一栏可以带额外参数（如 hero&sky=B）；hero-A / hero-B 是主图的两套天空
const SHOTS = [
  ['hero-A', 'hero&sky=A', 1440, 900], ['hero-B', 'hero&sky=B', 1440, 900],
  ['aerial', 'aerial', 1440, 900], ['harbor', 'harbor', 1440, 900], ['finance', 'finance', 1440, 900],
  ['enter-stadium', 'enter', 1440, 900], ['mobile', 'mobile', 390, 844], ['panorama', 'panorama', 1600, 640],
];
for (const [name, view, w, h] of SHOTS) {
  if (only.length && !only.includes(name)) continue;
  const base = w < 500 ? 3 : 2, dsf = base * SS;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: w < 500, hasTouch: w < 500 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('  [console]', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  await page.goto(`http://127.0.0.1:8977/?view=${view}&t=12.5${SS > 1 ? '&pr=' + dsf : ''}${EXTRA}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
  await page.waitForTimeout(800);
  const file = `${out}/2026-12-04-city-${name}${suffix}.png`;
  await page.screenshot({ path: file });
  if (SS > 1) execFileSync('python3', ['-c', `from PIL import Image; im = Image.open('${file}'); im.resize((${w * base}, ${h * base}), Image.LANCZOS).save('${file}')`]);
  console.log(name, JSON.stringify(await page.evaluate(() => window.__stats)));
  await page.close();
}
await browser.close();
