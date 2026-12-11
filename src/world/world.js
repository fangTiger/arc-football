// 城市骨架：地理（海岸线、河、公园、城区分区）+ 路网（环路、放射主干道、滨海快速路、跨海大桥、外环、支路、小街）
// 单位：米。体育场在原点；北（-z）是海。路网是整座城市的骨架，街区和楼都按路网切分。
import * as THREE from 'three';
import { rng } from './kit.js';
import { LAMP_U, LAMP_GLSL } from './facade.js';
import { lampColor, HFOG_GLSL, fogDensity } from './atmos.js';

// ---------- 地理 ----------
/** 海岸线（不含港口突堤）：x 递增的折线，返回该 x 处的岸线 z */
const COAST = [[-9000, -560], [-3400, -540], [-2400, -610], [-1700, -640], [-1250, -680], [-900, -720], [-500, -735], [-150, -715], [250, -690], [480, -700], [1200, -720], [1700, -660], [2600, -600], [9000, -540]];
const lerpLine = (L, x) => { for (let i = 1; i < L.length; i++) if (x <= L[i][0]) { const [x0, z0] = L[i - 1], [x1, z1] = L[i], k = (x - x0) / (x1 - x0); return z0 + (z1 - z0) * k; } return L[L.length - 1][1]; };
export const coastBase = (x) => lerpLine(COAST, x);
/** 港口突堤：x 500–1150 的陆地一直伸到 z=-1000 */
export const PORT = { x0: 500, x1: 1150, z0: -1000, z1: -735 };
export const coastZ = (x) => (x > PORT.x0 && x < PORT.x1 ? Math.min(coastBase(x), PORT.z0) : coastBase(x));
/** 对岸小岛（大桥的另一端），稀疏灯光 */
export const ISLAND = { cx: -380, cz: -2850, rx: 1500, rz: 480 };
export const onIsland = (x, z) => ((x - ISLAND.cx) / ISLAND.rx) ** 2 + ((z - ISLAND.cz) / ISLAND.rz) ** 2 < 1;
/** 河：从西南流进海，穿过金融区西缘 */
export const RIVER = [[-4200, 3600], [-3000, 2500], [-2200, 1500], [-1820, 620], [-1640, 0], [-1560, -420], [-1520, -700]];
export const RIVER_W = 64;
/** 公园（暗区）：体育场东北、港口南侧 */
export const PARK = { cx: 560, cz: -360, rx: 190, rz: 120 };
export const inPark = (x, z) => ((x - PARK.cx) / PARK.rx) ** 2 + ((z - PARK.cz) / PARK.rz) ** 2 < 1;
/** 城市里的大片暗区（真实夜景航拍里“亮度分布很不均匀”的来源）：
 *  - 西山公园：河东岸一座低矮山丘（暗、只有零星步道灯）；
 *  - 内河（运河）：从大河分出，从体育场以南约 500 米处蜿蜒向东出城（不绕体育场成环），两岸是暖色堤岸灯和沿河弧形路；
 *  - 铁路编组站：港口南侧一片暗场，几根高杆灯、成排的货车车厢，一条铁路线向东出城。 */
