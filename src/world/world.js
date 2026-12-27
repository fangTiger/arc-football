// 城市骨架：地理（海岸线、河、公园、城区分区）+ 路网（环路、放射主干道、滨海快速路、跨海大桥、外环、支路、小街）
// 单位：米。体育场在原点；北（-z）是海。路网是整座城市的骨架，街区和楼都按路网切分。
import * as THREE from 'three';
import { rng } from './kit.js';
import { LAMP_U, LAMP_GLSL } from './facade.js';
import { lampColor, HFOG_GLSL, fogDensity } from './atmos.js';
import { along, boxesOf, cutRoad, inPolygon, projectPoint, retainConnectedRoads, segmentsOf, snapRoadEnds } from './road-topology.js';
import { snowGLSL, snowUniforms } from './snow-cover.js';
import { inSite, lotOverlapsSite, siteBoundary, SITE_ROAD_WIDTH } from './site-footprint.js';
import { LAYOUT } from './catalog.js';
import { isMarketTrafficRoad, marketCrossing } from './market-crossing.js';
import { buildRoadSurface } from './road-surface.js';
export { ROAD_SURFACE_Y } from './road-surface.js';
export { roadDeadEnds } from './road-topology.js';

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
export function smooth(K, step = 15) {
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
  const xMin = x - distance, xMax = x + distance, zMin = z - distance, zMax = z + distance, box = boxesOf(points);
  const apart = at => box[at + 1] < xMin || box[at] > xMax || box[at + 3] < zMin || box[at + 2] > zMax;
  if (apart(0)) return false;
  for (let i = 1; i < points.length; i++) {
    if (i % 16 === 1 && apart(4 + (i >> 4) * 4)) { i += 15; continue; }
    const a = points[i - 1], b = points[i];
    if ((a[0] < xMin && b[0] < xMin) || (a[0] > xMax && b[0] > xMax) ||
        (a[1] < zMin && b[1] < zMin) || (a[1] > zMax && b[1] > zMax)) continue;
    if (Math.sqrt(segmentDistanceSq(a, b, x, z)) < distance) return true;
  }
  return false;
}
/** 多次查询“这一点附近有没有路”：先按 64 米方格找出候选，再逐条核对，结果与逐条查全部道路相同。 */
export function roadsNear(roads) {
  const size = 64, cells = new Map(), key = (i, j) => i * 4096 + j;
  for (const road of roads) for (let k = 1; k < road.pts.length; k++) {
    const [a, b] = [road.pts[k - 1], road.pts[k]], pad = road.w / 2;
    for (let i = Math.floor((Math.min(a[0], b[0]) - pad) / size); i <= Math.floor((Math.max(a[0], b[0]) + pad) / size); i++)
      for (let j = Math.floor((Math.min(a[1], b[1]) - pad) / size); j <= Math.floor((Math.max(a[1], b[1]) + pad) / size); j++) {
        const cell = cells.get(key(i, j));
        if (cell) cell.add(road); else cells.set(key(i, j), new Set([road]));
      }
  }
  return (x, z, radius) => {
    for (let i = Math.floor((x - radius) / size); i <= Math.floor((x + radius) / size); i++)
      for (let j = Math.floor((z - radius) / size); j <= Math.floor((z + radius) / size); j++)
        for (const road of cells.get(key(i, j)) ?? []) if (nearLine(road.pts, x, z, road.w / 2 + radius)) return true;
    return false;
  };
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

const [goldX, goldZ] = LAYOUT.find(place => place.id === 'gold').pos;
// 金冠东南向视廊允许低层沿街楼，并为总览视线留出高度净空。
export function goldSightlineHeight(x, z, shoulder) {
  const dx = x - (goldX - 6.6), dz = z - (goldZ - 20.8);
  const along = (dx + dz) * Math.SQRT1_2, across = Math.abs(dx - dz) * Math.SQRT1_2;
  return along > 0 && along < 190 && across < shoulder
    ? 58 + .43 * Math.max(0, along - shoulder) : Infinity;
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
const BELT = { x: 0, z: 700, rx: 2450, rz: 1980 };
export const insideCityBelt = ([x, z]) => ((x - BELT.x) / BELT.rx) ** 2 + ((z - BELT.z) / BELT.rz) ** 2 < 1;
export const isGeographicRoadEnd = ([x, z], road) => road.name === 'bridge' ||
  (road.name === 'yard-road' && z < PORT.z0 + 12) ||
  (road.name === 'shore' && Math.abs(x) > 6100);

const waterBoundary = ([a, b]) => [...a, ...b.slice().reverse(), a[0]];
const rectangle = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];

function waterBanks(line, offset) {
  return [-1, 1].map(side => line.map(([x, z], i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    return [x - dz / len * offset * side, z + dx / len * offset * side];
  }));
}

function districtBoundaries() {
  return [
    ['port', rectangle(PORT.x0 - 30, PORT.z0 - 40, PORT.x1 + 30, PORT.z1 + 40)],
    ...['cbd', 'mkt', 'civ'].map(key => {
      const { c, r } = ZONES[key];
      return [key, ellipse(...c, r, r)];
    }),
    ...['city', 'sub'].map(key => [key, ellipse(0, 300, ZONES[key].r * 1.15, ZONES[key].r, key === 'city' ? 40 : 80)]),
  ];
}

/**
 * 生成路网。场地与边界共用道路中心线坐标，贴边裁切即可形成路口。
 * 返回道路、主要线路，以及可供缺口诊断使用的规划障碍判定。
 */
export function buildNetwork(clear = [], { quality = 'high' } = {}) {
  const roads = [], add = (pts, cls, extra = {}) => roads.push({ w: ROAD_W[cls], ...extra, pts, cls });
  const sites = clear.filter(site => !Array.isArray(site));
  const circles = clear.filter(Array.isArray);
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
  add(shore, 0, { name: 'shore' });
  // 4) 外环快速路（只取陆地上的一段弧）
  for (const seg of clip(ellipse(BELT.x, BELT.z, BELT.rx, BELT.rz, 22), (x, z) => z > coastBase(x) + 160)) add(seg, 0, { name: 'belt' });
  // 5) 跨海大桥：北向放射路的延长线，桥面中部拱起
  const bridge = [], by = []; const z0 = coastBase(-300) + 75, z1 = ISLAND.cz + ISLAND.rz * .99;
  for (let i = 0; i <= 90; i++) { const t = i / 90; bridge.push([-300 + Math.sin(t * Math.PI) * 60, z0 + (z1 - z0) * t]); by.push(3 + 30 * Math.sin(t * Math.PI)); }
  add(bridge, 0, { y: by, name: 'bridge' });
  // 7) 不全是正交网格——沿内河两岸的弧形路（次干道）、一条斜穿城南的林荫大道、港口立交（喇叭形：一个环形匝道 + 两条弧形匝道）
  const banks = waterBanks(CANAL, CANAL_W / 2 + 13);
  const riverBanks = waterBanks(RIVER, RIVER_W / 2 + 12);
  const canal = waterBoundary(banks);
  const parkLoops = PARKS.map(({ cx, cz, rx, rz }) => ellipse(cx, cz, rx + 9, rz + 9));
  const railLoop = siteBoundary({ x: RAIL.cx, z: RAIL.cz, sin: Math.sin(RAIL.ang), cos: Math.cos(RAIL.ang),
    left: -RAIL.len / 2 - 10, right: RAIL.len / 2 + 10, back: -RAIL.wid / 2 - 10, front: RAIL.wid / 2 + 10 });
  const river = waterBoundary(riverBanks);
  const track = waterBoundary(waterBanks(RAIL_LINE, 14));
  const dark = [canal, river, ...parkLoops, railLoop, track];
  const [dockX, dockZ] = LAYOUT.find(place => place.id === 'dock').pos;
  const docks = rectangle(dockX - 46, dockZ - 13, dockX + 46, dockZ + 28);
  const siteLoops = sites.map(site => siteBoundary(site, SITE_ROAD_WIDTH / 2));
  const reserved = [docks, ...circles.map(([x, z, r]) => ellipse(x, z, r * .85, r * .85, 12))];
  const ring = roads[0].pts;
  const districts = districtBoundaries();
  const coast = [...new Set([...COAST.map(([x]) => x), PORT.x0, PORT.x1])]
    .sort((a, b) => a - b).flatMap(x => x === PORT.x0
      ? [[x, coastBase(x) + 8], [x, PORT.z0 + 8]] : x === PORT.x1
        ? [[x, PORT.z0 + 8], [x, coastBase(x) + 8]] : [[x, coastZ(x) + 8]]);
  const boundaries = [...dark, ...siteLoops, ...reserved, ring, ...districts.map(([, pts]) => pts), coast].flatMap(segmentsOf);
  const onStreetLand = (x, z) => land(x, z) && !inRiver(x, z, 6);
  const blocked = (x, z, except) => inPolygon(ring, x, z) ||
    dark.some(poly => poly !== except && inPolygon(poly, x, z)) ||
    siteLoops.some(poly => poly !== except && inPolygon(poly, x, z)) ||
    reserved.some(poly => inPolygon(poly, x, z));
  const addCut = (pts, cls, extra, keep) => {
    for (const run of cutRoad(pts, boundaries, keep)) add(run, cls, extra);
  };
  for (const bank of banks) addCut(bank, 2, { name: 'canal', v8: true }, (x, z) => onStreetLand(x, z) && !blocked(x, z, canal));
  addCut(bez([-700, 1250], [350, 950], [1300, 300], 16), 1, { name: 'diag', v8: true },
    (x, z) => onStreetLand(x, z) && !blocked(x, z));
  {
    const jx = 760, jz = coastBase(760) + 75, cx = jx - 44, cz = jz + 40, R = 30, loop = [];
    for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 - .2 + i / 40 * (Math.PI * 1.75); loop.push([cx + Math.cos(-a) * R, cz + Math.sin(-a) * R]); }
    add(loop, 0, { name: 'ramp', w: 9, v8: true });
    add(bez([jx - 6, jz + 95], [jx + 30, jz + 40], [jx + 140, jz + 2], 8), 0, { name: 'ramp', w: 9, v8: true });
    add(bez([jx - 160, jz + 3], [jx - 70, jz + 8], [jx - 10, jz + 60], 8), 0, { name: 'ramp', w: 9, v8: true });
  }
  // 大道与场地相遇时也沿场地边界接续。
  const main = roads.splice(0);
  for (const road of main) {
    if (road.y || road.name === 'ring') roads.push(road);
    else addCut(road.pts, road.cls, road, (x, z) => !sites.some(site => inSite(site, x, z, SITE_ROAD_WIDTH / 2)));
  }
  const majorNames = new Set(roads.map(road => road.name));

  // 沿海岸和河岸设街道，让短巷在水边也有横向接续。
  addCut(COAST.map(([x, z]) => [x, z + 21]), 3, { name: 'waterfront' },
    (x, z) => onStreetLand(x, z) && !blocked(x, z));
  for (const bank of riverBanks) addCut(bank, 3, { name: 'riverbank' },
    (x, z) => onStreetLand(x, z) && !blocked(x, z, river));

  for (const poly of [...parkLoops, railLoop]) addCut(poly, 3, { name: 'dark-edge' },
    (x, z) => onStreetLand(x, z) && !blocked(x, z, poly));
  const zoneAt = (x, z) => districts.find(([, poly]) => inPolygon(poly, x, z))?.[0];
  districts.forEach(([zone, poly], i) => {
    if (zone === 'sub') return;
    addCut(poly, 3, { name: 'district-edge', zone }, (x, z) =>
      onStreetLand(x, z) && !blocked(x, z) && !districts.slice(0, i).some(([, p]) => inPolygon(p, x, z)));
  });
  sites.forEach((site, i) => add(siteLoops[i], 3, { name: 'site-edge', site: site.id, w: SITE_ROAD_WIDTH }));

  // 港区使用原堆场的集卡车道与少量横向通路，避开场桥的作业排位。
  for (const z of [PORT.z0 + 100, PORT.z0 + 220]) {
    addCut([[PORT.x0, z], [PORT.x1, z]], 2, { name: 'yard-road', zone: 'port', w: 14 },
      (x, z) => onStreetLand(x, z) && !blocked(x, z));
  }
  for (const x of [PORT.x0 + 18, 642, 905, PORT.x1 - 22]) {
    addCut([[x, PORT.z0 + 8], [x, coastBase(x) + 112]], 3, { name: 'yard-road', zone: 'port' },
      (x, z) => onStreetLand(x, z) && !blocked(x, z));
  }
  const grids = ZONES;
  for (const [zone, { c: [cx, cz], r, ang, sp }] of Object.entries(grids)) {
    if (quality === 'low' && zone === 'sub') continue;
    const range = (zone === 'city' || zone === 'sub' ? r * 1.17 : r + sp);
    const n = Math.ceil(range / sp), cos = Math.cos(ang), sin = Math.sin(ang);
    const point = (u, v) => [cx + u * cos - v * sin, cz + u * sin + v * cos];
    for (let axis = 0; axis < 2; axis++) for (let line = -n; line <= n; line++) {
      const p = line * sp;
      const pts = axis ? [point(-range, p), point(range, p)] : [point(p, -range), point(p, range)];
      const cls = line % (zone === 'sub' ? 4 : 3) === 0 ? 2 : 3;
      addCut(pts, cls, { zone, line, axis }, (x, z) => zoneAt(x, z) === zone && onStreetLand(x, z) && !blocked(x, z));
    }
  }

  // 只有整条边界环都落在同一个格子内时，才需要一条短接入街。
  const pending = roads.filter(road => road.site);
  for (const loop of pending) {
    const a = loop.pts[0], c = loop.pts[2];
    const x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2;
    const neighbors = roads.filter(road => !road.site && !road.y && nearLine(road.pts, x, z, 210));
    if (neighbors.some(road => [road.pts[0], road.pts.at(-1)].some(point => distToLine(loop.pts, ...point) < .001))) continue;
    let best, shortest = Infinity;
    for (const { a, b } of segmentsOf(loop.pts)) for (const t of [.5, .25, .75]) {
      const point = along(a, b, t);
      for (const road of neighbors) for (const { a: c, b: d } of segmentsOf(road.pts)) {
        const end = along(c, d, projectPoint(point, c, d));
        const length = Math.hypot(point[0] - end[0], point[1] - end[1]);
        if (length > .1 && length < shortest && cutRoad([point, end], boundaries,
          (x, z) => onStreetLand(x, z) && !blocked(x, z)).some(run => Math.hypot(
            run[0][0] - run.at(-1)[0], run[0][1] - run.at(-1)[1]) >= length - .001)) {
          shortest = length;
          best = [point, end];
        }
      }
    }
    if (best) add(best, 3, { name: 'site-link' });
  }

  const connected = retainConnectedRoads(snapRoadEnds(roads), isGeographicRoadEnd);
  const allowGap = ({ from, to, roads: [road] }) => cutRoad([from, to], boundaries, (x, z) =>
    !onStreetLand(x, z) || blocked(x, z) || (road.axis !== undefined && zoneAt(x, z) !== road.zone)).length > 0;
  return { roads: connected, majors: connected.filter(road => majorNames.has(road.name)), allowGap };
}

