// 用法：传入包含编号源 PNG 的目录。需要 macOS 的 sips 和 Playwright Chromium。
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

if (!process.argv[2]) throw new Error('请传入 Arc City Stories 原始 PNG 所在目录');
const source = resolve(process.argv[2]);
const images = (await readdir(source, { withFileTypes: true }))
  .filter(entry => entry.isFile() && /^\d{2}-.+\.png$/.test(entry.name))
  .map(entry => entry.name)
  .sort();
if (!images.length) throw new Error('目录中没有编号的源 PNG：' + source);
const output = fileURLToPath(new URL('../public/stories/', import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), 'arc-story-art-'));
const sizes = [[720, 60_000], [1800, 250_000]];
const files = [];
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  for (const image of images) {
    const file = image.slice(0, -4);
    for (const [width, limit] of sizes) {
      const resized = join(temporary, 'resized.png');
      execFileSync('sips', ['--resampleWidth', String(width), join(source, image), '--out', resized]);
      const png = (await readFile(resized)).toString('base64');
      const { data, bytes, quality } = await page.evaluate(async ({ png, width, limit }) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + png;
        await image.decode();
        if (image.width !== width || image.height !== width / 3) throw new Error('素材应为 3:1');
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext('2d', { alpha: false }).drawImage(image, 0, 0);
        const encode = quality => new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality / 100));
        let low = 1, high = 94;
        let best, quality;
        while (low <= high) {
          const candidate = Math.ceil((low + high) / 2);
          const encoded = await encode(candidate);
          if (encoded?.type !== 'image/webp') throw new Error('Chromium 无法编码 WebP');
          if (encoded.size <= limit) {
            best = encoded;
            quality = candidate;
            low = candidate + 1;
          } else high = candidate - 1;
        }
        if (!best) throw new Error('WebP 无法压缩至指定体积');
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(best);
        });
        return { data, bytes: best.size, quality };
      }, { png, width, limit });
      const filename = file + '-' + width + '.webp';
      await writeFile(join(temporary, filename), Buffer.from(data, 'base64'));
      files.push(filename);
      console.log(filename, bytes + ' 字节，质量 ' + quality);
    }
  }
  await mkdir(output, { recursive: true });
  for (const filename of files) await copyFile(join(temporary, filename), join(output, filename));
} finally {
  try { await browser?.close(); } finally { await rm(temporary, { recursive: true, force: true }); }
}
