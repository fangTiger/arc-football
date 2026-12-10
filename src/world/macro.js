// 宏观尺度：城市分三层，让画面“一眼望不到头”
// - 核心区（约 5 km）：world.js 的路网、街区和地标，逐栋建模
// - 中景环带（3–15 km）：实例化的低矮楼体（窗光在 facade 着色器里自动退化成平均微光）+ 街灯点阵
// - 远景（15–40 km）：只有光点。沿程序生成的高速公路、环路和城镇街网分布，按密度场取舍——
//   参考东京卫星夜景：中心密、外围稀，河流和山地是暗色脉络，一直铺到地平线
// 另外两块地形：北岸海滨（沿岸台地和长山脊）和南面远山（地平线上的暗色山脊）
import * as THREE from 'three';
import { rng } from './kit.js';
import { onLand, distToLine, ISLAND, RIVER } from './world.js';
import { lampColor } from './atmos.js';

// ---------- 噪声 ----------
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, y, o = 4) => { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= .5; } return s / (1 - Math.pow(.5, o)); };

// ---------- 地理 ----------
const baseNorthShore = x => -3550 + 100 * Math.sin(x / 1500) + 62 * Math.sin(x / 570 + .4)
  + 545 * Math.exp(-(((x + 3710) / 2100) ** 2))
  + 2220 * (1 - THREE.MathUtils.smoothstep(x, -7300, -2680));
const hill = (x, center, width) => Math.exp(-(((x - center) / width) ** 2));
const westernRidge = x => THREE.MathUtils.smoothstep(x, -5400, -4040);
export const northFoothill = x => THREE.MathUtils.lerp(baseNorthShore(x), northShore(x), .12)
  - (110 + 255 * westernRidge(x));
export const NORTH_SUMMIT_X = -310;
const northCrest = x => 120 + westernRidge(x) * (190 + 195 * hill(x, NORTH_SUMMIT_X, 940)
  + 38 * Math.sin(x / 675) + 15 * Math.sin(x / 275 + .6));
export const northSlopeZ = (x, fraction) => northFoothill(x) - northCrest(x) * fraction;

/** 岸线在北桥头向水面伸出，连接原有岛地。 */
export function northShore(x) {
  const base = baseNorthShore(x);
  const reach = Math.exp(-(((x - ISLAND.cx) / 1280) ** 4));
  return base + (ISLAND.cz + ISLAND.rz + 19 - base) * reach;
}

export function northHeight(x, z) {
  if (z > northShore(x)) return -4;
  const shore = northShore(x), foot = northFoothill(x), depth = foot - z;
  const terrace = 46 * THREE.MathUtils.smoothstep(shore - z, 90, shore - foot);
  if (depth < 0) return .4 + terrace;
  const crest = northCrest(x);
  const mass = 25 + 51 * hill(x, -4010, 720) + 98 * hill(x, -2340, 770)
    + 327 * hill(x, NORTH_SUMMIT_X, 730) + 113 * hill(x, 1160, 790);
  const folds = (fbm(x / 475 + 5, depth / 390 + 3, 3) - .5) * 20;
  const rise = THREE.MathUtils.smoothstep(depth, 0, crest);
  const descent = THREE.MathUtils.smoothstep(depth, crest, crest + 135);
  return .4 + (terrace + rise * (mass + folds)) * (1 - descent);
}
/** 远景里的暗色河流（东京卫星图里那种黑色脉络） */
export const RIVERS_FAR = [
  [[-18000, 34000], [-14000, 22000], [-9000, 14000], [-6000, 8000], ...RIVER],
  [[22000, 30000], [15000, 21000], [9500, 12000], [6800, 5200], [4300, 1200], [3100, -560]],
  [[-30000, 6000], [-22000, 4200], [-15500, 2600], [-11000, 900], [-8200, -540]],
];
const inFarRiver = (x, z) => RIVERS_FAR.some((L, i) => distToLine(L, x, z) < (i === 0 ? 90 : 120));
/** 山地：离市中心 12 km 以外、低频噪声高的地方是暗的（没有灯） */
const mountain = (x, z) => { const r = Math.hypot(x, z - 2000); return r > 12000 && fbm(x / 9000 + 5, z / 9000 + 1, 3) > .6; };
/** 宏观密度场 0–1：城市核心向外指数衰减，叠加卫星城和噪声 */
const TOWNS = (() => { const r = rng(91), t = []; for (let i = 0; i < 64; i++) { const a = -.35 + r() * (Math.PI + .7), d = 9000 + r() * 30000; t.push([Math.cos(a) * d * 1.15, 1800 + Math.sin(a) * d, 500 + r() * 2200, .35 + r() * .65]); } return t; })();
export function macroD(x, z) {
  const r = Math.hypot(x / 1.2, z - 2000);
  let D = Math.exp(-r / 7500) * (.55 + .9 * fbm(x / 3200, z / 3200, 3));
  for (const [tx, tz, tr, tk] of TOWNS) { const dd = ((x - tx) ** 2 + (z - tz) ** 2) / (tr * tr); if (dd < 9) D += tk * Math.exp(-dd); }
  if (mountain(x, z)) D *= .04;
  return Math.min(1, D);
}
const coreR = (x, z) => Math.hypot(x / 1.15, z - 300);

