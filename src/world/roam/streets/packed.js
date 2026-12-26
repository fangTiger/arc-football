// 外城街景计划的紧凑格式。外城有七千多栋楼，逐项写成对象超过 10 MB；这里只存算不出来的数，其余在读取时还原。
import { SHOPS, SHOP_WIDTH, facesOf } from './placement.js';

const KINDS = ['punched', 'balcony', 'curtain', 'podium'], PROPS = ['hydrant', 'bin', 'bench', 'poster'], USES = ['phone', 'stand', 'talk', 'listen'];
const NAMES = SHOPS.length + 1, FIRST = 35; // 每间店一个可见字符：店名、竖招、雨棚合成一个数
const near = value => Math.round(value * 100) / 100, turn = value => Math.round(value * 1000) / 1000;

/** 把对象列表按字段展开成一条数字，还原时按同样的字段切开。 */
const flat = (list, row) => list.flatMap(row);
function rows(values, width, make) {
  const out = [];
  for (let i = 0; i < values.length; i += width) out.push(make(values, i));
  return out;
}

export function packPlan({ fingerprint, area, grounds, buildings, lamps, trees, props, cars, lines, crowd }) {
  return {
    packed: 1, fingerprint, area, grounds,
    buildings: flat(buildings, ({ x, z, w, d, h, rot, kind, infill, wall, wash, seed, faces }) => [near(x), near(z), turn(w), turn(d), near(h), turn(rot), KINDS.indexOf(kind), +infill, wall, wash, seed,
      faces.reduce((sum, face, i) => sum + (face.street ? 1 << i : 0) + (face.hidden ? 16 << i : 0), 0)]),
    shops: buildings.map(({ shops }) => shops.map(({ name, blade, awning }) => {
      const code = FIRST + name + 1 + NAMES * (awning + 3 * blade);
      return String.fromCharCode(code + (code >= 92)); // 跳过反斜杠
    }).join('')).join(' '),
    lamps: flat(lamps, ({ x, z, yaw }) => [near(x), near(z), turn(yaw)]),
    trees: flat(trees, ({ x, z, yaw, size }) => [near(x), near(z), near(yaw), near(size)]),
    props: flat(props, ({ x, z, yaw, kind }) => [near(x), near(z), turn(yaw), PROPS.indexOf(kind)]),
    cars: flat(cars, ({ x, z, yaw, color }) => [near(x), near(z), turn(yaw), color]),
    lines: lines.map(({ w, points }) => [w, ...points.flat().map(near)]),
    walks: flat(crowd.walks, ({ points: [a, b], count }) => [...a, ...b].map(near).concat(count)),
    stands: flat(crowd.stands, ({ x, z, yaw, use }) => [near(x), near(z), near(yaw), USES.indexOf(use)]),
  };
}

export function unpackPlan(data) {
  if (!data.packed) return data;
  const { fingerprint, area, grounds, lines } = data, codes = data.shops.split(' ');
  const buildings = rows(data.buildings, 12, (v, i) => {
    const [x, z, w, d, h, rot, kind, infill, wall, wash, seed, mask] = v.slice(i, i + 12), code = codes[i / 12], shops = [];
    const faces = facesOf({ x, z, w, d, rot }).map((face, k) => ({ ...face, street: Boolean(mask & 1 << k), hidden: Boolean(mask & 16 << k) }));
    let at = 0;
    for (const face of faces) {
      if (!face.street || face.hidden) continue;
      const count = Math.max(1, Math.round(face.width / SHOP_WIDTH)), width = face.width / count;
      for (let k = 0; k < count; k++) {
        const raw = code.charCodeAt(at++), n = raw - (raw > 92) - FIRST, u = (k + .5) * width - face.width / 2, extra = Math.floor(n / NAMES);
        shops.push({ x: face.x + face.nz * u, z: face.z - face.nx * u, yaw: face.yaw, width, name: n % NAMES - 1, blade: extra > 2, awning: extra % 3 });
      }
    }
    return { x, z, w, d, h, rot, kind: KINDS[kind], infill: infill > 0, wall, wash, seed, faces, shops };
  });
  return {
    fingerprint, area, grounds, buildings,
    lamps: rows(data.lamps, 3, (v, i) => ({ x: v[i], z: v[i + 1], yaw: v[i + 2] })),
    trees: rows(data.trees, 4, (v, i) => ({ x: v[i], z: v[i + 1], yaw: v[i + 2], size: v[i + 3] })),
    props: rows(data.props, 4, (v, i) => ({ x: v[i], z: v[i + 1], yaw: v[i + 2], kind: PROPS[v[i + 3]] })),
    cars: rows(data.cars, 4, (v, i) => ({ x: v[i], z: v[i + 1], yaw: v[i + 2], color: v[i + 3] })),
    lines: lines.map(([w, ...points]) => ({ w, points: rows(points, 2, (v, i) => [v[i], v[i + 1]]) })),
    crowd: {
      walks: rows(data.walks, 5, (v, i) => ({ points: [[v[i], v[i + 1]], [v[i + 2], v[i + 3]]], count: v[i + 4] })),
      stands: rows(data.stands, 4, (v, i) => ({ x: v[i], z: v[i + 1], yaw: v[i + 2], use: USES[v[i + 3]] })),
    },
  };
}