// 道路与旋转楼块分别投影到楼块两轴及道路法线上，保留斜交街道旁的临街空间。
function roadTouchesLot(road, lot) {
  const { x, z, w, d, rot } = lot, pad = road.w / 2 + 1.4;
  if (!nearLine(road.pts, x, z, Math.hypot(w, d) / 2 + pad)) return false;
  const c = Math.cos(rot), s = Math.sin(rot), halfW = w / 2 + pad, halfD = d / 2 + pad;
  for (let i = 1; i < road.pts.length; i++) {
    const [ax, az] = road.pts[i - 1], [bx, bz] = road.pts[i];
    const xMid = (ax + bx) / 2 - x, zMid = (az + bz) / 2 - z;
    const dx = (bx - ax) / 2, dz = (bz - az) / 2;
    const u = xMid * c - zMid * s, v = xMid * s + zMid * c;
    const du = dx * c - dz * s, dv = dx * s + dz * c;
    if (Math.abs(u) <= halfW + Math.abs(du) && Math.abs(v) <= halfD + Math.abs(dv) &&
        Math.abs(du * v - dv * u) <= halfW * Math.abs(dv) + halfD * Math.abs(du)) return true;
  }
  return false;
}

/**
 * 地块与楼：方格网的每个街区切成若干地块；主干道两侧另外沿路排一列“沿街楼”，楼的朝向跟着路走（弧线路段两侧的楼也跟着弯）。
 * @returns {{x,z,w,d,h,rot,style,district}[]}
 */