export const PARKS = [PARK, { cx: -1150, cz: 430, rx: 300, rz: 200, hill: 46 }];
export const inParks = (x, z, pad = 0) => PARKS.some((P) => ((x - P.cx) / (P.rx + pad)) ** 2 + ((z - P.cz) / (P.rz + pad)) ** 2 < 1);
const CANAL_K = [[-1700, 330], [-1300, 190], [-900, 240], [-560, 400], [-240, 500], [100, 540], [430, 520], [760, 610], [1100, 660], [1500, 590], [1950, 470], [2600, 420]];
/** Catmull-Rom 平滑折线，step 米一个点 */
function smooth(K, step = 15) {
  const out = [];
  for (let i = 0; i < K.length - 1; i++) {
    const p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(K.length - 1, i + 2)], n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step);
    for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((k) => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))); }
  }
  out.push(K[K.length - 1]); return out;
}
export const CANAL = smooth(CANAL_K), CANAL_W = 34;
export const RAIL = { cx: 1010, cz: -545, len: 500, wid: 96, ang: .05 };
export const RAIL_LINE = smooth([[1255, -560], [1700, -470], [2200, -280], [2800, 20], [3500, 420], [4400, 820]], 30);
const railUV = (x, z) => { const dx = x - RAIL.cx, dz = z - RAIL.cz, c = Math.cos(RAIL.ang), s = Math.sin(RAIL.ang); return [dx * c + dz * s, -dx * s + dz * c]; };
export const inRail = (x, z, pad = 0) => { const [u, v] = railUV(x, z); return (Math.abs(u) < RAIL.len / 2 + pad && Math.abs(v) < RAIL.wid / 2 + pad); };
/** 新增暗区（公园 / 运河 / 编组站 / 铁路线）；pad = 额外留白 */
export const inDark = (x, z, pad = 0) => inParks(x, z, pad) || inRail(x, z, pad) || nearLine(CANAL, x, z, CANAL_W / 2 + pad) || nearLine(RAIL_LINE, x, z, 7 + pad);
/** 体育场内环包围入口广场。 */
export const RING = { rx: 190, rz: 150 };
export const inRing = (x, z, k = 1) => (x / (RING.rx * k)) ** 2 + (z / (RING.rz * k)) ** 2 < 1;

function segmentDistanceSq(a, b, x, z) {
  const ax = a[0], az = a[1], dx = b[0] - ax, dz = b[1] - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  const px = ax + dx * t - x, pz = az + dz * t - z;
  return px * px + pz * pz;
}

export function distToLine(L, x, z) {
  let best = 1e9;
  for (let i = 1; i < L.length; i++) best = Math.min(best, segmentDistanceSq(L[i - 1], L[i], x, z));
  return Math.sqrt(best);
}

// 地块只需判断是否落在道路留白内。跳过不可能命中的线段，命中即停止。
export function nearLine(points, x, z, distance) {
  const xMin = x - distance, xMax = x + distance, zMin = z - distance, zMax = z + distance;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if ((a[0] < xMin && b[0] < xMin) || (a[0] > xMax && b[0] > xMax) ||
        (a[1] < zMin && b[1] < zMin) || (a[1] > zMax && b[1] > zMax)) continue;
    if (Math.sqrt(segmentDistanceSq(a, b, x, z)) < distance) return true;
  }
  return false;
}
export const inRiver = (x, z, pad = 0) => nearLine(RIVER, x, z, RIVER_W / 2 + pad);
export const onLand = (x, z, pad = 0) => z > coastZ(x) + pad && !inRiver(x, z, pad);

// ---------- 城区分区（密度场） ----------
export const ZONES = {
  cbd: { c: [-860, -430], r: 520, ang: .21, sp: 96, lots: 2 },
  mkt: { c: [900, 130], r: 430, ang: -.14, sp: 72, lots: 3 },
  civ: { c: [-60, 760], r: 470, ang: .05, sp: 122, lots: 2 },
  city: { c: [0, 300], r: 2350, ang: .03, sp: 108, lots: 2 },
  sub: { c: [0, 300], r: 5200, ang: .42, sp: 176, lots: 1 },
};
export function zoneOf(x, z) {
  if (x > PORT.x0 - 30 && x < PORT.x1 + 30 && z < PORT.z1 + 40) return 'port';
  for (const k of ['cbd', 'mkt', 'civ']) { const Z = ZONES[k]; if (Math.hypot(x - Z.c[0], z - Z.c[1]) < Z.r) return k; }
  const rr = Math.hypot((x - 0) / 1.15, z - 300);
  return rr < ZONES.city.r ? 'city' : rr < ZONES.sub.r ? 'sub' : null;
}
/** 密度 0–1：CBD 最高，体育场周边次之，往外逐渐变稀 */
export function density(x, z) {
  const g = (cx, cz, r, k) => k * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
  return Math.min(1, g(-860, -470, 420, 1) + g(0, 0, 700, .32) + g(900, 130, 380, .3) + g(-60, 760, 420, .26) + g(0, 300, 2000, .22));
}
/** 城区归属（窗灯色温、城区色）：center / finance / harbor / market / civic */
export function districtOf(x, z) {
  const zn = zoneOf(x, z);
  if (zn === 'cbd' || (x < -500 && z < 0)) return 'finance';
  if (zn === 'mkt' || (x > 500 && z > -300)) return 'market';
  if (zn === 'civ' || z > 450) return 'civic';
  if (zn === 'port' || z < -480) return 'harbor';
  return 'center';
}

