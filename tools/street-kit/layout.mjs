// 导出一个城区的布局：楼体、道路、场所和路灯。直接复用城市生成代码，输出供 Blender 烘焙和指纹测试使用。
// 用法：node tools/street-kit/layout.mjs [输出文件] [城区]，城区为 cbd（金融区）、mkt（市集）、civ（市政）、mid（体育场周围的中心区）或 city（外城，四个城区以外的全部城市）
import { createHash } from 'node:crypto';
import { register } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { planCrowd } from './crowd-plan.mjs';
import { packPlan } from '../../src/world/roam/streets/packed.js';

// 城市模块会顺带引入样式并准备画布贴图，这里给出空实现，只取几何数据。
const cssHook = 'export async function load(url, context, next) { return url.endsWith(".css") ' +
  '? { format: "module", source: "", shortCircuit: true } : next(url, context); }';

function stubCanvas() {
  if (globalThis.document) return;
  const context = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return () => ({ width: 10 });
      if (key === 'getImageData' || key === 'createImageData') return (...size) => {
        const [width, height] = size.slice(-2);
        return { width, height, data: new Uint8ClampedArray(width * height * 4) };
      };
      if (/^create.*Gradient$/.test(String(key))) return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  globalThis.document = {
    createElement: () => ({ getContext: () => context, width: 1, height: 1, style: {} }),
    documentElement: { lang: 'zh', dataset: {} }, addEventListener() {},
  };
}

/** 各城区的布置参数，墙面序号对应 WALLS（砖、面砖、混凝土、挂板、石材）。中心区不是城市原有分区，自带范围，与其他城区不重叠。 */
export const DISTRICTS = {
  cbd: {},
  mkt: { floors: [1, 3], walls: [0, 0, 1, 1, 2, 4], low: true },
  civ: { floors: [2, 3], walls: [4, 4, 4, 2, 1, 0], low: true },
  mid: { floors: [4, 5], zone: { c: [10, -90], r: 380, ang: .03 } },
  // 外城避开前四区的楼和设施，光照图与路缘则覆盖全城，交界处因此没有接缝
  city: { floors: [2, 4], walls: [0, 0, 1, 2, 3, 4], zone: { c: [0, 300], r: 2350, ang: .03 }, inner: ['cbd', 'mkt', 'civ', 'mid'] },
};

const round = value => Math.round(value * 1000) / 1000;
const box = ({ x, z, w, d, h, y = 0, rot = 0, style }) =>
  ({ x: round(x), z: round(z), w: round(w), d: round(d), h: round(h), y: round(y), rot: round(rot), style });

/** 外城里不铺路面、不补楼的地块：河道、铁路、公园和港口。留出的余量与 world.js 的绕行道路一致。 */
const reserves = ({ RIVER, RIVER_W, RAIL, RAIL_LINE, PARKS, PORT }) => [
  { points: RIVER, w: RIVER_W + 8 }, { points: RAIL_LINE.map(point => point.map(round)), w: 16 },
  ...PARKS.map(({ cx, cz, rx, rz }) => ({ oval: [cx, cz, rx, rz] })),
  { rect: { x: RAIL.cx, z: RAIL.cz, w: RAIL.len, d: RAIL.wid, rot: -RAIL.ang } },
  { rect: { x: (PORT.x0 + PORT.x1) / 2, z: (PORT.z0 + PORT.z1) / 2 - 20, w: PORT.x1 - PORT.x0 + 8, d: PORT.z1 - PORT.z0 + 48, rot: 0 } },
];

function keepOut({ CANAL, CANAL_W, RING, ROAD_W }, near, stadium) {
  const crossed = CANAL.some(([x, z]) => near(x, z, 20)), points = crossed ? CANAL.filter(([x, z]) => near(x, z, 80)).map(point => point.map(round)) : [];
  if (!crossed && !stadium) return undefined;
  // 广场外缘与 cbd.js 的 plaza 一致
  const edge = ROAD_W[1] / 2 + 10;
  return { w: CANAL_W + 6, points, plaza: stadium ? [RING.rx - edge, RING.rz - edge] : undefined };
}

