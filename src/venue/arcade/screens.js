import { LinearFilter, NearestFilter } from 'three';
import { canvasTexture } from '../scene-kit.js';

function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function type(ctx, value, x, y, size, color, maxWidth = 440) {
  ctx.fillStyle = color;
  ctx.font = '800 ' + size + 'px ui-monospace, "PingFang SC", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(value, x, y, maxWidth);
}

function polygon(ctx, color, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(Math.round(x), Math.round(y)) : ctx.moveTo(Math.round(x), Math.round(y)));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function roadster(ctx, t) {
  const phase = t % 10;
  const orbit = Math.max(0, Math.min(1, (phase - 2) / 4, (10 - phase) / 1.6));
  rect(ctx, '#201635', 0, 0, 480, 320);
  for (let y = 45; y < 165; y += 4) {
    const depth = (y - 45) / 120;
    rect(ctx, `rgb(${66 + depth * 121 - orbit * 54}, ${36 + depth * 28 - orbit * 25}, ${69 + orbit * 12})`, 0, y, 480, 4);
  }
  ctx.globalAlpha = orbit;
  for (let i = 0; i < 36; i++) {
    const size = i % 6 === 0 ? 4 : 2;
    rect(ctx, i % 3 ? '#abccf2' : '#ffd2af', (41 + i * 173) % 480, 51 + (i * 53) % 100, size, size);
  }
  ctx.globalAlpha = 1 - orbit * .84;
  for (let i = 0; i < 12; i++) rect(ctx, i % 3 === 0 ? '#fba675' : '#ffc383', 339 + Math.abs(5 - i) * 3, 86 + i * 6, 66 - Math.abs(5 - i) * 6, 5);
  polygon(ctx, '#824352', [[0, 136], [48, 115], [77, 117], [127, 138], [154, 119], [173, 123],
    [233, 159], [298, 143], [419, 116], [449, 120], [480, 142], [480, 226], [0, 226]]);
  ctx.globalAlpha = 1;
  const horizon = 153, floor = 274, center = 240 + Math.sin(t * .75) * 26;
  rect(ctx, `rgb(${113 - orbit * 90}, ${59 - orbit * 29}, ${84 - orbit * 15})`, 0, horizon + 13, 480, floor - horizon);
  polygon(ctx, '#32405d', [[center - 9, horizon], [center + 9, horizon], [454, floor], [26, floor]]);
  polygon(ctx, '#cad0d9', [[center - 8, horizon], [center + 8, horizon], [440, floor], [40, floor]]);
  polygon(ctx, '#25243d', [[center - 6, horizon], [center + 6, horizon], [432, floor], [48, floor]]);
  const distance = phase * (.9 + phase * .19);
  for (let i = 0; i < 7; i++) {
    const p = ((i + distance) % 7) / 7;
    const width = 2 + 13 * p;
    const x = center + (240 - center) * p;
    rect(ctx, '#f8bc81', Math.round(x - width / 2), horizon + 112 * p ** 2, width, 2 + p ** 2 * 11);
  }
  const car = Math.round(240 + Math.sin(t * 1.1) * 26);
  const boost = 14 + 9 * Math.sin(t * 17) + phase * 1.2;
  rect(ctx, '#fb5c8b', car - 30, 243, 10, boost);
  rect(ctx, '#ffdf86', car + 20, 243, 10, boost * .8);
  rect(ctx, '#170e25', car - 53, 221, 106, 27);
  rect(ctx, '#ee597b', car - 46, 218, 92, 21);
  rect(ctx, '#ff9e8d', car - 36, 211, 72, 11);
  rect(ctx, '#83d5e1', car - 23, 202, 46, 12);
  rect(ctx, '#ffe2ad', car - 41, 227, 14, 6);
  rect(ctx, '#ffe2ad', car + 27, 227, 14, 6);
  type(ctx, 'MARS ROADSTER', 240, 36, 39, '#ffe8cf');
}

function yarrow(ctx, t) {
  rect(ctx, '#161c20', 0, 0, 480, 320);
  for (let x = 24; x < 480; x += 24) rect(ctx, '#252c2c', x, 55, 1, 214);
  for (let y = 72; y < 274; y += 22) rect(ctx, '#252c2c', 0, y, 480, 1);
  type(ctx, 'YARROW 三易', 240, 37, 40, '#ffe6b4');
  rect(ctx, '#7c2a29', 33, 79, 105, 105);
  rect(ctx, '#ba483e', 41, 87, 89, 89);
  ctx.strokeStyle = '#f4ae86';
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 92, 79, 79);
  type(ctx, '易', 85, 153, 61, '#ffe5b0');
  const phase = t % 9;
  for (let i = 0; i < 23; i++) {
    const split = Math.max(0, Math.min(1, phase * .86 - i * .043));
    const initial = (i - 11) * 2.3;
    const pile = (i % 2 ? 42 : -42) + (Math.floor(i / 2) - 5.5) * 3.7;
    const x = 239 + initial + (pile - initial) * split;
    rect(ctx, i % 4 ? '#c8b16f' : '#ffe1a6', Math.round(x), 116 + (i * 13) % 23, 3, 59 + i % 7);
  }
  for (let i = 0; i < 6; i++) {
    const y = 224 - i * 23;
    const visible = phase >= 1.7 + i * .55;
    const color = visible ? '#eedc9b' : '#383c35';
    if (i === 0 || i === 3 || i === 4) {
      rect(ctx, color, 349, y, 32, 9);
      rect(ctx, color, 389, y, 32, 9);
    } else rect(ctx, color, 349, y, 72, 9);
  }
  rect(ctx, '#b15e45', 32, 248, 416 * phase / 9, 3);
}

const icons = [
  ['01110', '11111', '10101', '11111', '01010'],
  ['00100', '01110', '11111', '01110', '00100'],
  ['01110', '11011', '11111', '01110', '00100'],
  ['10101', '11111', '01110', '01110', '00100'],
];

function comingSoon(ctx, t, index, color) {
  rect(ctx, '#1e1a32', 0, 0, 480, 320);
  for (let i = 0; i < 34; i++) {
    const x = (i * 353 + 11) % 480, y = (i * 61 + 31) % 320;
    rect(ctx, i % 4 === 0 ? color : '#523d62', x, y, i % 4 === 0 ? 4 : 2, 3);
  }
  const icon = icons[index % icons.length];
  icon.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '1') rect(ctx, color, 182 + x * 24, 57 + y * 24 + Math.floor(t * 2 % 2) * 7, 20, 20);
  }));
  type(ctx, Math.floor(t / 3) % 2 ? 'COMING SOON' : '即将上架', 240, 255, 45, '#f9e5eb');
}

export function createScreen(entry, index, color) {
  const screen = canvasTexture(480, 320);
  screen.texture.magFilter = NearestFilter;
  screen.texture.minFilter = LinearFilter;
  screen.texture.generateMipmaps = false;

  return { texture: screen.texture, paint(t, language) {
    screen.redraw(ctx => {
      if (entry?.screen === 'roadster') roadster(ctx, t);
      else if (entry?.screen === 'yarrow') yarrow(ctx, t);
      else if (entry) {
        rect(ctx, '#211b30', 0, 0, 480, 320);
        type(ctx, entry.name[language], 240, 151, 44, color);
      } else comingSoon(ctx, t, index, color);
      if (entry) {
        rect(ctx, '#161426', 0, 274, 480, 46);
        type(ctx, entry.pitch[language], 270, 302, 20, '#fff1dd', 388);
      }
      for (let y = 1; y < 320; y += 4) rect(ctx, '#08051928', 0, y, 480, 1);
    });
  } };
}