export function buildLots(majors, clear = [], { quality = 'high', seed = 21, roads = majors } = {}) {
  let r = rng(seed); const out = [], low = quality === 'low';
  // 先按外侧环线生成街区，固定金融区和屏幕所在楼宇的位置。
  // 用独立种子填充内环外侧的带状区，最后剔除压到暗区或道路的楼宇。
  const v8roads = majors.filter((m) => m.v8), phantom = { pts: ellipse(0, 0, RING0.rx, RING0.rz), w: ROAD_W[1], name: 'ring' };
  let list = [phantom, ...majors.filter((m) => !m.v8)];
  const nearMajor = (x, z, pad, skip) => list.some((m) => m !== skip && m.name !== 'bridge' && nearLine(m.pts, x, z, m.w / 2 + pad));
  let inR = (x, z) => (x / (RING0.rx * 1.1)) ** 2 + (z / (RING0.rz * 1.1)) ** 2 < 1;
  const ok = (x, z, rad) => onLand(x, z, rad) && !inPark(x, z) && !inR(x, z) && !clear.some(site => Array.isArray(site)
    ? Math.hypot(x - site[0], z - site[1]) < site[2] + rad
    : inSite(site, x, z, SITE_ROAD_WIDTH + rad));
  const height = (zn, x, z) => {
    const D = density(x, z), q = r();
    if (zn === 'cbd') return 34 + Math.pow(q, 1.6) * 240 * D;
    if (zn === 'mkt') return 6 + q * 16;
    if (zn === 'civ') return 10 + q * 26;
    if (zn === 'city') return r() < .05 * (1 + 4 * D) ? 56 + q * 80 * (.4 + D) : 7 + q * (10 + 46 * D);
    return 5 + q * 6;
  };
  // 体育场周边（约 2 倍环路范围内）限高，楼不挡体育场；越近越矮
  const capNear = (h, x, z) => {
    const e = Math.hypot(x / RING.rx, z / RING.rz);
    return Math.min(h, e < 2.3 ? 14 + (e - 1) * 16 : Infinity, goldSightlineHeight(x, z, 32));
  };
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
  const primary = new Set(majors);
  const local = roads.filter(road => !road.y && !primary.has(road));
  const viewSites = clear.filter(site => site.viewEnd);
  return out.filter(lot => {
    const { x, z, w, d } = lot;
    const rad = Math.max(w, d) / 2;
    return !inDark(x, z, rad + 4) &&
      !clear.some(site => !Array.isArray(site) && inSite(site, x, z, SITE_ROAD_WIDTH + Math.hypot(w, d) / 2)) &&
      !viewSites.some(site => lotOverlapsSite(site, lot, 0, site.viewEnd)) &&
      !v8roads.some(road => road.name !== 'ring' && nearLine(road.pts, x, z, road.w / 2 + 6 + rad)) &&
      !local.some(road => roadTouchesLot(road, lot));
  });
}