// ---------- 路网 ----------
// cls：0 快速路 / 跨海大桥（钠灯橙，最宽最亮）；1 主干道（环路、放射路，钠灯橙，有车流）；2 次干道（暖白）；3 支路小街（冷白 LED，最暗）
export const ROAD_W = [26, 20, 12, 8];
const bez = (a, c, b, step = 18) => {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]), n = Math.max(2, Math.ceil(L / step)), out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  return out;
};
const ellipse = (cx, cz, rx, rz, step = 18) => { const n = Math.ceil(2 * Math.PI * Math.max(rx, rz) / step), out = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; out.push([cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]); } return out; };
/** 按条件把折线切成若干段（保留满足 keep 的连续点） */
function clip(pts, keep, minLen = 40) {
  const out = []; let cur = [];
  const flush = () => { if (cur.length > 1) { let l = 0; for (let i = 1; i < cur.length; i++) l += Math.hypot(cur[i][0] - cur[i - 1][0], cur[i][1] - cur[i - 1][1]); if (l >= minLen) out.push(cur); } cur = []; };
  for (const p of pts) { if (keep(p[0], p[1])) cur.push(p); else flush(); }
  flush(); return out;
}
/** 环路上朝某方向的出发点 */
const ringPt = (dx, dz, R = RING) => { const a = Math.atan2(dz / R.rz, dx / R.rx); return [Math.cos(a) * R.rx, Math.sin(a) * R.rz]; };
/** 放射路的起点沿用外侧环线，内环通过短直路接入各放射路。 */
const RING0 = { rx: 300, rz: 232 };

/**
 * 生成路网。clear：[[x, z, r]] 场所留空区（小街不穿过场所）
 * @returns {{ roads: {pts:number[][], cls:number, w:number, y?:number[], zone?:string}[], majors: object[] }}
 */
