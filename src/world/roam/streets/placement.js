// 街景摆放计划：把城市布局换算成楼体、店铺和街道设施的位置。纯函数，不依赖三维场景，烘焙脚本与运行时共用。
import { rng } from '../../kit.js';
import { inSite, siteUV, SITE_ROAD_WIDTH } from '../../site-footprint.js';

export const BASE = .7;            // 人行道面高度，店铺地面与它齐平
export const GROUND_FLOOR = 4.6;   // 首层店铺高度
export const CAP = 1.2;            // 檐口高度
export const SHOP_WIDTH = 7.2;     // 店铺模型的原始开间
export const BAY = 3.2;            // 楼面开间的原始宽度
export const FLOOR = { punched: 3.3, balcony: 3.3, curtain: 4, podium: 4.5 };
export const WALLS = ['brick', 'tile', 'concrete', 'clad', 'stone'];
// 店名顺序与零件库里的招牌模型一致；style 是店内主体，wall 和 light 是店内主色与灯色。
export const SHOPS = [
  { zh: '夜间汇兑', en: 'NIGHT FX', style: 'counter', cool: 0, wall: '#4a7062', light: '#ffdcae' }, { zh: '金店', en: 'GOLD', style: 'plinth', cool: 0, wall: '#80504a', light: '#ffd49a' },
  { zh: '面馆', en: 'NOODLES', style: 'counter', cool: 0, wall: '#a8644c', light: '#ffce9e' }, { zh: '钥匙铺', en: 'KEYS', style: 'plinth', cool: 1, wall: '#62798a', light: '#e8f0ff' },
  { zh: '咖啡', en: 'COFFEE', style: 'counter', cool: 0, wall: '#a08468', light: '#ffcd9c' }, { zh: '游戏厅', en: 'ARCADE', style: 'lounge', cool: 0, wall: '#665494', light: '#e6b4ff' },
  { zh: '药房', en: 'PHARMACY', style: 'shelf', cool: 1, wall: '#dce8e0', light: '#eefff8' }, { zh: '便利店', en: '24H MART', style: 'shelf', cool: 0, wall: '#e4e6e8', light: '#f4f8ff' },
  { zh: '唱片行', en: 'RECORDS', style: 'shelf', cool: 1, wall: '#4c767c', light: '#c4ecff' }, { zh: '糖水', en: 'DESSERT', style: 'counter', cool: 0, wall: '#dcb0b6', light: '#ffe2e0' },
  { zh: '报刊亭', en: 'NEWS', style: 'shelf', cool: 1, wall: '#bc9c60', light: '#ffe9c0' }, { zh: '放映厅', en: 'CINEMA', style: 'lounge', cool: 0, wall: '#743c40', light: '#ffb8a0' },
  { zh: '花店', en: 'FLORIST', style: 'plinth', cool: 1, wall: '#a0b498', light: '#fff4e2' }, { zh: '茶餐厅', en: 'DINER', style: 'counter', cool: 0, wall: '#a0c4b4', light: '#fff3da' },
];

const WALK = 5.6;                  // 补建店铺离路缘的人行道宽度
const seedOf = (x, z) => Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663);
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

/**
 * 平面索引：把物体按外框登记到方格，按点取出附近的候选，次序与登记次序一致。
 * @param {(item: object) => [number, number, number, number]} boxOf 物体外框 [x0, z0, x1, z1]
 * @param {number} margin 外框四周多登记的距离，查询半径不能超过它
 */
export function spatial(boxOf, margin, items = [], cell = 32) {
  const cells = new Map(), none = [], key = (i, k) => (i + 2048) * 4096 + k + 2048;
  const add = item => {
    const [x0, z0, x1, z1] = boxOf(item);
    for (let i = Math.floor((x0 - margin) / cell); i <= Math.floor((x1 + margin) / cell); i++) for (let k = Math.floor((z0 - margin) / cell); k <= Math.floor((z1 + margin) / cell); k++) {
      const at = key(i, k), list = cells.get(at);
      if (list) list.push(item); else cells.set(at, [item]);
    }
    return item;
  };
  for (const item of items) add(item);
  return { add, near: (x, z) => cells.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? none };
}
export const pointBox = ({ x, z }) => [x, z, x, z];
export const roadBox = ({ a, b, w }) => [Math.min(a[0], b[0]) - w / 2, Math.min(a[1], b[1]) - w / 2, Math.max(a[0], b[0]) + w / 2, Math.max(a[1], b[1]) + w / 2];
export const lotBox = ({ x, z, w, d }) => { const r = Math.hypot(w, d) / 2; return [x - r, z - r, x + r, z + r]; };