let hooked = false;
/** 生成一个城区的布局。坐标沿用城市世界坐标，单位米。 */
export async function districtLayout(id = 'cbd') {
  if (!hooked) register('data:text/javascript,' + encodeURIComponent(cssHook));
  hooked = true;
  stubCanvas();
  const src = '../../src/world/';
  const [THREE, world, sites, cbd] = await Promise.all([import('three'), import(src + 'world.js'),
    import(src + 'venue-sites.js'), import(src + 'cbd.js')]);
  const { c: [cx, cz], r, ang } = DISTRICTS[id].zone ?? world.ZONES[id], whole = Boolean(DISTRICTS[id].inner), finance = id === 'cbd' || whole;
  const venueSites = sites.planVenueSites();
  const clear = [...venueSites, ...cbd.HEROES.map(({ x, z, w }) => [x, z, w * 1.2])];
  const net = world.buildNetwork(clear, { quality: 'high' });
  const lots = world.buildLots(net.majors, clear, { quality: 'high', roads: net.roads });
  const lamps = world.lampData(net.roads, [], [], { plain: true }); // 分区灯色只用于显示，烘焙沿用原灯色
  // 金融区的塔楼和地标由另一套函数生成，其他城区只有普通楼
  const { used } = cbd.buildFinance(new THREE.Scene(), lots, [], [], venueSites);
  const near = (x, z, pad = 0) => Math.hypot(x - cx, z - cz) < r + pad;

  const roads = [];
  for (const { pts, w, cls, y, zone, name } of net.roads) {
    if (y || zone === 'sub' || zone === 'port') continue;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], half = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
      if (near(...mid, half + 80)) roads.push({ a: a.map(round), b: b.map(round), w, cls: cls ?? 3, name });
    }
  }
  const lights = [];
  for (let i = 0; i < lamps.length; i += 7) {
    if (near(lamps[i], lamps[i + 2], 40)) lights.push(Array.from({ length: 7 }, (_, k) => round(lamps[i + k])));
  }
  return {
    center: [cx, cz], radius: r, angle: ang,
    lots: lots.filter(lot => !used.has(lot) && near(lot.x, lot.z, id === 'cbd' ? 0 : 40)).map(box),
    parts: !finance ? [] : cbd.FIN_PARTS.map(part => ({ ...box(part), geo: part.geo, taper: round(part.taper), twist: round(part.twist) })),
    heroes: !finance ? [] : cbd.HEROES.map(({ x, z, w, h, d = 1 }) => ({ x: round(x), z: round(z), w, d: round(w * d), h })),
    sites: venueSites.filter(({ x, z }) => near(x, z, id === 'cbd' ? 0 : 80)).map(({ id, x, z, left, right, back, front, angle, cos, sin, entry, entryWidth, viewEnd }) =>
      ({ id, x, z, left, right, back, front, angle, cos, sin, viewEnd, entryWidth, entry: entry.map(point => point.map(round)) })),
    roads, lights,
    // 岸线以外是海面，不铺路面、不补楼
    coast: Array.from({ length: Math.ceil(r * 2 / 20) + 9 }, (_, i) => cx - r - 80 + i * 20).map(x => [round(x), round(world.coastZ(x))]),
    // 不铺人行道、不补楼的地方：运河（宽度含两侧堤岸）和体育场广场。两者都不沾边的城区没有这一项
    canal: whole ? { ...keepOut(world, near, true), more: reserves(world) } : keepOut(world, near, id === 'mid'),
  };
}

export const financeLayout = () => districtLayout('cbd');

/** 布局指纹：楼体、道路或场所有任何变化都会改变。 */
export const fingerprint = layout => createHash('sha256').update(JSON.stringify(layout)).digest('hex').slice(0, 16);

const tidy = value => JSON.parse(JSON.stringify(value, (key, item) => typeof item === 'number' ? round(item) : item));

/** 网页使用的街景计划。与地面光照图同批生成，附带布局指纹。 */
export function publishedPlan({ plan: { roads, ...plan }, sites, coast, canal, fingerprint: mark, inner = [] }) {
  // 街景方形范围能碰到的场所用地，供网页精确裁切人行道
  const reach = plan.area.r * 1.5 + 90;
  const grounds = sites.filter(({ x, z }) => Math.hypot(x - plan.area.x, z - plan.area.z) < reach)
    .map(({ x, z, cos, sin, left, right, back, front }) => ({ x, z, cos, sin, left, right, back, front }));
  const published = tidy({ fingerprint: mark, ...plan, grounds, crowd: planCrowd({ ...plan, roads }, sites, coast, canal, inner.length ? {
    others: inner.flatMap(item => item.buildings), outside: ({ x, z }) => inner.every(({ area }) => Math.hypot(x - area.x, z - area.z) >= area.r), thin: .45,
  } : undefined) });
  return inner.length ? packPlan(published) : published;
}

/** 供地面烘焙使用：布局加上街景计划。 */
export async function streetScene(id, options) {
  const layout = await districtLayout(id), area = { x: layout.center[0], z: layout.center[1], r: layout.radius }, { planStreets, SHOPS } = await import('../../src/world/roam/streets/placement.js');
  const inner = [];
  for (const name of DISTRICTS[id].inner ?? []) inner.push((await streetScene(name, options)).plan);
  return { plan: planStreets(layout, area, { ...DISTRICTS[id], ...options, inner }), inner, sites: layout.sites, parts: layout.parts, coast: layout.coast, canal: layout.canal, shops: SHOPS, fingerprint: fingerprint(layout) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, id = 'cbd', infill] = process.argv;
  const scene = await streetScene(id, { infill: infill !== '0' });
  console.log('城区', id, '楼', scene.plan.buildings.length, '补建', scene.plan.buildings.filter(({ infill: added }) => added).length, '场所', scene.sites.length, '指纹', scene.fingerprint);
  if (file) {
    await writeFile(file, JSON.stringify(scene));
    await writeFile(new URL('plan.json', pathToFileURL(file)), JSON.stringify(publishedPlan(scene)));
  }
}