export function buildNetwork(clear = [], { quality = 'high' } = {}) {
  const roads = [], add = (pts, cls, extra = {}) => roads.push({ pts, cls, w: ROAD_W[cls], ...extra });
  const land = (x, z) => z > coastZ(x) + 8;
  // 1) 体育场环路：城市起点
  add(ellipse(0, 0, RING.rx, RING.rz), 1, { name: 'ring', v8: true });
  // 2) 放射主干道：从环路向外，带一点弯
  const RAD = [
    [[-300, -650], [-230, -420]],            // 北：通往跨海大桥
    [[-1180, -655], [-620, -330]],           // 西北：金融区大道，直通滨海
    [[760, -650], [430, -420]],              // 东北：港口大道
    [[3800, 380], [1500, 40]],               // 东：穿过市集区
    [[2700, 3000], [900, 1050]],             // 东南
    [[260, 4200], [40, 1400]],               // 南：市政区中轴
    [[-2900, 3000], [-900, 1150]],           // 西南
    [[-4200, -120], [-1500, -160]],          // 西：沿金融区南缘出城
  ];
  for (const [end, ctrl] of RAD) { const s = ringPt(ctrl[0], ctrl[1], RING0); for (const seg of clip(bez(s, ctrl, end), land)) add(seg, 1, { name: 'radial' }); add([ringPt(ctrl[0], ctrl[1]), s], 1, { name: 'stub', v8: true }); }
  // 3) 滨海快速路：沿岸线内侧 75 米，从港口后方穿过
  const shore = []; for (let x = -6200; x <= 6200; x += 22) shore.push([x, coastBase(x) + 75]);
  for (const seg of clip(shore, (x, z) => !inRiver(x, z, -RIVER_W / 2 + 2) || true)) add(seg, 0, { name: 'shore' });
  // 4) 外环快速路（只取陆地上的一段弧）
  for (const seg of clip(ellipse(0, 700, 2450, 1980, 22), (x, z) => z > coastBase(x) + 160)) add(seg, 0, { name: 'belt' });
  // 5) 跨海大桥：北向放射路的延长线，桥面中部拱起
  const bridge = [], by = []; const z0 = coastBase(-300) + 75, z1 = ISLAND.cz + ISLAND.rz * .99;
  for (let i = 0; i <= 90; i++) { const t = i / 90; bridge.push([-300 + Math.sin(t * Math.PI) * 60, z0 + (z1 - z0) * t]); by.push(3 + 30 * Math.sin(t * Math.PI)); }
  add(bridge, 0, { y: by, name: 'bridge' });
  // 7) 不全是正交网格——沿内河两岸的弧形路（次干道）、一条斜穿城南的林荫大道、港口立交（喇叭形：一个环形匝道 + 两条弧形匝道）
  for (const side of [-1, 1]) {
    const off = [];
    for (let i = 0; i < CANAL.length; i++) {
      const a = CANAL[Math.max(0, i - 1)], b = CANAL[Math.min(CANAL.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], L = Math.hypot(tx, tz) || 1, o = CANAL_W / 2 + 13;
      off.push([CANAL[i][0] - tz / L * o * side, CANAL[i][1] + tx / L * o * side]);
    }
    for (const seg of clip(off, (x, z) => land(x, z) && !inParks(x, z, 10) && !inRing(x, z, 1.15), 80)) add(seg, 2, { name: 'canal', v8: true });
  }
  for (const seg of clip(bez([-700, 1250], [350, 950], [1300, 300], 16), (x, z) => land(x, z) && !inDark(x, z, 4))) add(seg, 1, { name: 'diag', v8: true });
  {
    const jx = 760, jz = coastBase(760) + 75, cx = jx - 44, cz = jz + 40, R = 30, loop = [];
    for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 - .2 + i / 40 * (Math.PI * 1.75); loop.push([cx + Math.cos(-a) * R, cz + Math.sin(-a) * R]); }
    add(loop, 0, { name: 'ramp', w: 9, v8: true });
    add(bez([jx - 6, jz + 95], [jx + 30, jz + 40], [jx + 140, jz + 2], 8), 0, { name: 'ramp', w: 9, v8: true });
    add(bez([jx - 160, jz + 3], [jx - 70, jz + 8], [jx - 10, jz + 60], 8), 0, { name: 'ramp', w: 9, v8: true });
  }
  const majors = roads.slice();
  // 6) 支路与小街：每个城区一张自己方向和间距的方格网（不同城区角度不同，交界处自然错开）
  const blocked = (x, z) => inPark(x, z) || inDark(x, z, 4) || inRing(x, z, 1.03) || clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r * .85);
  for (const [k, Z] of Object.entries(ZONES)) {
    if (quality === 'low' && k === 'sub') continue;
    const R = k === 'city' ? 2900 : k === 'sub' ? 5600 : Z.r + Z.sp, ca = Math.cos(Z.ang), sa = Math.sin(Z.ang), [cx, cz] = Z.c;
    const nLines = Math.ceil(R / Z.sp);
    for (let axis = 0; axis < 2; axis++) for (let i = -nLines; i <= nLines; i++) {
      const pts = [];
      for (let s = -R; s <= R; s += 16) {
        const u = axis ? s : i * Z.sp, v = axis ? i * Z.sp : s;
        pts.push([cx + u * ca - v * sa, cz + u * sa + v * ca]);
      }
      const cls = k === 'sub' ? (i % 4 === 0 ? 2 : 3) : (i % 3 === 0 ? 2 : 3);
      for (const seg of clip(pts, (x, z) => zoneOf(x, z) === k && onLand(x, z, 6) && !blocked(x, z), k === 'sub' ? 90 : 50)) add(seg, cls, { zone: k, line: i, axis });
    }
  }
  return { roads, majors };
}