/** 点到路段边缘的距离，负数表示在路面上。 */
export function roadGap(x, z, { a, b, w }) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) - w * .5;
}

/** 点到旋转矩形边缘的距离，负数表示在矩形内。 */
export function lotGap(x, z, lot) {
  const c = Math.cos(lot.rot), s = Math.sin(lot.rot), dx = x - lot.x, dz = z - lot.z;
  const u = Math.abs(dx * c - dz * s) - lot.w / 2, v = Math.abs(dx * s + dz * c) - lot.d / 2;
  return Math.max(u, v) < 0 ? Math.max(u, v) : Math.hypot(Math.max(u, 0), Math.max(v, 0));
}

/** 到原点椭圆边缘的近似距离，椭圆内为负。 */
export function ellipseGap(x, z, [rx, rz]) {
  const k = Math.hypot(x / rx, z / rz);
  return (k - 1) * Math.max(k, 1e-3) / Math.max(1e-6, Math.hypot(x / (rx * rx), z / (rz * rz)));
}

/** 到岸线、运河或体育场广场的距离，不能布置的一侧为负。岸线按 x 递增排列；没有数据时视为全是陆地。 */
export function landGap(coast, x, z, canal) {
  if (canal) {
    let gap = landGap(coast, x, z);
    for (let i = 1; i < canal.points.length; i++) gap = Math.min(gap, roadGap(x, z, { a: canal.points[i - 1], b: canal.points[i], w: canal.w }));
    if (canal.plaza) gap = Math.min(gap, ellipseGap(x, z, canal.plaza));
    // 外城另有河道、铁路、公园和港口：折线、椭圆或矩形
    for (const { points, w, oval, rect } of canal.more ?? []) {
      if (oval) gap = Math.min(gap, ellipseGap(x - oval[0], z - oval[1], [oval[2], oval[3]]));
      else if (rect) gap = Math.min(gap, lotGap(x, z, rect));
      else for (let i = 1; i < points.length; i++) gap = Math.min(gap, roadGap(x, z, { a: points[i - 1], b: points[i], w }));
    }
    return gap;
  }
  if (!coast?.length) return Infinity;
  const i = Math.max(1, coast.findIndex(point => point[0] >= x)), [ax, az] = coast[i - 1], [bx, bz] = coast[i];
  return z - az - (bz - az) * (x - ax) / (bx - ax);
}

export function flattenRoads(roads, { x, z, r }) {
  const result = [];
  for (const { pts, a, b, w, cls = 3, y, zone } of roads) {
    if (y || zone === 'sub' || zone === 'port') continue;
    const line = pts ?? [a, b];
    for (let i = 1; i < line.length; i++) {
      const segment = { a: line[i - 1], b: line[i], w, cls };
      if (roadGap(x, z, segment) < r) result.push(segment);
    }
  }
  return result;
}

/** 四个立面。局部 +z 朝外，+x 沿墙，与 three.js 绕 Y 轴旋转的方向一致。 */
export function facesOf({ x, z, w, d, rot }) {
  return [0, 1, 2, 3].map(i => {
    const yaw = rot + i * Math.PI / 2, nx = Math.sin(yaw), nz = Math.cos(yaw), half = (i % 2 ? w : d) / 2;
    return { x: x + nx * half, z: z + nz * half, nx, nz, yaw, width: i % 2 ? d : w };
  });
}

/** 小街的行车路线：截取道路在街景附近的连续段，太短的不走车。主干道已有城市车流。 */
export function driveLines(roads, { x, z, r }) {
  const lines = [];
  for (const { pts, a, b, w, cls = 3, y, zone } of roads) {
    if (y || zone === 'sub' || zone === 'port' || cls < 2) continue;
    const line = pts ?? [a, b];
    let part = [];
    const close = () => {
      const length = part.reduce((sum, point, i) => sum + (i ? Math.hypot(point[0] - part[i - 1][0], point[1] - part[i - 1][1]) : 0), 0);
      if (length > 110) lines.push({ w, points: part });
      part = [];
    };
    for (let i = 1; i < line.length; i++) {
      const steps = Math.max(1, Math.ceil(Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) / 12));
      for (let k = i > 1 ? 1 : 0; k <= steps; k++) {
        const px = line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k / steps, pz = line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k / steps;
        if (Math.hypot(px - x, pz - z) < r + 70) part.push([px, pz]);
        else close();
      }
    }
    close();
  }
  return lines;
}

