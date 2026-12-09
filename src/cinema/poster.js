import { botSVG, coinSVG } from './characters.js';
import { mediaUrls, seriesFor } from './catalog.js';

const width = 640, height = 360;
const type = '"Avenir Next Condensed", "Avenir Next", system-ui, sans-serif';
const chalk = '"Chalkboard SE", "Marker Felt", "PingFang SC", system-ui, sans-serif';
const characters = new Map();
const posters = new WeakMap();
const dataUrls = new WeakMap();

export function characterCanvas(role) {
  if (!characters.has(role)) {
    const svg = role === 'teacher' ? coinSVG(320, 'explain') : botSVG(280, 'happy');
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    characters.set(role, image.decode().then(() => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas;
    }));
  }
  return characters.get(role);
}

function wrap(ctx, value, limit) {
  const lines = [''];
  const tokens = value.includes(' ') && !/\p{Script=Han}/u.test(value)
    ? value.match(/\S+\s*/g) : [...value];
  for (const token of tokens ?? []) {
    const line = lines.at(-1);
    if (line && ctx.measureText(line + token).width > limit) lines.push(token);
    else lines[lines.length - 1] += token;
  }
  return lines.map(line => line.trim());
}

export const lesson = ep => 'LESSON ' + String(ep.number).padStart(2, '0');

function draw(ep) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const glow = (x, y, radius, start, end) => {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
    fill.addColorStop(0, start);
    fill.addColorStop(1, end);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
  };
  glow(284, 216, 430, '#233330', '#121a17');
  glow(610, -4, 218, '#ff4fa34f', '#ff4fa300');
  glow(547, 33, 175, '#3ad6ff2b', '#3ad6ff00');
  ctx.fillStyle = '#ffffff14';
  for (let y = 5; y < height; y += 10) {
    for (let x = 5; x < width; x += 10) ctx.fillRect(x, y, 1, 1);
  }
  ctx.strokeStyle = '#ffffff09';
  ctx.beginPath();
  for (let x = 0; x < width + 144; x += 9) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x - 144, height);
  }
  ctx.stroke();
  ctx.textAlign = 'right';
  ctx.font = 'italic 700 15px ' + type;
  ctx.fillStyle = '#ffe7f3';
  ctx.fillText(seriesFor(ep).title.en.toUpperCase(), 608, 39);
  ctx.textAlign = 'left';
  ctx.font = 'italic 800 25px ' + type;
  ctx.fillStyle = '#ff9acb';
  ctx.fillText(lesson(ep), 32, 80);
  ctx.fillStyle = '#ff4fa3';
  ctx.fillRect(32, 95, 53, 4);
  ctx.fillStyle = '#f2efe6';
  ctx.font = '700 40px ' + chalk;
  const title = wrap(ctx, ep.title.zh, 405);
  title.forEach((line, i) => ctx.fillText(line, 31, 151 + i * 48, 405));
  ctx.font = 'italic 700 24px ' + type;
  ctx.fillStyle = '#a8e7da';
  wrap(ctx, ep.title.en, 397).forEach((line, i) => ctx.fillText(line, 32, 174 + title.length * 46 + i * 30, 397));
  ctx.font = '500 13px "PingFang SC", system-ui, sans-serif';
  ctx.fillStyle = '#b4c3b9';
  ctx.fillText('Unofficial explainer · 非官方科普', 32, 333);
  return characterCanvas(ep.number % 2 ? 'teacher' : 'student').then(character => {
    const h = 170;
    const w = h * character.width / character.height;
    ctx.drawImage(character, 603 - w, 152, w, h);
    return canvas;
  }, () => canvas);
}

export function posterCanvas(ep) {
  if (!posters.has(ep)) posters.set(ep, draw(ep));
  return posters.get(ep);
}

export function posterUrl(ep) {
  if (!dataUrls.has(ep)) dataUrls.set(ep, posterCanvas(ep).then(canvas => canvas.toDataURL()));
  return dataUrls.get(ep);
}

export function posterImage(ep) {
  const image = new Image(640, 360);
  image.alt = '';
  image.decoding = 'async';
  const fallback = () => { image.onerror = null; void posterUrl(ep).then(url => { image.src = url; }); };
  const cover = mediaUrls(ep)?.poster;
  if (cover) {
    image.loading = 'lazy';
    image.onerror = fallback;
    image.src = cover;
  } else fallback();
  return image;
}