/**
 * 地块与楼：方格网的每个街区切成若干地块；主干道两侧另外沿路排一列“沿街楼”，楼的朝向跟着路走（弧线路段两侧的楼也跟着弯）。
 * @returns {{x,z,w,d,h,rot,style,district}[]}
 */
export function buildLots(majors, clear = [], { quality = 'high', seed = 21 } = {}) {
  let r = rng(seed); const out = [], low = quality === 'low';
  // 先按外侧环线生成街区，固定金融区和屏幕所在楼宇的位置。
  // 用独立种子填充内环外侧的带状区，最后剔除压到暗区或道路的楼宇。
  const v8roads = majors.filter((m) => m.v8), phantom = { pts: ellipse(0, 0, RING0.rx, RING0.rz), w: ROAD_W[1], name: 'ring' };
  let list = [phantom, ...majors.filter((m) => !m.v8)];
  const nearMajor = (x, z, pad, skip) => list.some((m) => m !== skip && m.name !== 'bridge' && nearLine(m.pts, x, z, m.w / 2 + pad));
  let inR = (x, z) => (x / (RING0.rx * 1.1)) ** 2 + (z / (RING0.rz * 1.1)) ** 2 < 1;
  const ok = (x, z, rad) => onLand(x, z, rad) && !inPark(x, z) && !inR(x, z) && !clear.some(([cx, cz, rr]) => Math.hypot(x - cx, z - cz) < rr + rad);
  const height = (zn, x, z) => {
    const D = density(x, z), q = r();
    if (zn === 'cbd') return 34 + Math.pow(q, 1.6) * 240 * D;
    if (zn === 'mkt') return 6 + q * 16;
    if (zn === 'civ') return 10 + q * 26;
    if (zn === 'city') return r() < .05 * (1 + 4 * D) ? 56 + q * 80 * (.4 + D) : 7 + q * (10 + 46 * D);
    return 5 + q * 6;
  };
  // 体育场周边（约 2 倍环路范围内）限高，楼不挡体育场；越近越矮
  const capNear = (h, x, z) => { const e = Math.hypot(x / RING.rx, z / RING.rz); return e < 2.3 ? Math.min(h, 14 + (e - 1) * 16) : h; };
  const style = (zn, h) => zn === 'cbd' ? (h > 60 || r() < .6 ? 1 : 0) : zn === 'mkt' ? 3 : zn === 'port' ? 2 : (h > 70 && r() < .5 ? 1 : 0);
  // 1) 街区地块
  for (const [k, Z] of Object.entries(ZONES)) {
    if (k === 'sub') continue;
    const R = k === 'city' ? 2900 : Z.r + Z.sp, ca = Math.cos(Z.ang), sa = Math.sin(Z.ang), [cx, cz] = Z.c, n = Math.ceil(R / Z.sp);
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const inner = Z.sp - ROAD_W[3] - 6, nl = low ? Math.max(1, Z.lots - 1) : Z.lots, ls = inner / nl;
      for (let a = 0; a < nl; a++) for (let b = 0; b < nl; b++) {
        const u = (i + .5) * Z.sp - inner / 2 + (a + .5) * ls, v = (j + .5) * Z.sp - inner / 2 + (b + .5) * ls;
        const x = cx + u * ca - v * sa, z = cz + u * sa + v * ca;
        if (zoneOf(x, z) !== k) continue;
        const D = density(x, z), far = Math.hypot(x / 1.15, z - 300);
        if (k === 'city' && r() < .12 + (1 - D) * .3 + Math.max(0, far - 1700) / 1600) continue; // 往外逐渐变稀
        const w = ls * (.55 + r() * .32), d = ls * (.55 + r() * .32);
        if (!ok(x, z, Math.max(w, d) * .5) || nearMajor(x, z, 16 + Math.max(w, d) * .5)) continue;
        const h = capNear(height(k, x, z), x, z);
        out.push({ x, z, w, d, h, rot: -Z.ang, style: style(k, h), district: districtOf(x, z) });
      }
    }
  }
  // 2) 沿街楼：环路、放射路、滨海快速路两侧，朝向沿切线
  for (const m of list) {
    if (!['ring', 'radial', 'shore'].includes(m.name)) continue;
    const P = m.pts; let acc = 0, next = 0;
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], L = Math.hypot(dx, dz); acc += L;
      if (acc < next) continue;
      const tx = dx / L, tz = dz / L, w = 16 + r() * 16, d = 14 + r() * 12; next = acc + w + 5 + r() * 8;
      for (const side of [-1, 1]) {
        if (m.name === 'ring' && side < 0) continue; // 环路内侧是体育场广场
        if (low && r() < .4) continue;
        const off = m.w / 2 + 7 + d / 2, x = P[i][0] - tz * off * side, z = P[i][1] + tx * off * side, zn = zoneOf(x, z);
        if (!zn || zn === 'sub' || zn === 'port') continue;
        if (m.name === 'shore' && side > 0 && z < coastBase(x) + 40) continue;
        if (!ok(x, z, 6) || nearMajor(x, z, 7 + d / 2, m)) continue;
        const h = capNear(Math.min(height(zn, x, z), zn === 'cbd' ? 400 : 60), x, z);
        out.push({ x, z, w, d, h, rot: -Math.atan2(tz, tx), style: style(zn, h), district: districtOf(x, z) });
      }
    }
  }
  // 3) 补楼：旧环路以内、新环路以外的带状区（城区方格 + 新环路外侧沿街楼），另一条随机数流
  r = rng(seed + 101); list = majors; inR = (x, z) => inRing(x, z, 1.1);
  const band = (x, z) => (x / (RING0.rx * 1.1)) ** 2 + (z / (RING0.rz * 1.1)) ** 2 < 1;
  { const Z = ZONES.city, ca = Math.cos(Z.ang), sa = Math.sin(Z.ang), inner = Z.sp - ROAD_W[3] - 6, ls = inner / Z.lots, n = Math.ceil(RING0.rx * 1.2 / Z.sp);
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) for (let a = 0; a < Z.lots; a++) for (let b = 0; b < Z.lots; b++) {
      const u = (i + .5) * Z.sp - inner / 2 + (a + .5) * ls, v = (j + .5) * Z.sp - inner / 2 + (b + .5) * ls, x = Z.c[0] + u * ca - v * sa, z = Z.c[1] + u * sa + v * ca;
      if (!band(x, z) || r() < .12) continue;
      const w = ls * (.55 + r() * .32), d = ls * (.55 + r() * .32);
      if (!ok(x, z, Math.max(w, d) * .5) || nearMajor(x, z, 16 + Math.max(w, d) * .5)) continue;
      const zn = zoneOf(x, z) === 'civ' ? 'civ' : 'city', h = capNear(height(zn, x, z), x, z);
      out.push({ x, z, w, d, h, rot: -Z.ang, style: style(zn, h), district: districtOf(x, z) });
    } }
  { const m = majors.find((q) => q.name === 'ring'), P = m.pts; let acc = 0, next = 0;
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], L = Math.hypot(dx, dz); acc += L;
      if (acc < next) continue;
      const tx = dx / L, tz = dz / L, w = 16 + r() * 16, d = 14 + r() * 12; next = acc + w + 5 + r() * 8;
      if (low && r() < .4) continue;
      const off = m.w / 2 + 7 + d / 2, x = P[i][0] - tz * off, z = P[i][1] + tx * off;
      if (!ok(x, z, 6) || nearMajor(x, z, 7 + d / 2, m)) continue;
      const h = capNear(height('city', x, z), x, z);
      out.push({ x, z, w, d, h, rot: -Math.atan2(tz, tx), style: style('city', h), district: districtOf(x, z) });
    } }
  // 4) 删楼：新暗区、新路
  return out.filter((b) => { const rad = Math.max(b.w, b.d) * .5; return !inDark(b.x, b.z, rad + 4) && !v8roads.some((m) => m.name !== 'ring' && nearLine(m.pts, b.x, b.z, m.w / 2 + 6 + rad)); });
}