// ---------- 连续道路与独立架空桥面（一次绘制） ----------
export function roadMesh(roads, { quality = 'high', aside } = {}) {
  const { geometry, texture, ready, info } = buildRoadSurface(roads, {
    aside, low: quality === 'low',
    bakedCrossing(road) {
      if (!isMarketTrafficRoad(road)) return undefined;
      const { fraction } = marketCrossing(road);
      return fraction * road.pts.slice(1).reduce((total, [x, z], i) => total +
        Math.hypot(x - road.pts[i][0], z - road.pts[i][1]), 0);
    },
  });
  const material = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    uniforms: { uCityFog: fogDensity, ...LAMP_U, ...snowUniforms(), uRoadAtlas: { value: texture }, uRoadMood: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec2 aRoadUV; attribute vec3 aRoadStyle;
      varying vec2 vRoadUV; varying vec3 vRoadStyle; varying vec3 vW; varying float vD;
      ${HFOG_GLSL}
      void main() {
        vRoadUV = aRoadUV; vRoadStyle = aRoadStyle;
        vW = (modelMatrix * vec4(position, 1.)).xyz; vD = hFogT(vW);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
    fragmentShader: `varying vec2 vRoadUV; varying vec3 vRoadStyle; varying vec3 vW; varying float vD;
      uniform sampler2D uRoadAtlas; uniform vec3 uRoadMood;
      ${snowGLSL}
      ${LAMP_GLSL}
      float roadNoise(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      void main() {
        vec2 p = vW.xz;
        vec3 eye = cameraPosition - vW;
        float dist = length(eye);
        float detail = 1. - smoothstep(75., 375., dist);
        float deck = step(.5, vRoadStyle.x) * (1. - step(1.5, vRoadStyle.x));
        float decal = step(1.5, vRoadStyle.x);
        float surface = 1., curb = 0., curbLip = 0., roadClass = vRoadStyle.y;
        if (vRoadStyle.x < .5) {
          vec2 mask = texture2D(uRoadAtlas, vRoadUV).rg;
          if (mask.r < .19) discard;
          surface = smoothstep(.75, .94, mask.r);
          curb = max(0., smoothstep(.46, .6, mask.r) - surface);
          // 路缘顶面亮边下留一道窄阴面，低机位也能读出石材高差。
          float aa = max(fwidth(mask.r) * .65, .012);
          curbLip = (1. - smoothstep(.022, .022 + aa, abs(mask.r - .75))) * (1. - smoothstep(.075, .25, aa));
          curb *= 1. - .86 * (1. - smoothstep(.023, .023 + aa, abs(mask.r - .81)));
          roadClass = mask.g;
        } else if (decal > 0. && (detail < .01 ||
          (vRoadStyle.x > 3.5 && abs(mod(vRoadUV.x + 4., 12.) - 6.) > 1.35) ||
          (vRoadStyle.x > 2.5 && vRoadStyle.x < 3.5 && abs(mod(vRoadUV.y + .475, .95) - .475) > .22))) discard;
        float ao = aoAt(p);
        vec3 pool = lampAt(p);
        float high = smoothstep(18., 100., eye.y);
        float grazing = 1. - clamp(eye.y / max(dist, 1.), 0., 1.);
        vec3 wet = pool;
        if (high > 0.) {
          vec2 dir = -eye.xz / max(length(eye.xz), 1e-3);
          vec3 spread = lampAt(p + dir * 5.) + lampAt(p + dir * 12.) * .85
                      + lampAt(p + dir * 24.) * .58 + lampAt(p + dir * 42.) * .32;
          wet = mix(pool, spread, high);
        }
        float grainFade = 1. - smoothstep(.06, .31, max(length(dFdx(p)), length(dFdy(p))));
        float grain = (roadNoise(floor(p * 11.)) - .5) * grainFade;
        vec3 asphalt = vec3(.019, .0195, .024) * (1. + grain * .22);
        vec2 joint = abs(fract(p / vec2(1.5, .78) + .5) - .5);
        float seam = 1. - smoothstep(.009, .04 + length(fwidth(p)) * .12, min(joint.x, joint.y));
        vec3 pavement = vec3(.041, .036, .034) * (1. - seam * detail * .22);
        vec3 c = mix(pavement, asphalt, surface);
        c = mix(c, vec3(.079, .069, .063), curb * detail * .68);
        c *= 1. - ao * .34;
        c += pool * (1. - .48 * high * (1. - smoothstep(260., 900., dist))) * mix(.50, .66, surface) * (1. - .5 * ao) * (1. + grain * .55 - seam * detail * .30 * (1. - surface));
        c += wet * grazing * grazing * mix(.43, .29, high) * (1. - .8 * ao) * (1. + uRoadMood.x * .84);
        // 俯瞰时视线较陡，用既有灯色的扩散亮带保留湿面辨识度。
        c += uRoadMood.x * surface * (vec3(.002, .005, .011) + wet * mix(.24, .53, high) * (1. - .55 * ao));
        c *= 1. - max(0., uRoadMood.x) * surface * .05 * (1. - smoothstep(.024, .11, dot(c, vec3(.3, .5, .2))));
        // 涟漪只在镜头能分辨的沥青表面展开，远景保留稳定倒影。
        if (uRoadMood.y > .01 && dist < 120. && surface > .8 && decal < .5) {
          vec2 cell = p * .47;
          float seed = roadNoise(floor(cell));
          float age = fract(seed * 9.5 + uRoadMood.z * .73);
          vec2 center = vec2(.2 + seed * .6, .2 + fract(seed * 6.3) * .6);
          float ring = abs(length(fract(cell) - center) - (.025 + age * .25));
          float edge = max(.015, length(fwidth(cell)));
          c += (vec3(.10, .17, .24) + pool * .48) * (1. - smoothstep(.012, .012 + edge, ring))
            * (1. - age) * (1. - smoothstep(42., 120., dist)) * step(.64, seed) * uRoadMood.y * .28;
        }
        c += (vec3(.066, .057, .044) + .38 * pool) * curbLip * detail * (1. - high) * (1. - .5 * ao);
        if (uSnow > 0. && decal < .5) {
          float shoulderSnow = max(curb, 1. - surface);
          c = mix(c, snowTint(pool), uSnow * shoulderSnow * snowPatch(p) * .83);
        }
        // ROAM_ROAD_SURFACE
        float paint = decal * vRoadStyle.z;
        if (deck > 0.) {
          float along = mod(vRoadUV.x + 4., 12.) - 6.;
          float aa = max(fwidth(vRoadUV.y) * .64, .015);
          float edge = 1. - smoothstep(.04, .09 + aa, abs(abs(vRoadUV.y) - vRoadStyle.z * .44));
          float center = (1. - smoothstep(.06, .09 + aa, abs(vRoadUV.y))) *
            (1. - smoothstep(1.3, 1.4 + fwidth(vRoadUV.x), abs(along)));
          paint = max(edge * .45, center * .45);
        }
        c += (vec3(.16, .142, .117) + pool * .27) * paint * detail;
        gl_FragColor = vec4(c * vD, 1.);
      }` });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'city-road-surface';
  mesh.frustumCulled = false;
  return { mesh, info, ready };
}