function facesStreet(face, roads) {
  let hits = 0;
  for (const across of [-.3, 0, .3]) {
    const x = face.x + face.nz * face.width * across, z = face.z - face.nx * face.width * across;
    for (let out = 1; out < 24; out += 1.5) {
      const px = x + face.nx * out, pz = z + face.nz * out;
      if (roads.near(px, pz).some(road => roadGap(px, pz, road) < 0)) { hits++; break; }
    }
  }
  return hits > 1;
}

// 紧贴着同高或更高邻楼的立面看不见，不生成零件。
function covered(face, { x, z, h }, lots) {
  return [-.42, 0, .42].every(across => {
    const px = face.x + face.nz * face.width * across + face.nx * .5, pz = face.z - face.nx * face.width * across + face.nz * .5;
    return lots.near(px, pz).some(lot => (lot.x !== x || lot.z !== z) && lot.h >= h - .1 && lotGap(px, pz, lot) < 0);
  });
}

const insideCorridor = (site, x, z, pad) => {
  const [u, v] = siteUV(site, x, z), [door] = siteUV(site, ...site.entry[0]);
  return Math.abs(u - door) < 24 + pad && v > 0 && v < site.front + 58;
};

/** 沿空地边缘补临街楼（默认 5–9 层），底层开店；避开现有楼、道路、场所用地和场所正面的视线。 */
export function infillLots({ lots, roads, sites, coast, canal, area, floors: [least, spread] = [4, 5], inside = () => true }) {
  const placed = [], random = rng(4177), lotsAt = spatial(lotBox, 3, lots), placedAt = spatial(lotBox, 1), roadsAt = spatial(roadBox, WALK, roads);
  const free = lot => {
    const nu = Math.ceil(lot.w / 3), nv = Math.ceil(lot.d / 3), c = Math.cos(lot.rot), s = Math.sin(lot.rot);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = (i / nu - .5) * lot.w, v = (j / nv - .5) * lot.d, x = lot.x + u * c + v * s, z = lot.z - u * s + v * c;
      if (roadsAt.near(x, z).some(road => roadGap(x, z, road) < WALK - .3)) return false;
      if (lotsAt.near(x, z).some(other => lotGap(x, z, other) < 2.5) || placedAt.near(x, z).some(other => lotGap(x, z, other) < -.05)) return false;
      if (sites.some(site => inSite(site, x, z, SITE_ROAD_WIDTH) || insideCorridor(site, x, z, 0)) || landGap(coast, x, z, canal) < 10) return false;
    }
    return true;
  };
  for (const road of roads) {
    const dx = road.b[0] - road.a[0], dz = road.b[1] - road.a[1], length = Math.hypot(dx, dz);
    if (length < 18) continue;
    const tx = dx / length, tz = dz / length;
    for (const side of [-1, 1]) {
      const nx = tz * side, nz = -tx * side, yaw = Math.atan2(nx, nz);
      let at = 6;
      while (at < length - 12) {
        const w = 14.4 + 7.2 * Math.floor(random() * 2), d = 12, h = BASE + GROUND_FLOOR + CAP + 3.3 * (least + Math.floor(random() * spread));
        const off = road.w / 2 + WALK + d / 2, x = road.a[0] + tx * (at + w / 2) - nx * off, z = road.a[1] + tz * (at + w / 2) - nz * off;
        const lot = { x, z, w, d, h, rot: yaw, infill: true };
        if (at + w < length - 4 && Math.hypot(x - area.x, z - area.z) < area.r && inside(lot) && free(lot)) { placed.push(placedAt.add(lot)); at += w; }
        else at += 3.6;
      }
    }
  }
  return placed;
}

/**
 * 计算街景计划。
 * @param {{lots: object[], parts: object[], roads: object[], sites: object[], lights: number[][]}} city 城市现有布局
 * @param {{x: number, z: number, r: number}} area 街景覆盖的圆形范围
 * @param {{infill?: boolean, floors?: number[], walls?: number[], low?: boolean}} options infill 控制是否补建临街店铺；
 *   inner 是已有街景计划的城区，外城避开它们；floors 是补建楼的最少层数和变化幅度；walls 是可用墙面；low 用于低矮城区：不用玻璃幕墙，街区内部的楼不开店
 */
