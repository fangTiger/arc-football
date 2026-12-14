// 在仓库根目录构建后运行本脚本。可用 OG_IMAGE_BASE_URL 指向运行中的预览。
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';

const root = new URL('../', import.meta.url);
const viewport = { width: 1200, height: 630 };
const external = process.env.OG_IMAGE_BASE_URL;
const server = external ? null : await preview({
  root: fileURLToPath(root),
  configFile: false,
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
let browser;
try {
  const url = new URL('/?place=map&capture&lang=en',
    external || 'http://127.0.0.1:' + server.httpServer.address().port);
  const args = ['--enable-gpu', '--ignore-gpu-blocklist'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  browser = await chromium.launch({ executablePath: process.env.CITY_E2E_CHROMIUM || undefined, args });
  const page = await browser.newPage({
    viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  await page.addInitScript(() => {
    // 沿用验收的静止总览机位，天气效果和实时请求不会影响构图。
    window.__cityE2E = {};
    localStorage.setItem('arc-city-weather', '0');
    localStorage.setItem('arc-city-guide-seen', 'seen');
  });
  await page.route('**/*', route => {
    const request = new URL(route.request().url());
    if (request.origin === url.origin && !request.pathname.startsWith('/api/')) return route.continue();
    return route.abort();
  });
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: 'body > :not(#gl) { visibility: hidden !important; }' });
  await page.waitForFunction(() => {
    const state = window.__debug?.place?.();
    return state?.current === 'map' && !state.transition && state.render.calls > 0 &&
      document.getElementById('city-boot').dataset.phase === 'ready';
  });
  // 从固定总览机位略向海湾转动、降低视角，保留体育场、金融区和跨海桥。
  await page.mouse.move(600, 315);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(638, 276);
  await page.mouse.up({ button: 'right' });
  await page.mouse.move(600, 315);
  await page.mouse.wheel(0, -150);
  await page.mouse.move(0, 0);
  await page.waitForFunction(async () => {
    const camera = () => window.__debug.place().camera;
    const start = camera();
    await new Promise(resolve => requestAnimationFrame(resolve));
    const end = camera();
    return end[1] < 900 && Math.hypot(...end.map((value, i) => value - start[i])) < 0.05;
  });
  const capture = quality => page.screenshot({ type: 'jpeg', quality, animations: 'disabled' });
  let quality = 86;
  let jpeg = await capture(quality);
  while (jpeg.length > 250_000 && quality > 82) {
    quality -= 2;
    jpeg = await capture(quality);
  }
  assert.ok(jpeg.length <= 250_000, '链接预览图超过 250 kB');
  await writeFile(new URL('public/og-image.jpg', root), jpeg);
  console.log('链接预览图 %d×%d，JPEG 质量 %d，%d B', viewport.width, viewport.height, quality, jpeg.length);
} finally {
  try { await browser?.close(); } finally { await server?.close(); }
}