/** 路灯光点：按道路等级区分颜色、亮度和间距（主干道钠灯橙、密；小街冷白 LED、稀） */
// 快速路和主干道采用连续明亮的橙色钠灯，次干道用暖白灯，支路灯更暗也更稀。
const LAMP = [['#ffab55', 2.2, 24, 2, 5.5], ['#ffb562', 1.8, 28, 2, 4.8], ['#ffe2bf', 1.15, 34, 1, 3.6], ['#d9e6ff', .42, 54, 1, 3]];
/**
 * 灯色按整条街决定，不逐盏跳色：主干道保持钠灯琥珀，水边青蓝，金融区冷白，市集区品红间青，
 * 普通小街约三成是白光 LED。返回 [颜色, 强度]，空值表示沿用原灯色。
 */
export function streetHue(road, pick) {
  if (road.cls < 2) return null;
  if (['riverbank', 'canal', 'waterfront'].includes(road.name)) return ['#1583ff', 1.25];
  if (road.zone === 'cbd') return pick < .7 ? ['#b4d2ff', 1.6] : ['#4fc8ff', 1.5];
  if (road.zone === 'mkt') return pick < .36 ? ['#ff5fa2', .78] : pick < .74 ? ['#ffab5c', 1.1] : ['#45d4e8', 1.05];
  if (road.zone === 'port') return ['#7fd4ff', 1];
  if (road.zone === 'civ') return pick < .4 ? ['#dfe9ff', .9] : null;
  return pick < .3 ? ['#cfe0ff', .8] : null;
}
/** plain 为真时用未分区的原灯色，供街景烘焙核对；灯的位置两者完全相同。 */
export function lampData(roads, out = [], ranges, { plain = false } = {}) {
  const c = new THREE.Color(), hue = new THREE.Color(), r = rng(9), pick = rng(4127);
  for (const rd of roads) {
    const [hex, k, sp, sides, size] = LAMP[rd.cls], P = rd.pts, street = plain ? null : streetHue(rd, pick()); c.set(hex).multiplyScalar(k);
    if (street) hue.set(street[0]).multiplyScalar(street[1]);
    const start = out.length;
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
          if (street) cc.copy(hue).multiplyScalar(.8 + .4 * ((i * 7 + s * 3) % 5) / 4);
          out.push(x + nx * o, y, z + nz * o, cc.r, cc.g, cc.b, size);
        }
        next += spc;
      }
      acc += L;
    }
    ranges?.push({ start, end: out.length, sides, road: rd });
  }
  return out;
}