export function planStreets(city, area, { infill = true, floors, walls, low = false, inner = [] } = {}) {
  const roads = flattenRoads(city.roads, { ...area, r: area.r + 60 }), roadsAt = spatial(roadBox, 9, roads), faced = spatial(roadBox, 0, roads);
  const outside = ({ x, z }) => inner.every(({ area: item }) => Math.hypot(x - item.x, z - item.z) >= item.r), others = key => inner.flatMap(plan => plan[key]);
  const within = ({ x, z }, pad = 0) => Math.hypot(x - area.x, z - area.z) < area.r + pad && (!inner.length || outside({ x, z }));
  const base = [
    ...city.lots.map(lot => ({ ...lot, source: 'lot' })),
    ...city.parts.filter(part => part.y < 1 && part.style === 6).map(part => ({ ...part, source: 'podium' })),
    // 六座地标塔的裙楼，尺寸与 cbd.js 的 heroes 一致；塔身沿用城市原有模型
    ...(city.heroes ?? []).map(({ x, z, w, d }) => ({ x, z, w: w * 1.7, d: d * 1.5, h: 22.5, rot: 0, source: 'hero' })),
  ].map(lot => ({ ...lot, rot: lot.rot ?? 0 }));
  const around = [...base.filter(lot => within(lot, 60)), ...others('buildings')];
  const extra = infill ? infillLots({ lots: around, roads, sites: city.sites, coast: city.coast, canal: city.canal, area, floors, inside: inner.length ? outside : undefined }) : [];
  const solid = spatial(lotBox, 2, [...around, ...extra]);
  let shop = 0;
  const buildings = [...base.filter(lot => within(lot)), ...extra].map(({ x, z, w, d, h, rot, source, infill: added, style }) => {
    const random = rng(seedOf(x, z)), pick = random();
    const kind = low ? ['punched', 'balcony', 'punched', 'podium'][Math.floor(pick * 4)] : added ? ['punched', 'balcony', 'punched', 'podium', 'balcony'][Math.floor(pick * 5)] : source !== 'lot' ? 'podium' : style === 1 && h > 60 ? 'curtain' : pick < .45 ? 'punched' : pick < .72 ? 'balcony' : 'curtain';
    const faces = facesOf({ x, z, w, d, rot }).map(face => ({ ...face, street: facesStreet(face, faced) }));
    for (const face of faces) face.hidden = covered(face, { x, z, h }, solid);
    if (!low && !faces.some(face => face.street && !face.hidden)) (faces.find(face => !face.hidden) ?? faces[0]).street = true;
    const shops = [];
    for (const [i, face] of faces.entries()) {
      if (!face.street || face.hidden) continue;
      const count = Math.max(1, Math.round(face.width / SHOP_WIDTH)), width = face.width / count;
      for (let k = 0; k < count; k++) {
        const u = (k + .5) * width - face.width / 2, roll = random();
        // 转角两间只留一侧开店，避免两面的室内互相穿插。
        const corner = (k === 0 && faces[(i + 3) % 4].street && i > 0) || (k === count - 1 && faces[(i + 1) % 4].street && i === 3);
        const closed = corner || roll < .1;
        shops.push({ x: face.x + face.nz * u, z: face.z - face.nx * u, yaw: face.yaw, width,
          name: closed ? -1 : shop++ % SHOPS.length, blade: !closed && h > 9 && random() < .55, awning: !closed && roll > .68 ? 1 + Math.floor(random() * 2) : 0 });
      }
    }
    return { x, z, w, d, h, rot, kind, infill: Boolean(added), source: source ?? 'infill', wall: walls ? walls[Math.floor(random() * walls.length)] : Math.floor(random() * WALLS.length),
      wash: random() < .25 ? 0 : random() < .7 ? 1 : 2, seed: Math.floor(random() * 4096), faces, shops };
  });

  const clear = (x, z, { road = .5, lot = .8, site = 0 } = {}) => roadsAt.near(x, z).every(item => roadGap(x, z, item) > road)
    && solid.near(x, z).every(item => lotGap(x, z, item) > lot)
    && !city.sites.some(item => inSite(item, x, z, site)) && landGap(city.coast, x, z, city.canal) > 2;
  const nearestRoad = (x, z) => roadsAt.near(x, z).reduce((best, road) => {
    const gap = roadGap(x, z, road);
    return gap < best.gap ? { gap, road } : best;
  }, { gap: Infinity });
  const lamps = [], random = rng(921), lampsAt = spatial(pointBox, 19, others('lamps'));
  for (const [x, , z, r, g, b] of city.lights) {
    if (!within({ x, z }, 30)) continue;
    const { gap, road } = nearestRoad(x, z);
    if (!road || gap > 6 || gap < -4) continue;
    const length = Math.hypot(road.b[0] - road.a[0], road.b[1] - road.a[1]);
    const tx = (road.b[0] - road.a[0]) / length, tz = (road.b[1] - road.a[1]) / length;
    const side = Math.sign((x - road.a[0]) * tz - (z - road.a[1]) * tx) || 1, along = (x - road.a[0]) * tx + (z - road.a[1]) * tz;
    const off = road.w / 2 + .9, px = road.a[0] + tx * along + tz * off * side, pz = road.a[1] + tz * along - tx * off * side;
    if (!clear(px, pz, { road: .4, lot: .5 }) || lampsAt.near(px, pz).some(lamp => Math.hypot(lamp.x - px, lamp.z - pz) < 9)) continue;
    lamps.push(lampsAt.add({ x: px, z: pz, yaw: Math.atan2(-tz * side, tx * side), warm: r > b, power: Math.max(r, g, b) }));
  }
  // 原有灯位之间的暗段补灯，两侧交替，间距不小于 19 米。
  for (const road of roads) {
    const dx = road.b[0] - road.a[0], dz = road.b[1] - road.a[1], length = Math.hypot(dx, dz), tx = dx / length, tz = dz / length;
    for (let at = Math.min(7, length / 2), k = 0; at < length; at += 6, k++) for (const side of k % 2 ? [1, -1] : [-1, 1]) {
      const off = road.w / 2 + .9, x = road.a[0] + tx * at + tz * off * side, z = road.a[1] + tz * at - tx * off * side;
      if (!within({ x, z }) || !clear(x, z, { road: .4, lot: .5 }) || lampsAt.near(x, z).some(lamp => Math.hypot(lamp.x - x, lamp.z - z) < 19)) continue;
      lamps.push(lampsAt.add({ x, z, yaw: Math.atan2(-tz * side, tx * side), warm: true, power: 1 }));
    }
  }
  const trees = [], props = [], cars = [], placed = spatial(pointBox, 5, [...others('trees'), ...others('props')]), carsAt = spatial(pointBox, 6.5, others('cars'));
  for (const road of roads) {
    const dx = road.b[0] - road.a[0], dz = road.b[1] - road.a[1], length = Math.hypot(dx, dz), tx = dx / length, tz = dz / length;
    if (length < 14) continue;
    for (const side of [-1, 1]) for (let at = 9 + random() * 6; at < length - 6; at += 13 + random() * 5) {
      const place = off => [road.a[0] + tx * at + tz * off * side, road.a[1] + tz * at - tx * off * side];
      const [x, z] = place(road.w / 2 + 1.9), yaw = Math.atan2(-tz * side, tx * side), roll = random();
      if (!within({ x, z })) continue;
      const open = clear(x, z, { road: 1.2, lot: 2, site: 1 }) && lampsAt.near(x, z).every(lamp => Math.hypot(lamp.x - x, lamp.z - z) > 3.2)
        && placed.near(x, z).every(item => Math.hypot(item.x - x, item.z - z) > 5);
      if (open && roll < .42) trees.push(placed.add({ x, z, yaw: random() * 6.283, size: 5.6 + random() * 1.6 }));
      else if (open && roll < .7) props.push(placed.add({ x, z, yaw, kind: ['hydrant', 'bin', 'bench', 'poster'][Math.floor(random() * 4)] }));
      // 只有较宽的路边能停车，并让开路口。
      if (road.w < 12 || random() > .55) continue;
      const [cx, cz] = place(road.w * .455 - 1.25);
      if (roadsAt.near(cx, cz).some(other => other !== road && roadGap(cx, cz, other) < 9 && Math.abs((other.b[0] - other.a[0]) * tz - (other.b[1] - other.a[1]) * tx) > 1)) continue;
      if (carsAt.near(cx, cz).some(car => Math.hypot(car.x - cx, car.z - cz) < 6.5)) continue;
      cars.push(carsAt.add({ x: cx, z: cz, yaw: Math.atan2(tx, tz) + (side > 0 ? Math.PI : 0), color: Math.floor(random() * 6), covered: random() < .1 }));
    }
  }
  return { area, buildings, lamps, trees, props, cars, lines: driveLines(city.roads, area), roads };
}

