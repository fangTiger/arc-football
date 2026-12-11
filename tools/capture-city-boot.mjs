// 在仓库根目录执行 npm run build，然后运行 node tools/capture-city-boot.mjs。
// 脚本启动回环地址的 Vite preview，截取默认城市总览，并同时更新 WebP 和 index.html 内联占位。
// 已装浏览器以 npx playwright install chromium 配置，或用 CITY_E2E_CHROMIUM 指定可执行文件。
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';

const root = new URL('../', import.meta.url);
const viewport = { width: 1440, height: 810 };
const server = await preview({
  root: fileURLToPath(root),
  configFile: false,
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
});
let browser;
try {
  const base = 'http://127.0.0.1:' + server.httpServer.address().port;
  const args = ['--enable-gpu', '--ignore-gpu-blocklist'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  browser = await chromium.launch({
    executablePath: process.env.CITY_E2E_CHROMIUM || chromium.executablePath(),
    args,
  });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === base && !url.pathname.startsWith('/api/')) return route.continue();
    return route.abort();
  });
  await page.goto(base + '/?place=map&capture&lang=en', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: 'body > :not(#gl) { visibility: hidden !important; }' });
  await page.waitForFunction(() => {
    const state = window.__debug?.place?.();
    return state?.current === 'map' && !state.transition && state.render.calls > 0;
  });
  const png = await page.screenshot();
  const { poster, placeholder } = await page.evaluate(async ({ png, viewport }) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const canvas = document.createElement('canvas');
    function draw(width) {
      canvas.width = width;
      canvas.height = Math.round(width * viewport.height / viewport.width);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    }
    const encode = quality => canvas.toDataURL('image/webp', quality).split(',')[1];
    draw(viewport.width);
    let poster;
    for (let quality = .88; quality >= .38; quality -= .04) {
      const encoded = encode(quality);
      if (Math.floor(encoded.length * 3 / 4) <= 120_000) {
        poster = encoded;
        break;
      }
    }
    draw(32);
    return { poster, placeholder: encode(.45) };
  }, { png: png.toString('base64'), viewport });
  assert.ok(poster, '海报编码未达到 120 kB 预算');
  const webp = Buffer.from(poster, 'base64');
  assert.equal(webp.toString('ascii', 8, 12), 'WEBP', '浏览器须支持 WebP 编码');
  const index = new URL('index.html', root);
  const html = await readFile(index, 'utf8');
  const inline = /(?<=data:image\/webp;base64,)[A-Za-z0-9+/=]+/;
  assert.match(html, inline, '首页缺少海报的内联占位');
  await writeFile(new URL('public/city-boot.webp', root), webp);
  await writeFile(index, html.replace(inline, placeholder));
  console.log('海报 %d B，内联占位 %d B（base64）', webp.length, placeholder.length);
} finally {
  await browser?.close();
  await server.close();
}