// ---------- 中景楼体 ----------
/** 3–15 km 的实例化低矮楼：返回与 buildLots 同格式的地块（style 0 住宅为主，少量 1 写字楼） */
export function midLots({ quality = 'high', avoid = [] } = {}) {
  const r = rng(77), out = [], sp = quality === 'low' ? 230 : 185; // 中景楼体只提供暗色体块，灯海单独生成。
  for (let x = -15000; x <= 15000; x += sp) for (let z = -1000; z <= 17000; z += sp) {
    const jx = x + (r() - .5) * sp * .6, jz = z + (r() - .5) * sp * .6, cr = coreR(jx, jz);
    if (cr < 5300 || cr > 15500 || !onLand(jx, jz, 40) || inFarRiver(jx, jz)) continue;
    const D = macroD(jx, jz); if (r() > D * 2.2) continue;
    if (avoid.some((m) => distToLine(m.pts, jx, jz) < m.w / 2 + 30)) continue;
    const tall = cr < 9000 && r() < .02 + D * .05, w = 26 + r() * 30, d = 22 + r() * 28;
    out.push({ x: jx, z: jz, w, d, h: tall ? 55 + r() * 70 : 7 + r() * (8 + 26 * D), rot: .03 + (r() - .5) * .3, style: tall ? 1 : 0, district: 'center' });
  }
  return out;
}

// ---------- 光点 ----------
/** 本岸中景街灯及远景灯海，按顺序写进 out（每 7 个数一盏：x, y, z, r, g, b, size） */
export function macroLights(out, { quality = 'high' } = {}) {
  const r = rng(53), low = quality === 'low', put = (x, y, z, c, s) => out.push(x, y, z, c.r, c.g, c.b, s);
  let n0 = out.length;
  // 1) 中景街网（5–15 km）：每 220 米一条略弯的街，沿街 45 米一盏，按密度取舍
  const GU = low ? 330 : 220, GV = low ? 70 : 45;
  for (let axis = 0; axis < 2; axis++) for (let u = -15000; u <= 15000; u += GU) for (let v = -15000; v <= 18000; v += GV) {
    const x = axis ? u + Math.sin(v / 1500 + u) * 70 : v, z = axis ? v : u + Math.sin(v / 1700 + u) * 70, cr = coreR(x, z);
    if (cr < 4800 || cr > 15500 || !onLand(x, z, 20) || inFarRiver(x, z)) continue;
    const D = macroD(x, z); if (r() > D * 1.6 + .04) continue;
    put(x, 7, z, lampColor(r, .75), 6);
  }
  const nMid = (out.length - n0) / 7; n0 = out.length;
  // 2) 远景高速公路：14 条从城市放射出去、带缓弯的高速，钠灯橙、亮，一直伸到地平线
  for (let i = 0; i < 14; i++) {
    const a0 = -.3 + i / 13 * (Math.PI + .6), wob = r() * 6;
    for (let d = 5000; d < 42000; d += low ? 140 : 85) {
      const a = a0 + Math.sin(d / 7000 + wob) * .06, x = Math.cos(a) * d * 1.15, z = 1800 + Math.sin(a) * d;
      if (!onLand(x, z, 30)) continue;
      put(x, 9, z, lampColor(r, 1.25, true), 9); // 只取钠灯段
    }
  }
  // 3) 两圈外环（20 km、30 km），只在陆地上
  for (const R of [20000, 30000]) for (let a = -.4; a < Math.PI + .4; a += (low ? 160 : 95) / R) {
    const x = Math.cos(a) * R * 1.15 + Math.sin(a * 9) * 600, z = 1800 + Math.sin(a) * R;
    if (onLand(x, z, 30) && !mountain(x, z)) put(x, 9, z, lampColor(r, 1.1, true), 9);
  }
  // 4) 卫星城：每个城镇一张自己方向的小街网，越往城镇中心越密
  for (const [tx, tz, tr, tk] of TOWNS) {
    const ang = r() * 1.5, ca = Math.cos(ang), sa = Math.sin(ang), sp = 140, step = low ? 90 : 55;
    for (let axis = 0; axis < 2; axis++) for (let u = -tr * 2.2; u <= tr * 2.2; u += sp) for (let v = -tr * 2.2; v <= tr * 2.2; v += step) {
      const lu = axis ? u : v, lv = axis ? v : u, x = tx + lu * ca - lv * sa, z = tz + lu * sa + lv * ca;
      const dd = (lu * lu + lv * lv) / (tr * tr * 1.6);
      if (r() > tk * Math.exp(-dd) * 1.3 || !onLand(x, z, 20) || inFarRiver(x, z) || coreR(x, z) < 15000) continue;
      put(x, 7, z, lampColor(r, .85), 8);
    }
  }
  // 5) 零散灯：按密度场撒点（村落、工厂、加油站）
  for (let i = 0; i < (low ? 12000 : 36000); i++) {
    const a = -.4 + r() * (Math.PI + .8), d = 15000 + Math.sqrt(r()) * 27000, x = Math.cos(a) * d * 1.15, z = 1800 + Math.sin(a) * d;
    if (!onLand(x, z, 20) || inFarRiver(x, z) || r() > macroD(x, z) * 1.8 + .02) continue;
    put(x, 6, z, lampColor(r, .8), 8);
  }
  return { mid: nMid, far: (out.length - n0) / 7 };
}

