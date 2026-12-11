import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const publicDir = new URL('../public/', import.meta.url);
const svg = await readFile(new URL('favicon.svg', publicDir));
const size = 180;
const browser = await chromium.launch({ args: ['--js-flags=--max-old-space-size=4096'], timeout: 15_000 });
try {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(15_000);
  // 直接加载原始 SVG，保留圆角外的透明像素。
  await page.setContent(`<body style="margin:0"><img alt="" width="${size}" height="${size}" src="data:image/svg+xml;base64,${svg.toString('base64')}"></body>`);
  const icon = page.locator('img');
  await icon.evaluate(image => image.decode());
  await icon.screenshot({
    path: fileURLToPath(new URL('apple-touch-icon.png', publicDir)),
    omitBackground: true,
  });
} finally {
  await browser.close();
}
