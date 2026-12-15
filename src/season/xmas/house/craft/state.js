// 保存的是刀口顶点，不存像素。每刀最多八点，画布预览与重放都先经过同一次量化。
const byte = n => Math.min(255, Math.max(0, Math.round(n)));
const places = ['tree', 'branch', 'window'];
export const wedge = [[9,25],[247,25],[128,25+119*Math.sqrt(3)]];

// 指针可能从纸外直接移到另一边，按相邻采样点间的线段与三条纸边求交。
export function cutsPaper(path) {
  const side = ([x,y],[a,b],[u,v]) => (a-x)*(v-y)-(b-y)*(u-x);
  if (path.length < 2) return false;
  return path.some((p,i) => {
    if (wedge.every((a,j) => side(a,wedge[(j+1)%3],p)>0)) return true;
    if (!i) return false;
    const q = path[i-1];
    return wedge.some((a,j) => {
      const b = wedge[(j+1)%3];
      return side(a,b,p)*side(a,b,q)<0 && side(p,q,a)*side(p,q,b)<0;
    });
  });
}

export function pack(cuts) {
  const bytes = [];
  for (const path of cuts) {
    const n = Math.min(8, path.length);
    if (n < 2) return '';
    bytes.push(n);
    for (let i = 0; i < n; i++) {
      const p = path[Math.round(i * (path.length - 1) / (n - 1))];
      bytes.push(byte(p[0]), byte(p[1]));
    }
  }
  return btoa(String.fromCharCode(...bytes));
}

export function unpack(data) {
  if (typeof data !== 'string' || data.length > 364) return [];
  let raw;
  try { raw = atob(data); } catch { return []; }
  const cuts = [];
  for (let pos = 0; pos < raw.length;) {
    const count = raw.charCodeAt(pos++);
    if (count < 2 || count > 8 || pos + count * 2 > raw.length || cuts.length >= 16) return [];
    const path = [];
    for (let i = 0; i < count; i++) path.push([raw.charCodeAt(pos++), raw.charCodeAt(pos++)]);
    cuts.push(path);
  }
  return cuts;
}

export function traceCut(c, points) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.closePath();
}

export function placeFlake(s, cuts, place, date) {
  if (!places.includes(place) || cuts.length < 3 || cuts.length > 16 || s.snowflakes.length >= 12) return false;
  const flake = { place, cuts: pack(cuts), ...stamp(+date) };
  if (!flake.cuts) return false;
  if (!s.practiced) s.practiceFlake = flake;
  else s.snowflakes.push(flake);
  s.practiced = true;
  return true;
}

const choice = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0;
const valid = item => (places.includes(item?.place) || item?.place === 'box') && unpack(item.cuts).length >= 3;
const stamp = at => Number.isSafeInteger(at) && at > 0 ? {at} : {};
const flake = ({ place, cuts, at }) => ({ place, cuts, ...stamp(at) });
export function cleanCraft(raw) {
  const b = raw.bauble;
  const snowflakes = Array.isArray(raw.snowflakes) ? raw.snowflakes.filter(valid).slice(0,12).map(flake) : [];
  const practiceFlake = valid(raw.practiceFlake) ? flake(raw.practiceFlake) : null;
  const bauble = b && typeof b === 'object' ? {
    ...stamp(b.at), color: choice(b.color, 6), hand: choice(b.hand, 3),
    text: typeof b.text === 'string' ? Array.from(b.text).slice(0,16).join('') : '',
    dots: Array.isArray(b.dots) ? b.dots.filter(p => Array.isArray(p) && p.length === 2 &&
      p.every(n => Number.isInteger(n) && n >= 0 && n <= 255)).slice(0,24) : [],
  } : null;
  return { snowflakes, practiceFlake, practiced: !!(practiceFlake || snowflakes.length || raw.practiced), bauble };
}

// 窗户三列两行，先铺满六格，再沿对角线贴第二张。练习纸也有独立位置。
export function paneCenter(i) {
  const x = (2 - i % 3) * 320, y = (Math.floor(i / 3) % 2) * 320;
  return [x + (i < 6 ? 92 : 228), y + (i < 6 || i >= 12 ? 92 : 228)];
}

export function atPlace(s, place) {
  return [s.practiceFlake, ...(s.snowflakes ?? [])].filter(item => item?.place === place);
}
