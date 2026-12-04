// 截图：headless Chrome（真实 GPU），2x 像素比；node shoot.mjs <输出目录> [视图...]
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('playwright');
const out = process.argv[2], suffix = process.env.SUFFIX || '', only = process.argv.slice(3);
const chrome = homedir() + '/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const SHOTS = [
  ['aerial', 'aerial', 1440, 900], ['harbor', 'harbor', 1440, 900], ['finance', 'finance', 1440, 900],
  ['enter-stadium', 'enter', 1440, 900], ['mobile', 'mobile', 390, 844],
];
for (const [name, view, w, h] of SHOTS) {
  if (only.length && !only.includes(name)) continue;
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 500, hasTouch: w < 500 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('  [console]', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  await page.goto(`http://127.0.0.1:8977/?view=${view}&t=12.5`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/2026-12-04-city-${name}${suffix}.png` });
  console.log(name, JSON.stringify(await page.evaluate(() => window.__stats)));
  await page.close();
}
await browser.close();