/** 楼面零件清单：按零件名分组，每项为 [x, y, z, 朝向, 横向缩放, 竖向缩放, 随机种子]。 */
export function facadeParts(building) {
  const { kind, h, seed, faces } = building, random = rng(seed + 17), parts = {};
  const add = (name, ...item) => (parts[name] ??= []).push(item);
  const floors = Math.max(0, Math.round((h - BASE - GROUND_FLOOR - CAP) / FLOOR[kind]));
  const top = h - CAP, first = BASE + GROUND_FLOOR, stretch = floors ? (top - first) / (floors * FLOOR[kind]) : 1;
  for (const face of faces) {
    if (face.hidden) continue;
    const count = Math.max(1, Math.round(face.width / BAY)), width = face.width / count, scale = width / BAY;
    for (let i = 0; i < count; i++) {
      const u = (i + .5) * width - face.width / 2, x = face.x + face.nz * u, z = face.z - face.nx * u;
      if (!face.street) add('base', x, BASE, z, face.yaw, scale, 1, 0);
      for (let f = 0; f < floors; f++) add(kind, x, first + f * FLOOR[kind] * stretch, z, face.yaw, scale, stretch, Math.floor(random() * 997));
      add('cap', x, floors ? top : first, z, face.yaw, scale, 1, 0);
    }
  }
  return parts;
}

