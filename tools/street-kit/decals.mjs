// 画街道贴花图集：井盖、雨水篦、沥青补丁、油渍、落叶纸屑和海报。4×4 格，每格 256 像素。
// 用法：node decals.mjs 字体目录 输出目录
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const [fonts, out] = process.argv.slice(2);
const font = async name => 'data:font/otf;base64,' + (await readFile(`${fonts}/${name}`)).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(`<style>@font-face{font-family:cn;src:url(${await font('NotoSansSC-Bold.otf')})}@font-face{font-family:en;src:url(${await font('BarlowCondensed-SemiBold.ttf')})}</style><p style="font-family:cn">字</p><p style="font-family:en">a</p>`);
const data = await page.evaluate(async () => {
  await document.fonts.ready;
  let seed = 11;
  const rnd = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (seed / 2147483647) * (a - b); };
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), g = canvas.getContext('2d'), N = 256, TAU = Math.PI * 2;
  const cell = (i, draw) => { g.save(); g.beginPath(); g.rect(i % 4 * N + 1, Math.floor(i / 4) * N + 1, N - 2, N - 2); g.clip(); g.translate(i % 4 * N + N / 2, Math.floor(i / 4) * N + N / 2); draw(); g.restore(); };
  const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const blob = (r, wobble, color) => { g.fillStyle = color; g.beginPath(); const p = rnd(9); for (let k = 0; k <= 60; k++) { const a = k / 60 * TAU, d = r * (1 + wobble * (Math.sin(a * 3 + p) * .5 + Math.sin(a * 5 + p * 2) * .3 + Math.sin(a * 9 + p) * .2)); g.lineTo(Math.cos(a) * d, Math.sin(a) * d * .82); } g.fill(); };
  const speck = (count, r, color, size) => { g.fillStyle = color; for (let k = 0; k < count; k++) { const a = rnd(TAU), d = r * Math.sqrt(rnd()); g.fillRect(Math.cos(a) * d, Math.sin(a) * d, rnd(size, 1), rnd(size, 1)); } };

  cell(0, () => { // 井盖
    disc(0, 0, 122, '#3b3936'); disc(0, 0, 112, '#191817'); disc(0, 0, 106, '#55514b');
    g.strokeStyle = '#2a2826'; g.lineWidth = 5;
    for (const r of [88, 30]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
    g.save(); g.beginPath(); g.arc(0, 0, 85, 0, TAU); g.arc(0, 0, 33, 0, TAU, true); g.clip();
    for (let x = -90; x < 90; x += 17) for (let y = -90; y < 90; y += 17) { g.fillStyle = '#777168'; g.fillRect(x, y, 10, 10); g.fillStyle = '#34312e'; g.fillRect(x, y + 10, 11, 3); }
    g.restore();
    for (const x of [-60, 60]) disc(x, 0, 7, '#0c0b0b');
    speck(260, 104, '#1b1a1955', 5); speck(120, 104, '#7a503055', 6);
  });
  cell(1, () => { // 雨水篦
    g.fillStyle = '#4a4742'; g.fillRect(-122, -66, 244, 132); g.fillStyle = '#0b0b0b';
    for (let k = 0; k < 12; k++) g.fillRect(-110 + k * 18.6, -54, 10, 108);
    g.fillStyle = '#5d5850'; g.fillRect(-114, -5, 228, 10); speck(130, 110, '#6b472c66', 6);
  });
  cell(2, () => { // 沥青补丁
    g.fillStyle = '#141416e8'; g.beginPath(); g.moveTo(-112, -90); g.lineTo(104, -96); g.lineTo(112, 84); g.lineTo(-20, 92); g.lineTo(-24, 74); g.lineTo(-108, 78); g.fill();
    g.strokeStyle = '#060606'; g.lineWidth = 7; g.stroke(); speck(900, 105, '#3a393a88', 3); speck(500, 105, '#05050577', 3);
  });
  cell(3, () => { for (const [r, a] of [[112, '22'], [88, '33'], [58, '55'], [28, '66']]) blob(r, .3, '#050506' + a); speck(26, 118, '#05050688', 9); });
  cell(4, () => { // 落叶
    for (let k = 0; k < 34; k++) { g.save(); g.translate(rnd(108, -108), rnd(108, -108)); g.rotate(rnd(TAU)); const l = rnd(13, 7); g.fillStyle = ['#7a5a26', '#5c3f1c', '#8d6c2c', '#4a4a22', '#6e3d1b'][Math.floor(rnd(5))]; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * .7, l, 0); g.quadraticCurveTo(0, l * .7, -l, 0); g.fill(); g.strokeStyle = '#2b1f10'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l * 1.3, 0); g.lineTo(l, 0); g.stroke(); g.restore(); }
  });
  cell(5, () => { // 旧报纸和纸屑
    for (const [x, y, w, h, a] of [[-30, -20, 104, 74, .3], [66, 62, 38, 30, -.6], [-72, 74, 30, 22, 1.1], [72, -72, 26, 34, .2]]) {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#a49f92'; g.beginPath(); g.moveTo(-w / 2, -h / 2 + 5); g.lineTo(w / 2 - 6, -h / 2); g.lineTo(w / 2, h / 2 - 4); g.lineTo(-w / 2 + 4, h / 2); g.fill();
      g.fillStyle = '#4c4943'; if (w > 60) { g.fillRect(-w / 2 + 9, -h / 2 + 11, w - 22, 9); for (let r = 0; r < 6; r++) for (const c of [0, 1, 2]) g.fillRect(-w / 2 + 9 + c * 29, -h / 2 + 27 + r * 6, 24, 2); }
      g.restore(); }
  });
  cell(6, () => { // 裂缝
    g.strokeStyle = '#050505cc'; g.lineCap = 'round';
    const run = (x, y, a, n, w) => { for (let k = 0; k < n; k++) { const nx = x + Math.cos(a) * 11, ny = y + Math.sin(a) * 11; g.lineWidth = w * (1 - k / n) + .6; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += rnd(.55, -.55); if (rnd() < .16 && n > 8) run(x, y, a + rnd(1.1, -1.1), Math.floor(n * .4), w * .6); } };
    run(-112, -30, .2, 21, 4); run(-20, -14, 1.3, 9, 3);
  });
  cell(7, () => { for (let k = 0; k < 46; k++) { g.save(); g.translate(rnd(110, -110), rnd(110, -110)); g.scale(1, rnd(1, .6)); disc(0, 0, rnd(6, 2), '#0c0b0b' + ['66', '88', 'aa'][Math.floor(rnd(3))]); g.restore(); } blob(70, .4, '#09090a2c'); });

  // 海报：自拟文字，竖版 180×246
  const poster = (i, paper, draw) => cell(i, () => {
    g.fillStyle = paper; g.fillRect(-90, -123, 180, 246); draw();
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; // 撕角
    g.beginPath(); g.moveTo(90, -123); g.lineTo(90 - rnd(46, 14), -123); g.lineTo(78, -112); g.lineTo(90, -123 + rnd(50, 16)); g.fill();
    g.beginPath(); g.moveTo(-90, 123); g.lineTo(-90 + rnd(38, 8), 123); g.lineTo(-90, 123 - rnd(30, 8)); g.fill();
    g.globalCompositeOperation = 'source-over'; speck(150, 120, '#1a141033', 7);
    for (let k = 0; k < 7; k++) { g.fillStyle = '#0d0a0818'; g.fillRect(rnd(80, -90), -123, rnd(9, 2), 246); }
  });
  const say = (text, size, x, y, color, face = 'cn') => { g.fillStyle = color; g.font = `${size}px ${face}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y); };
  poster(8, '#b8321f', () => { disc(0, -22, 62, '#e3b04b'); say('夜场', 56, 0, -20, '#7c1a12'); say('LATE SHOW', 34, 0, 72, '#f0dcae', 'en'); say('每晚九点', 17, 0, 101, '#f0dcae'); });
  poster(9, '#1c3a4a', () => { for (let k = 0; k < 6; k++) { g.strokeStyle = '#d98d3a'; g.lineWidth = 7; g.beginPath(); g.arc(0, 40, 22 + k * 15, Math.PI, TAU); g.stroke(); } say('夜航', 54, 0, 76, '#e9dfc7'); say('NIGHT FERRY', 26, 0, 108, '#e9dfc7', 'en'); });
  poster(10, '#d8cfb8', () => { g.fillStyle = '#23211e'; g.fillRect(-78, -110, 156, 92); say('招租', 58, 0, -64, '#e6c23c'); say('SHOP TO LET', 32, 0, 10, '#23211e', 'en'); for (let k = 0; k < 4; k++) { g.fillStyle = '#6a645a'; g.fillRect(-70, 38 + k * 15, 140 - (k % 2) * 34, 4); } });
  poster(11, '#e2a83a', () => { g.fillStyle = '#28201a'; for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(0, -10); const a = k / 7 * TAU; g.lineTo(Math.cos(a) * 170, Math.sin(a) * 170 - 10); g.lineTo(Math.cos(a + .42) * 170, Math.sin(a + .42) * 170 - 10); g.fill(); } disc(0, -10, 50, '#c2341f'); say('拳赛', 38, 0, -10, '#f3e4c0'); g.fillStyle = '#28201a'; g.fillRect(-90, 74, 180, 49); say('FIGHT NIGHT', 32, 0, 98, '#f3e4c0', 'en'); });
  poster(12, '#efe9dc', () => { g.fillStyle = '#c23a63'; g.fillRect(-90, -123, 180, 140); disc(-24, -40, 40, '#efe9dc'); disc(-4, -52, 36, '#c23a63'); say('月色舞厅', 32, 0, 50, '#2b2430'); say('MOON BALLROOM', 25, 0, 86, '#2b2430', 'en'); });
  poster(13, '#4c6b4a', () => { g.fillStyle = '#e8dfc4'; g.fillRect(-72, -104, 144, 110); g.fillStyle = '#4c6b4a'; for (let k = 0; k < 5; k++) g.fillRect(-60 + k * 26, -20 - k * 15, 16, 20 + k * 15); say('夜市', 48, 0, 44, '#e8dfc4'); say('STREET MARKET', 26, 0, 92, '#e8dfc4', 'en'); });
  cell(14, () => { // 喷漆涂鸦：抽象线条
    g.lineCap = g.lineJoin = 'round';
    for (const [color, width] of [['#0d0d10d0', 25], ['#3fb6b0d8', 15], ['#e8e2d6b0', 4]]) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(-98, 36); g.bezierCurveTo(-90, -80, -30, -78, -46, 22); g.bezierCurveTo(-52, 66, 6, 40, 4, -44); g.bezierCurveTo(8, 60, 50, 60, 48, -40); g.bezierCurveTo(60, 20, 84, 44, 106, -20); g.stroke(); }
    for (const x of [-46, 8, 60]) { g.fillStyle = '#3fb6b0aa'; g.fillRect(x, 34, 3, rnd(54, 22)); }
  });
  cell(15, () => { for (let k = 0; k < 9; k++) { g.save(); g.translate(rnd(70, -70), rnd(74, -74)); g.rotate(rnd(.16, -.16)); g.fillStyle = ['#c9c2b0', '#b9b7ae', '#c8b06a', '#a9b7b8'][k % 4]; g.fillRect(-31, -41, 62, 82); g.fillStyle = '#3a3733'; g.fillRect(-23, -32, 46, 8); for (let r = 0; r < 6; r++) g.fillRect(-23, -16 + r * 8, 46 - (r % 3) * 8, 2.4); g.restore(); } });
  return canvas.toDataURL('image/webp', .86);
});
await browser.close();
const file = Buffer.from(data.split(',')[1], 'base64');
await writeFile(`${out}/decals.webp`, file);
console.log('decals.webp', Math.round(file.length / 1024), 'KB');
