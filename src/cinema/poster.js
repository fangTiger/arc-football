import { botSVG, coinSVG } from './characters.js';
import { mediaUrls, seriesFor } from './catalog.js';
import { lang } from '../i18n.js';

const width = 640, height = 360;
const type = '"Avenir Next Condensed", "Avenir Next", system-ui, sans-serif';
const chalk = '"Chalkboard SE", "Marker Felt", "PingFang SC", system-ui, sans-serif';
const characters = new Map();
const posters = new WeakMap();
const dataUrls = new WeakMap();

export function characterCanvas(role, language = lang(), mood = role === 'teacher' ? 'explain' : 'happy') {
  const key = (role === 'teacher' ? role : language) + ':' + mood;
  if (!characters.has(key)) {
    const svg = role === 'teacher' ? coinSVG(320, mood) : botSVG(280, mood, language);
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    characters.set(key, image.decode().then(() => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas;
    }));
  }
  return characters.get(key);
}

function wrap(ctx, value, limit) {
  const lines = [''];
  const tokens = /\p{Script=Han}/u.test(value)
    ? value.match(/[\x21-\x7e]+\s*|./gu) : value.match(/\S+\s*/g);
  for (const token of tokens ?? []) {
    const line = lines.at(-1);
    if (line && ctx.measureText(line + token).width > limit) lines.push(token);
    else lines[lines.length - 1] += token;
  }
  return lines.map(line => line.trim());
}

export function lesson(ep, language = lang()) {
  const afterClass = seriesFor(ep)?.id === 'after-class';
  if (language === 'zh') return '第 ' + ep.number + (afterClass ? ' 集' : ' 课');
  return (afterClass ? 'EP. ' : 'LESSON ') + String(ep.number).padStart(2, '0');
}

function draw(ep, language) {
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
  ctx.fillText(seriesFor(ep).title[language], 608, 39);
  ctx.textAlign = 'left';
  ctx.font = 'italic 800 25px ' + type;
  ctx.fillStyle = '#ff9acb';
  ctx.fillText(lesson(ep, language), 32, 80);
  ctx.fillStyle = '#ff4fa3';
  ctx.fillRect(32, 95, 53, 4);
  ctx.fillStyle = '#f2efe6';
  ctx.font = '700 40px ' + chalk;
  const title = wrap(ctx, ep.title[language], 386);
  title.forEach((line, i) => ctx.fillText(line, 31, 151 + i * 48, 405));
  ctx.font = '500 13px "PingFang SC", system-ui, sans-serif';
  ctx.fillStyle = '#b4c3b9';
  ctx.fillText(language === 'zh' ? '非官方科普' : 'Unofficial explainer', 32, 333);
  return characterCanvas(ep.number % 2 ? 'teacher' : 'student', language).then(character => {
    const h = 170;
    const w = h * character.width / character.height;
    ctx.drawImage(character, 603 - w, 152, w, h);
    return canvas;
  }, () => canvas);
}

function localized(cache, ep, language, create) {
  if (!cache.has(ep)) cache.set(ep, {});
  const variants = cache.get(ep);
  return variants[language] ??= create(ep, language);
}

export function posterCanvas(ep, language = lang()) {
  return localized(posters, ep, language, draw);
}

export function posterUrl(ep, language = lang()) {
  return localized(dataUrls, ep, language, () => posterCanvas(ep, language).then(canvas => canvas.toDataURL()));
}

export function posterImage(ep) {
  const image = new Image(640, 360);
  image.alt = '';
  image.decoding = 'async';
  const language = lang();
  const fallback = () => { image.onerror = null; void posterUrl(ep, language).then(url => { image.src = url; }); };
  const cover = mediaUrls(ep, undefined, language)?.poster;
  if (cover) {
    image.loading = 'lazy';
    image.onerror = fallback;
    image.src = cover;
  } else fallback();
  return image;
}