/**
 * 路缘石每段起点的沿线里程（米），石块接缝靠它对齐。线段是乱序存的，先按端点首尾相接。
 * @param {Uint16Array} points 每四个数一段：起点、终点；scale 为每单位的米数
 */
export function kerbMiles(points, scale) {
  const count = points.length / 4, miles = new Float32Array(count), visited = new Uint8Array(count), starts = new Map(), ends = new Set();
  const spot = i => points[i] * 65536 + points[i + 1];
  for (let i = 0; i < points.length; i += 4) { starts.set(spot(i), i); ends.add(spot(i + 2)); }
  const walk = first => {
    for (let i = first, mile = 0; i !== undefined && !visited[i / 4]; i = starts.get(spot(i + 2))) {
      visited[i / 4] = 1; miles[i / 4] = mile;
      mile = (mile + Math.hypot(points[i + 2] - points[i], points[i + 3] - points[i + 1]) * scale) % 900; // 900 米回零，保住单精度
    }
  };
  for (let i = 0; i < points.length; i += 4) if (!ends.has(spot(i))) walk(i);
  for (let i = 0; i < points.length; i += 4) walk(i); // 剩下的是闭合环
  return miles;
}

/**
 * 路缘石内沿在每个线段两端的偏移方向：相邻两段共用一个斜接方向，转弯处不露缝也不重叠。
 * @param {Uint16Array} points 每段四个数：起点和终点
 * @returns {number[][][]} 每段 [起点方向, 终点方向]，长度已按转角放大
 */
export function kerbMiters(points) {
  const sums = new Map(), normals = [], spot = i => points[i] * 65536 + points[i + 1];
  for (let i = 0; i < points.length; i += 4) {
    const x = points[i + 1] - points[i + 3], z = points[i + 2] - points[i], length = Math.hypot(x, z) || 1;
    for (const end of [i, i + 2]) {
      let sum = sums.get(spot(end));
      if (!sum) sums.set(spot(end), sum = [0, 0]);
      sum[0] += x / length; sum[1] += z / length;
    }
    normals.push([x / length, z / length]);
  }
  return normals.map((n, i) => [i * 4, i * 4 + 2].map(end => {
    const [x, z] = sums.get(spot(end)), reach = x * n[0] + z * n[1];
    // 两个单位方向之和除以它在本段方向上的投影，正好落在两条内沿的交点；对折和尖角处沿用本段方向，免得伸进人行道
    return reach < .5 * Math.hypot(x, z) + .01 ? n : [x / reach, z / reach];
  }));
}
