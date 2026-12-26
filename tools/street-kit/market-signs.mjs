// 夜市摊位的灯箱字：四行，每行一种摊。用法：node market-signs.mjs 字体目录 输出.png
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [fonts, out] = process.argv.slice(2);
const font = (await readFile(fonts + '/NotoSansSC-Bold.otf')).toString('base64');
const rows = [['鲜果', 'FRUIT', '#fff3dc', '#b3241d'], ['点心', 'DIM SUM', '#5a1410', '#f6d9a4'], ['烧烤', 'GRILL', '#ffd27a', '#2a1510'], ['糖水', 'DESSERT', '#f3fffb', '#137a78']];
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
await page.setContent(`<style>@font-face{font-family:S;src:url(data:font/otf;base64,${font})}body{margin:0}
  div{width:1024px;height:192px;display:flex;align-items:center;justify-content:center;gap:42px;font-family:S;box-sizing:border-box;border:7px solid}
  b{font-size:128px;letter-spacing:14px}i{font:700 62px S;letter-spacing:5px}</style>
  ${rows.map(([zh, en, ink, ground]) => `<div style="color:${ink};background:${ground};border-color:${ink}"><b>${zh}</b><i>${en}</i></div>`).join('')}`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out });
await browser.close();
