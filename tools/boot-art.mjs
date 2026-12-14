// 传入原图路径，生成 public/ 下的两档首屏插画并更新 index.html 的内联占位。
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const [source] = process.argv.slice(2);
assert.ok(source, '请传入首屏插画原图路径');
const run = promisify(execFile);
const root = new URL('../', import.meta.url);
const index = new URL('index.html', root);
const html = await readFile(index, 'utf8');
const inline = /(#city-boot::before\{[^}]*data:image\/webp;base64,)[A-Za-z0-9+/=]+/;
const placeholderLimit = 984;
assert.match(html, inline, '首页缺少首屏插画的内联占位');

const temp = await mkdtemp(join(tmpdir(), 'city-boot-'));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CITY_E2E_CHROMIUM || undefined });
  const page = await browser.newPage();
  async function encode(width, budget, quality) {
    const resized = join(temp, width + '.png');
    await run('sips', ['-s', 'format', 'png', '-Z', String(width), resolve(source), '--out', resized]);
    const png = await readFile(resized, 'base64');
    return page.evaluate(async ({ png, width, budget, quality }) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + png;
      await image.decode();
      if (image.naturalWidth !== width || image.naturalHeight !== Math.round(width * 9 / 16)) {
        throw new Error('缩放后的插画尺寸与预期不符');
      }
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d').drawImage(image, 0, 0);
      // 当前 Chromium 的 canvas 不提供 AVIF 编码。
      for (let level = quality; level >= 0; level -= 2) {
        const [format, data] = canvas.toDataURL('image/webp', level / 100).split(',');
        if (format !== 'data:image/webp;base64') throw new Error('Chromium 未提供 WebP 编码');
        if (atob(data).length <= budget) return data;
      }
      throw new Error(width + ' 像素宽的 WebP 未达到体积预算');
    }, { png, width, budget, quality });
  }

  const posters = [];
  for (const [width, budget] of [[2560, 350_000], [1440, 150_000]]) {
    const data = Buffer.from(await encode(width, budget, 94), 'base64');
    posters.push({ name: 'city-boot-' + width + '.webp', data });
  }
  const placeholder = await encode(32, placeholderLimit * 3 / 4, 54);
  for (const { name, data } of posters) {
    await writeFile(new URL('public/' + name, root), data);
    console.log('%s %d B', name, data.length);
  }
  await writeFile(index, html.replace(inline, (_, prefix) => prefix + placeholder));
  console.log('内联占位 %d B（base64）', placeholder.length);
} finally {
  try {
    await browser?.close();
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