// ---------- 道路发光（一次绘制） ----------
// 次干道采用暖白灯，支路小街保持低亮度。
const GLOW = [['#ff9a3d', .5], ['#ffa24a', .4], ['#ffe0bc', .2], ['#cfe0ff', .035]];
const OVERVIEW_ARTERIES = new Set(['ring', 'radial', 'stub', 'shore', 'bridge']);
/** 直线小街只保留首尾两点（三角面省一个数量级）；弯路保持原采样 */
function simplify(rd) { return rd.cls >= 2 && !rd.y ? [rd.pts[0], rd.pts[rd.pts.length - 1]] : rd.pts; }
export function roadMesh(roads) {
  const P = [], UV = [], COL = [], MARK = [], IDX = []; let base = 0;
  const classes = [];
  const c = new THREE.Color();
  roads.forEach(rd => {
    const pts = simplify(rd), n = pts.length, [hex, k] = GLOW[rd.cls]; c.set(hex).multiplyScalar(k);
    const grid = ZONES[rd.zone], junctions = grid && rd.axis != null && rd.zone !== 'sub' ? grid : null;
    const angle = (junctions?.ang ?? 0) + (rd.axis === 0 ? Math.PI / 2 : 0);
    let u = junctions ? (pts[0][0] - grid.c[0]) * Math.cos(angle) + (pts[0][1] - grid.c[1]) * Math.sin(angle) : 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], L = Math.hypot(tx, tz) || 1;
      const nx = -tz / L * rd.w / 2, nz = tx / L * rd.w / 2, y = (rd.y ? rd.y[Math.round(i / (n - 1) * (rd.y.length - 1))] : 0) + .55 + rd.cls * .04;
      if (i) u += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      for (const s of [-1, 1]) {
        P.push(pts[i][0] + nx * s, y, pts[i][1] + nz * s);
        UV.push(u, s);
        COL.push(c.r, c.g, c.b);
        MARK.push(rd.w, junctions?.sp ?? 0);
        classes.push(rd.cls < 2 ? Number(!OVERVIEW_ARTERIES.has(rd.name)) : rd.cls);
      }
      if (i) IDX.push(base + (i - 1) * 2, base + (i - 1) * 2 + 1, base + i * 2, base + i * 2, base + (i - 1) * 2 + 1, base + i * 2 + 1);
    }
    base += n * 2;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aUV', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(COL, 3));
  g.setAttribute('aMark', new THREE.Float32BufferAttribute(MARK, 2));
  g.setAttribute('aRoadClass', new THREE.Float32BufferAttribute(classes, 1));
  g.setIndex(IDX);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCityFog: fogDensity, ...LAMP_U },
    vertexShader: `attribute vec2 aUV,aMark; attribute vec3 aCol; varying vec2 vUV,vMark; varying vec3 vCol; varying float vD; varying vec3 vW;
      ${HFOG_GLSL}
      void main(){ vUV = aUV; vMark = aMark; vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.); vW = (modelMatrix * vec4(position, 1.)).xyz; vD = hFogT(vW); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vUV,vMark; varying vec3 vCol; varying float vD; varying vec3 vW;
      ${LAMP_GLSL}
      float stripe(float p, float width, float aa) {
        return 1. - smoothstep(width - aa, width + aa, abs(p));
      }
      void main(){
        float v = vUV.y, av = abs(v);
        float ao = aoAt(vW.xz);
        vec3 c = vCol * (.42 + .58 * (1. - av * av)) * .1 + lampAt(vW.xz) * .7 * (1. - .5 * ao);
        vec3 toC = cameraPosition - vW; float dC = length(toC); vec2 dir = -toC.xz / max(length(toC.xz), 1e-3);
        float graze = pow(1. - clamp(toC.y / max(dC, 1.), 0., 1.), 2.);
        vec2 p = vW.xz;
        vec3 wet = lampAt(p + dir * 5.) + lampAt(p + dir * 12.) * .85
                 + lampAt(p + dir * 24.) * .58 + lampAt(p + dir * 42.) * .32;
        float nearRoad = 1. - smoothstep(65., 430., dC);
        float lateral = dot(p, vec2(dir.y, -dir.x));
        float gloss = .56 + .31 * sin(lateral * 1.48 + sin(vUV.x * .29)) + .13 * sin(lateral * 3.7);
        c += wet * graze * mix(.29, .37 + .62 * gloss, nearRoad) * (1. - .8 * ao);
        // 车道标线按像素覆盖率淡出；网格街道在相邻街道两侧留出过街位置。
        float side = v * vMark.x * .5, aa = max(fwidth(side) * .55, .025);
        float sidewalk = smoothstep(.76, .88, av);
        float curb = stripe(abs(side) - vMark.x * .45, .075, aa);
        float dash = stripe(mod(vUV.x + 4., 12.) - 6., 1.35, max(fwidth(vUV.x) * .6, .03));
        float center = stripe(side, .075, aa) * dash;
        float spacing = max(vMark.y, 1.);
        float junction = abs(mod(vUV.x + spacing * .5, spacing) - spacing * .5);
        float zebra = stripe(junction - 8.3, 1.65, max(fwidth(vUV.x) * .6, .03))
          * stripe(mod(side + .46, .92) - .46, .245, aa) * (1. - smoothstep(.65, .73, av)) * step(2., vMark.y);
        center *= max(1. - step(2., vMark.y), smoothstep(10., 12., junction));
        c += nearRoad * (mix(vec3(.007,.011,.017), vec3(.032,.025,.022), sidewalk)
          + (vec3(.13,.12,.105) + wet * .23) * max(zebra, max(curb * .68, center * .58)));
        gl_FragColor = vec4(c * vD, 1.); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2;
  return { mesh: m };
}

/** 路灯光点：按道路等级区分颜色、亮度和间距（主干道钠灯橙、密；小街冷白 LED、稀） */
// 快速路和主干道采用连续明亮的橙色钠灯，次干道用暖白灯，支路灯更暗也更稀。
const LAMP = [['#ffab55', 2.2, 24, 2, 5.5], ['#ffb562', 1.8, 28, 2, 4.8], ['#ffe2bf', 1.15, 34, 1, 3.6], ['#d9e6ff', .42, 54, 1, 3]];
export function lampData(roads, out = []) {
  const c = new THREE.Color(), r = rng(9);
  for (const rd of roads) {
    const [hex, k, sp, sides, size] = LAMP[rd.cls], P = rd.pts; c.set(hex).multiplyScalar(k);
    const spc = rd.zone === 'sub' ? sp * 1.6 : sp; let acc = 0, next = r() * spc;
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], L = Math.hypot(dx, dz);
      while (next <= acc + L) {
        const t = (next - acc) / L, x = P[i - 1][0] + dx * t, z = P[i - 1][1] + dz * t, nx = -dz / L, nz = dx / L;
        const y = (rd.y ? rd.y[Math.round((i - 1 + t) / (P.length - 1) * (rd.y.length - 1))] : 0) + 9;
        for (let s = 0; s < sides; s++) {
          const o = (sides === 2 ? (s ? 1 : -1) : 1) * (rd.w / 2 - 1.5);
          // 快速路 / 主干道是钠灯（亮度轻微起伏）；支路、小街按全城灯色构成（钠灯 55% / LED 35% / 荧光 7% / 彩色 3%）和幂律亮度
          const cc = rd.cls < 2 ? c.clone().multiplyScalar(.75 + r() * .5) : rd.cls === 2 ? c.clone().multiplyScalar(.8 + r() * .4) : lampColor(r, k * .9);
          out.push(x + nx * o, y, z + nz * o, cc.r, cc.g, cc.b, size);
        }
        next += spc;
      }
      acc += L;
    }
  }
  return out;
}
