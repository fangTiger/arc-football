// 宏观尺度（v5）：城市分三层，让画面“一眼望不到头”
// - 核心区（约 5 km）：world.js 的路网、街区和地标，逐栋建模
// - 中景环带（3–15 km）：实例化的低矮楼体（窗光在 facade 着色器里自动退化成平均微光）+ 街灯点阵
// - 远景（15–40 km）：只有光点。沿程序生成的高速公路、环路和城镇街网分布，按密度场取舍——
//   参考东京卫星夜景：中心密、外围稀，河流和山地是暗色脉络，一直铺到地平线
// 另外两块地形：北岸岬角（主图的前景暗色山体，零星灯光）和南面远山（地平线上的暗色山脊）
import * as THREE from 'three';
import { rng } from './kit.js';
import { onLand, onIsland, distToLine, RIVER } from './world.js';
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
/** 北岸：海湾对面（主图机位所在的岬角）。返回该 x 处的北岸线 z（更北是陆地） */
export const northShore = (x) => -8600 + 520 * Math.sin(x / 2600 + 1) + 260 * Math.sin(x / 1050 + .4) + (Math.abs(x - 2200) < 2600 ? 900 * Math.cos((x - 2200) / 2600 * Math.PI / 2) ** 2 : 0);
export const onNorth = (x, z, pad = 0) => z < northShore(x) - pad;
/** 岬角地形高度（米）：离岸越远越高，机位附近有一座约 420 米的山 */
export function northHeight(x, z) {
  const d = northShore(x) - z; if (d <= 0) return -4;
  const rise = Math.min(1, d / 1400);
  const peak = 330 * Math.exp(-(((x - 2300) / 1500) ** 2 + ((z + 9300) / 900) ** 2));
  return rise ** .8 * (80 + 240 * fbm(x / 3800 + 7, z / 3800 + 3)) + peak;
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
const landAny = (x, z, pad = 0) => onLand(x, z, pad) || onNorth(x, z, pad) || onIsland(x, z);
const coreR = (x, z) => Math.hypot(x / 1.15, z - 300);

// ---------- 中景楼体 ----------
/** 3–15 km 的实例化低矮楼：返回与 buildLots 同格式的地块（style 0 住宅为主，少量 1 写字楼） */
export function midLots({ quality = 'high', avoid = [] } = {}) {
  const r = rng(77), out = [], sp = quality === 'low' ? 230 : 185; // v6.1：150 → 185 m，实例约少三分之一（远处只是暗块，灯海由 macroLights 负责）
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
/** 中景街灯 + 远景灯海 + 北岸灯：全部写进 out（每 7 个数一盏：x, y, z, r, g, b, size） */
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
  const nFar = (out.length - n0) / 7; n0 = out.length;
  // 6) 北岸：岬角上一条蜿蜒的山路 + 零星住宅；两侧远处的北岸小镇
  for (let t = 0; t < 1; t += low ? .004 : .0022) {
    const x = -3000 + t * 11000 + Math.sin(t * 19) * 500, z = northShore(x) - 260 - Math.sin(t * 13) * 160 - t * 200;
    if (r() < .55) put(x, northHeight(x, z) + 7, z, lampColor(r, .9, true), 6);
  }
  for (let i = 0; i < (low ? 500 : 1400); i++) {
    const x = (r() - .5) * 40000, z = northShore(x) - 150 - Math.pow(r(), 2) * 5000;
    if (Math.abs(x - 2300) < 1800 && r() < .85) continue; // 机位附近的山上很暗
    if (r() > .25 + .75 * Math.exp(-(((x + 9000) / 4000) ** 2)) + .6 * Math.exp(-(((x - 11000) / 3500) ** 2))) continue;
    put(x, northHeight(x, z) + 5, z, lampColor(r, .8), 6);
  }
  const nNorth = (out.length - n0) / 7;
  return { mid: nMid, far: nFar, north: nNorth };
}

// ---------- 地形 ----------
/** 北岸岬角：前景暗色山体（雾会把远处的山推淡） */
export function northTerrain(scene, { color = '#0b0f15' } = {}) {
  const W = 46000, D = 16000, g = new THREE.PlaneGeometry(W, D, 160, 64).rotateX(-Math.PI / 2); // v6.1：230×90 → 160×64 网格（远山，省约 2 万三角形）
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - 8000 - D / 2 + 2600; p.setZ(i, z); p.setY(i, northHeight(x, z)); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 }));
  scene.add(m); return m;
}
/**
 * 主图前景：机位脚下的山脊（10 米精度的局部地形，叠几座小土包，轮廓不是一条直线）+ 山脊上零星的住宅灯。
 * 返回灯光数组（并入全城点光）。
 */
export function heroForeground(scene, { cx = 2300, cz = -9450 } = {}) {
  const W = 1600, D = 1400, g = new THREE.PlaneGeometry(W, D, 160, 140).rotateX(-Math.PI / 2), p = g.attributes.position;
  const bump = (x, z) => 9 * Math.exp(-((x - 2195) ** 2 + (z + 9290) ** 2) / 75 ** 2) + 5 * Math.exp(-((x - 2385) ** 2 + (z + 9320) ** 2) / 55 ** 2)
    + 3 * Math.exp(-((x - 2290) ** 2 + (z + 9255) ** 2) / 40 ** 2) + 3 * fbm(x / 45, z / 45, 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, z = p.getZ(i) + cz; p.setXYZ(i, x, northHeight(x, z) + 2 + bump(x, z), z); }
  g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#080b10', roughness: 1, metalness: 0 })));
  const r = rng(404), L = [], c = new THREE.Color();
  for (const [x, z] of [[2150, -9300], [2178, -9286], [2236, -9262], [2262, -9275], [2318, -9258], [2342, -9268], [2410, -9300], [2440, -9312], [2120, -9330], [2470, -9340]]) {
    c.set(r() < .7 ? '#ffb46a' : '#e6ecff').multiplyScalar(.5 + r() * .5);
    L.push(x, northHeight(x, z) + 2 + bump(x, z) + 4, z, c.r, c.g, c.b, .35);
  }
  return L;
}
/** 南面远山：地平线上的一圈暗色山脊（只比天空暗一点，像旧金山照片里远处的丘陵） */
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
