import { spatial, pointBox } from './placement.js';
import { unpackPlan } from './packed.js';

// 城区数据：每个城区有自己的街景计划、地面光照图和路缘。计划合并后统一分块，光照图随镜头所在城区切换。
export const DISTRICTS = [['cbd', '', '金融区'], ['mkt', 'mkt/', '市集'], ['civ', 'civ/', '市政区'], ['mid', 'mid/', '中心区'], ['city', 'city/', '外城']];

const WHOLE = 1000; // 半径超过它的是外城：光照图和路缘覆盖全城，四个城区叠在上面
export const isWhole = ({ r }) => r > WHOLE;

/** 点到城区边缘的距离，范围内为负。 */
export const districtGap = ({ x, z, r }, px, pz) => Math.hypot(px - x, pz - z) - r;

// 漫游从中心区出发，外城的图覆盖全城：这两处的地面图先下，其余城区进入漫游后再补
const FIRST = new Set(['mid', 'city']);

/**
 * 读取各城区数据。金融区必需，其余城区缺素材时只是沿用原有画面。
 * 不急用的城区先不带地面图（light、kerb 为空），调用 finish 再下载；外城缺失时没有图可以顶替，全部等齐。
 * @param {{json: (name: string) => Promise<object>, bytes: (name: string) => Promise<ArrayBuffer>, image: (name: string) => Promise<object>}} read 读取方法
 */
export async function loadDistricts({ json, bytes, image }) {
  const load = async ([id, folder]) => {
    const images = () => Promise.all([image(folder + 'ground-light.webp'), image(folder + 'kerb.webp')]);
    const [plan, ground, kerbLine, pair = []] = await Promise.all([json(folder + 'plan.json'), json(folder + 'ground.json'), bytes(folder + 'kerb.pack'), FIRST.has(id) ? images() : undefined]);
    if (plan.fingerprint !== ground.fingerprint) throw new Error('街景计划与地面光照不是同一批');
    return { id, plan: unpackPlan(plan), ground, kerbLine, light: pair[0], kerb: pair[1], async finish() { [this.light, this.kerb] = await images(); } };
  };
  const found = await Promise.all(DISTRICTS.map((district, i) => i ? load(district).catch(error => { console.warn(district[2] + '街景加载失败，沿用原有画面：', error); return null; }) : load(district)));
  if (found.some(item => item && isWhole(item.plan.area))) return found.filter(Boolean);
  return (await Promise.all(found.map((item, i) => item && (item.light ? item : item.finish().then(() => item, error => { if (!i) throw error; console.warn(DISTRICTS[i][2] + '地面图加载失败，沿用原有画面：', error); return null; }))))).filter(Boolean);
}

/** 把各城区的计划合成一份，次序固定，每次进入结果相同。 */
export function mergePlans(plans) {
  const all = key => plans.flatMap(plan => plan[key]), whole = plans.find(({ area }) => area && isWhole(area));
  return {
    areas: plans.map(({ area }) => area),
    ...Object.fromEntries(['buildings', 'lamps', 'trees', 'props', 'cars'].map(key => [key, all(key)])),
    lines: whole?.lines ?? all('lines'), // 外城的行车路线贯穿全城，已包括各城区
    crowd: { walks: plans.flatMap(({ crowd }) => crowd.walks), stands: plans.flatMap(({ crowd }) => crowd.stands) },
  };
}

/**
 * 选出镜头所在或最近的城区。相距相近时保持原来的选择，避免来回切换。
 * @returns {number} 城区序号
 */
export function pickDistrict(areas, current, x, z, slack = 30) {
  const whole = areas.findIndex(isWhole);
  if (whole >= 0) {
    // 走进城区一段距离后才换成更细的图，边界两侧始终由外城的图覆盖
    const deep = areas.findIndex((area, i) => i !== whole && districtGap(area, x, z) < (i === current ? -40 : -40 - slack));
    return deep < 0 ? whole : deep;
  }
  let best = current;
  for (let i = 0; i < areas.length; i++) if (districtGap(areas[i], x, z) < districtGap(areas[best], x, z) - (best === current ? slack : 0)) best = i;
  return best;
}

/**
 * 把合并后的计划按方格切开，供分块按需生成。
 * @param {number} cell 方格边长
 * @returns {Map<string, object>} 键为“列,行”
 */
export function splitPlan({ buildings, lamps, trees, props, lines }, cables, cell) {
  const portions = new Map();
  const at = (x, z) => {
    const key = Math.floor(x / cell) + ',' + Math.floor(z / cell);
    if (!portions.has(key)) portions.set(key, { seed: Math.abs(Math.floor(x / cell) * 7919 + Math.floor(z / cell) * 104729) + 4417, buildings: [], lamps: [], trees: [], props: [], lines: [], cables: [] });
    return portions.get(key);
  };
  for (const [key, list] of Object.entries({ buildings, lamps, trees, props })) for (const item of list) at(item.x, item.z)[key].push(item);
  for (const item of cables) at(item[0], item[2]).cables.push(item);
  for (const { w, points } of lines) for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).lines.push({ w, points: [a, b] });
  }
  return portions;
}

/** 每盏灯找后面登记的、最近且同侧的一盏拉电线。 */
export function lampPairs(lamps) {
  const order = new Map(lamps.map((lamp, i) => [lamp, i])), index = spatial(pointBox, 36, lamps, 48), pairs = [];
  for (const a of lamps) {
    let best = null, least = 36;
    for (const b of index.near(a.x, a.z)) {
      const far = Math.hypot(b.x - a.x, b.z - a.z);
      if (order.get(b) > order.get(a) && far > 14 && far < least && Math.cos(b.yaw - a.yaw) > .7 && Math.abs((b.x - a.x) * Math.sin(a.yaw) + (b.z - a.z) * Math.cos(a.yaw)) < 3) { best = b; least = far; }
    }
    if (best) pairs.push([a, best, least]);
  }
  return pairs;
}