// ---------- 地形 ----------
/** 平台采样跟随岸线，后方采样跟随山脚。 */
export function northTerrain(scene, quality) {
  const low = quality === 'low';
  const columns = low ? 100 : 216;
  // 两档都保留岸线、山脚和谷背取样，低档拉大中间采样的间距。
  const terraces = low ? [0, .12, .36, .66, 1] : [0, .02, .07, .14, .22, .30, .38, .46, .54, .62, .70, .78, .86, .94, 1];
  const slopes = low ? [.2, .4, .6, .8, 1, 1.21, 1.46] : [.13, .26, .39, .52, .65, .78, .90, 1, 1.18, 1.46];
  const rows = terraces.length + slopes.length;
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position, colors = [];
  const lowland = new THREE.Color('#111825'), shadow = new THREE.Color('#121c2a');
  const rim = new THREE.Color('#303f52'), color = new THREE.Color();
  for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
    const u = column / columns * 2 - 1;
    const x = u * (5800 + 17000 * u ** 4);
    const coast = northShore(x), foot = northFoothill(x), crest = northCrest(x);
    const inland = rows - row;
    const z = inland === 0 ? coast + 12 : inland <= terraces.length
      ? THREE.MathUtils.lerp(coast, foot, terraces[inland - 1])
      : foot - crest * slopes[inland - terraces.length - 1];
    positions.setXYZ(row * (columns + 1) + column, x, northHeight(x, z), z);
    const depth = foot - z;
    const skyLight = THREE.MathUtils.smoothstep(depth / crest, .63, 1) * .85;
    const folds = fbm(x / 410 + z / 690, z / 290, 3);
    color.copy(lowland).lerp(shadow, THREE.MathUtils.smoothstep(depth, -80, 130))
      .lerp(rim, skyLight * (.75 + .25 * folds));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // 对岸山坡保留轮廓天光，避免地平线雾色抬亮楼脚。
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'harbour-mountain';
  scene.add(mesh);
  return mesh;
}

export function farRidges(scene, horizon) {
  const P = [], I = [], segs = 260;
  for (let i = 0; i <= segs; i++) {
    const a = -.55 + i / segs * (Math.PI + 1.1), R = 34000 + 3000 * fbm(i / 18, 3.3, 3), x = Math.cos(a) * R * 1.15, z = 1800 + Math.sin(a) * R;
    const h = 60 + 700 * Math.pow(fbm(i / 7 + 4, 1.7, 5), 2.2);
    P.push(x, -50, z, x, h, z);
    if (i) I.push((i - 1) * 2, (i - 1) * 2 + 1, i * 2, i * 2, (i - 1) * 2 + 1, i * 2 + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const c = new THREE.Color(horizon).multiplyScalar(.84);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false }));
  m.renderOrder = -8; scene.add(m); return m;
}
