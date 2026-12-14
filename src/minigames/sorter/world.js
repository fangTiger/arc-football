import { MAILBAGS } from '../../venue/post/rules.js';

export const WORLD = { width: 72, depth: 48 };
export const STREET_AXES = { x: [-28, 1, 28], z: [-20, 1, 20] };
export const MAILBOXES = [[-29, 0], [28, 0], [-12, -15], [-12, 15], [13, 5]]
  .map(([x, z], i) => ({ id: i, bag: MAILBAGS[i], x, z, radius: 4.5 }));
export const STARTS = [[0, 0], [-5, -21], [5, 21], [-30, 9], [28, -8], [1, 12], [32, 19], [-32, -20]];
export const BLOCKS = [[-20, -10, -5, 10], [-28, -18, -23, -14], [17, -17, 23, -12], [-22, 12, -17, 17], [19, 12, 24, 17]]
  .map(([minX, minZ, maxX, maxZ]) => ({ minX, minZ, maxX, maxZ }));
export const VEHICLES = [
  ['scooter', 6.8, 24, 9, .46, .55], ['trike', 7.1, 26, 8.6, .50, .60],
  ['van', 7.4, 28, 8.2, .55, .65], ['express', 7.7, 30, 7.8, .61, .70],
].map(([key, speed, acceleration, turn, radius, spacing]) => ({ key, speed, acceleration, turn, radius, spacing, headRadius: radius * .55 }));

export const distance2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export function street(x, z, r) {
  return Math.abs(x) <= WORLD.width / 2 - r && Math.abs(z) <= WORLD.depth / 2 - r &&
    !BLOCKS.some(b => x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r);
}

// 换大车时，取最近的合法位置，避免卡在新半径扩张出的墙边。
export function fitToStreet(point, radius) {
  const x = Math.max(-WORLD.width / 2 + radius, Math.min(WORLD.width / 2 - radius, point.x));
  const z = Math.max(-WORLD.depth / 2 + radius, Math.min(WORLD.depth / 2 - radius, point.z));
  if (street(x, z, radius)) return { x, z };
  const edges = BLOCKS.flatMap(b => [
    { x: b.minX - radius, z }, { x: b.maxX + radius, z },
    { x, z: b.minZ - radius }, { x, z: b.maxZ + radius },
  ]).filter(p => street(p.x, p.z, radius));
  return edges.reduce((a, b) => distance2(a, point) <= distance2(b, point) ? a : b);
}

export const STOPS = [];
for (let x = -33; x <= 33; x += 2) {
  for (let z = -21; z <= 24; z += 2) {
    if (street(x, z, 1.4)) STOPS.push({ x, z });
  }
}

// 求线段进入扩张街区的参数。沿边行驶、从边界向外驶出均可通行。
function entry(a, b, block, r) {
  let lo = 0, hi = 1;
  for (const [axis, min, max] of [['x', block.minX - r, block.maxX + r], ['z', block.minZ - r, block.maxZ + r]]) {
    const delta = b[axis] - a[axis];
    if (!delta) {
      if (a[axis] <= min || a[axis] >= max) return Infinity;
      continue;
    }
    const t = (min - a[axis]) / delta, u = (max - a[axis]) / delta;
    lo = Math.max(lo, Math.min(t, u));
    hi = Math.min(hi, Math.max(t, u));
  }
  return lo < hi ? lo : Infinity;
}

export function waypoint(car, target, radius) {
  let first, best = Infinity;
  for (const b of BLOCKS) {
    const t = entry(car, target, b, radius);
    if (t < best) { first = b; best = t; }
  }
  if (!first) return target;
  const corners = [];
  for (const x of [first.minX - radius - .6, first.maxX + radius + .6]) {
    for (const z of [first.minZ - radius - .6, first.maxZ + radius + .6]) corners.push({ x, z });
  }
  // 车头可能因漂移贴墙。起点在避障余量内时，仍允许沿墙驶向拐角。
  const clearance = Math.max(first.minX - car.x, car.x - first.maxX, first.minZ - car.z, car.z - first.maxZ);
  let nearest, cost = Infinity;
  for (const a of corners) {
    if (entry(car, a, first, Math.min(clearance, radius)) !== Infinity) continue;
    for (const b of corners) {
      if ((a.x !== b.x && a.z !== b.z) || entry(b, target, first, radius) !== Infinity) continue;
      const d = Math.sqrt(distance2(car, a)) + Math.sqrt(distance2(a, b)) + Math.sqrt(distance2(b, target));
      if (d < cost) { nearest = distance2(car, a) < .04 ? b : a; cost = d; }
    }
  }
  return nearest ?? target;
}

// 开局挑信同时计入绕街区的行程以及进入邮筒光圈的距离。
export function deliveryDistance(start, box) {
  let p = start, length = 0;
  for (let i = 0; i <= BLOCKS.length * 2; i++) {
    const next = waypoint(p, box, VEHICLES[0].radius + .4);
    length += Math.sqrt(distance2(p, next));
    if (next === box) return length - box.radius;
    p = next;
  }
  return Infinity;
}

// Mulberry32，每次抽样只推进当前步的状态副本。
export function random(s) {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let n = Math.imul(s.rng ^ s.rng >>> 15, s.rng | 1);
  n ^= n + Math.imul(n ^ n >>> 7, n | 61);
  return ((n ^ n >>> 14) >>> 0) / 4294967296;
}
