import * as THREE from 'three';
import { DISTRICTS } from '../../world/catalog.js';
import { districtOf } from '../../world/world.js';
import { residentialStyle } from '../../world/street-style.js';
import { ADVENT_DISTRICTS } from './light-state.js';

const needles = new THREE.Color('#2e5a43').toArray();
const ribbon = new THREE.Color('#8e2939').toArray();
const gold = new THREE.Color('#ffc979').toArray();
const brass = new THREE.Color('#b78d5e').toArray();
const warm = new THREE.Color('#ffe3b0').toArray();

export const decoration = { trim: 0, bulb: 1, window: 3, apartment: 4 };
const { trim, bulb, window: windowType, apartment } = decoration;
const lerp = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
const tintLight = district => new THREE.Color('#ffe3b0').lerp(new THREE.Color(DISTRICTS[district].color), .13).toArray();

/** 逐个写入的浮点数组，装满就翻倍。全城灯饰有上百万个数，先攒普通数组再转换太慢。 */
function floats() {
  let data = new Float32Array(1536), count = 0;
  return {
    push(list) {
      const size = list.length;
      if (count + size > data.length) { const wider = new Float32Array(data.length * 2); wider.set(data); data = wider; }
      data[count++] = list[0]; data[count++] = list[1]; data[count++] = list[2];
      if (size > 3) data[count++] = list[3];
    },
    done: () => data.slice(0, count),
  };
}

/** @param {ReturnType<typeof lightGeometry>} [shared] 远景光点并入这一批，本批只留近景网格 */
export function lightGeometry(shared) {
  const [positions, colors, info, points, pointColors, pointInfo] = Array.from({ length: 6 }, floats);
  const add = (point, color, props) => {
    positions.push(point);
    colors.push(color);
    info.push(props);
  };
  const point = shared?.point ?? ((p, color, props) => {
    points.push(p);
    pointColors.push(color);
    pointInfo.push(props);
  });
  const triangle = (vertices, color, props) => {
    for (const p of vertices) add(p, color, props);
  };
  const quad = (a, b, c, d, color, props) => {
    triangle([a, b, c], color, props);
    triangle([a, c, d], color, props);
  };
  // twig 为 [起点里程, 终点里程]（以一段彩带为 1）：横向坐标也写进 aLight，着色器据此画松针
  function stem(a, b, width, color, props, twig) {
    const delta = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const side = delta > .0001 ? [(b[2] - a[2]) / delta * width, 0, (a[0] - b[0]) / delta * width] : [width, 0, 0];
    for (const axis of [side, delta > .0001 ? [0, width, 0] : [0, 0, width]]) {
      const offset = (p, sign) => p.map((coord, i) => coord + sign * axis[i]);
      const corners = [offset(a, -1), offset(a, 1), offset(b, 1), offset(b, -1)];
      if (!twig) { quad(...corners, color, props); continue; }
      const spots = [[twig[0], -1], [twig[0], 1], [twig[1], 1], [twig[1], -1]];
      for (const i of [0, 1, 2, 0, 2, 3]) add(corners[i], color, [props[0], ...spots[i], 1]);
    }
  }
  function lantern(p, radius, color, props, far = true) {
    const [x, y, z] = p;
    const edges = [[x + radius, y, z], [x, y, z + radius], [x - radius, y, z], [x, y, z - radius]];
    for (let i = 0; i < 4; i++) {
      const a = edges[i], b = edges[(i + 1) % 4];
      triangle([a, b, [x, y + radius, z]], color, props);
      triangle([b, a, [x, y - radius, z]], color, props);
    }
    if (far) point(p, color, props);
  }
  function geometry(vertices, tints, data) {
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(vertices.done(), 3))
      .setAttribute('aTint', new THREE.BufferAttribute(tints.done(), 3))
      .setAttribute('aLight', new THREE.BufferAttribute(data.done(), 4));
  }
  return { triangle, quad, stem, lantern, point,
    mesh: () => geometry(positions, colors, info), points: () => geometry(points, pointColors, pointInfo) };
}

function garland(batch, a, b, color) {
  const distance = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const direction = [(b[0] - a[0]) / distance, (b[2] - a[2]) / distance];
  const at = t => {
    const p = lerp(a, b, t);
    p[1] -= 1.8 * Math.sin(Math.PI * t);
    return p;
  };
  const density = Math.ceil(distance / 4.5);
  for (let i = 0; i < density; i++) {
    const p = at(i / density), q = at((i + 1) / density);
    batch.stem(p, q, .34, needles, [trim], [i, i + 1]);
    // 每段三只小灯泡，远处只留中间一只的光点
    for (const [k, offset] of [1 / 6, .5, 5 / 6].entries()) {
      const light = at((i + offset) / density);
      light[1] -= .2 + .06 * (k % 2);
      batch.lantern(light, .13, color, [bulb, ...direction, 2.4], k === 1);
    }
  }
}

/** 灯头朝路外的单位方向，沿它走 POLE 米就是漫游街景里灯杆的位置。 */
export function lampShoulder(road, x, z) {
  let best = Infinity, nx = 0, nz = 0;
  for (let i = 1; i < road.pts.length; i++) {
    const [ax, az] = road.pts[i - 1], [bx, bz] = road.pts[i], dx = bx - ax, dz = bz - az;
    const squared = dx * dx + dz * dz;
    if (!squared) continue;
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / squared, 0, 1);
    const distance = (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2;
    if (distance >= best) continue;
    best = distance;
    const side = Math.sign((z - az) * dx - (x - ax) * dz) || 1;
    const length = Math.sqrt(squared);
    nx = -dz / length * side;
    nz = dx / length * side;
  }
  return [nx, nz];
}

export const POLE = 2.4;
export const TILE = 240;

/** 灯杆上的节日装饰：三圈细缎带、一枝松针和一只蝴蝶结，朝路的两面都看得到。 */
function lampRibbon(batch, [x, y, z], [nx, nz]) {
  const lower = y - 4.8, plain = [trim, 0, 0, 0], dark = ribbon.map(n => n * .55);
  const ring = n => [x + .2 * Math.cos(n * Math.PI / 4), lower + n * .055, z + .2 * Math.sin(n * Math.PI / 4)];
  for (let n = 0; n < 24; n++) {
    const a = ring(n), b = ring(n + 1);
    batch.quad(a, b, [b[0], b[1] + .13, b[2]], [a[0], a[1] + .13, a[2]], n % 2 ? ribbon : dark, plain);
  }
  for (const face of [-1, 1]) {
    // u 沿街、v 向上，贴在灯杆外沿
    const at = (u, v, out = .24) => [x - nz * u + nx * out * face, lower + 1.62 + v, z + nx * u + nz * out * face];
    batch.stem(at(-.52, -.04, .2), at(.52, -.04, .2), .2, needles, [trim], [0, .24]);
    for (const side of [-1, 1]) {
      batch.triangle([at(0, 0), at(side * .36, .19, .3), at(side * .42, .02, .34)], ribbon, plain);
      batch.triangle([at(0, 0), at(side * .42, .02, .34), at(side * .33, -.13, .3)], dark, plain);
      batch.quad(at(side * .02, 0, .28), at(side * .10, 0, .28), at(side * .27, -.58, .28), at(side * .15, -.52, .28), ribbon, plain);
    }
    batch.quad(at(-.07, -.07, .36), at(.07, -.07, .36), at(.07, .08, .36), at(-.07, .08, .36), ribbon, plain);
  }
}

function windowShape(batch, at, size, star, threshold, apartmentWindow) {
  const type = apartmentWindow ? apartment : windowType;
  const detail = [type, threshold, 0, 2.2];
  if (star) {
    for (let i = 0; i < 14; i++) {
      const edge = n => {
        const theta = n / 14 * Math.PI * 2;
        const r = n % 2 ? .38 : 1;
        return at(Math.sin(theta) * r * size, Math.cos(theta) * r * size);
      };
      batch.triangle([at(0, 0), edge(i), edge(i + 1)], warm, detail);
    }
  } else {
    const tail = -size * .63;
    batch.quad(at(-size, tail), at(size, tail), at(size, tail + .11), at(-size, tail + .11), brass, detail);
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3, x = u * size * .87;
      const top = (.84 - .55 * u ** 2) * size;
      batch.quad(at(x - .048, tail), at(x + .048, tail), at(x + .048, top - .05), at(x - .048, top - .05), brass, detail);
      batch.triangle([at(x - .092, top - .06), at(x + .092, top - .06), at(x, top + .17)], gold, detail);
    }
  }
  batch.point(at(0, 0), gold, detail);
}

function streetWindows(batch, lot, i) {
  const style = residentialStyle(lot);
  if (![0, 3, 8, 9].includes(style) || lot.h < 8) return;
  const bay = style === 8 ? 1.85 : style === 9 ? 2.65 : 2.4;
  const floor = style === 9 ? 2.9 : 3.1;
  const base = style === 3 || style === 8 ? 4.8 : 3.4;
  const cos = Math.cos(lot.rot), sin = Math.sin(lot.rot);
  // 窗格依照立面着色器的开间和楼层坐标，装饰贴在玻璃外沿。
  for (const side of [-1, 1]) {
    const span = lot.w / 2, z = (lot.d / 2 + .065) * side;
    for (let u = 2 + i % 3; u < lot.w - 1; u += bay * (3 + i % 2)) {
      const along = (side < 0 ? u : -u) + 4096;
      const snapped = ((Math.floor(along / bay) + .5) * bay - 4096) * -side - span;
      if (Math.abs(snapped) > span - .65) continue;
      for (let row = 0; row < Math.min(3, Math.floor((lot.h - base - 1.4) / floor)); row += 2) {
        const y = (lot.y ?? 0) + base + (row + .56) * floor;
        const at = (dx, dy) => [lot.x + (snapped + dx) * cos + z * sin, y + dy,
          lot.z - (snapped + dx) * sin + z * cos];
        const seed = Math.abs(Math.sin(i * 91.64 + u * 3.73 + row * 43 + side * 19));
        windowShape(batch, at, .46, seed > .5, seed, false);
      }
    }
  }
}

function apartmentWindows(batch, building) {
  building.group.updateWorldMatrix(true, false);
  const position = new THREE.Vector3();
  for (const face of [-1, 1]) {
    for (let row = 2; row < 18; row++) {
      for (let column = -3; column <= 3; column++) {
        const x = column * 4.35 + .66;
        const at = (dx, dy) => position.set(x + dx, row * 4 + 2.3 + dy, -3 + face * 10.57)
          .applyMatrix4(building.group.matrixWorld).toArray();
        const seed = Math.abs(Math.sin(row * 43.3 + column * 59.7 + face * 19.1));
        windowShape(batch, at, .83, (row + column) % 2 === 0, seed, true);
      }
    }
  }
}

/** @param {(x: number, z: number, radius: number) => boolean} [open] 这一点能不能立灯杆；场所用地和楼里没有灯杆，不挂装饰 */
export function cityDecorations({ lamps, lampRanges, lots }, apartments, open = () => true) {
  // 远景光点每个城区一批；近景网格按 TILE 米分块，只画镜头附近的
  const batches = Object.fromEntries(ADVENT_DISTRICTS.map(id => [id, { far: lightGeometry(), tiles: new Map() }]));
  const tile = ({ far, tiles }, x, z) => {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE), key = i + ':' + j;
    if (!tiles.has(key)) tiles.set(key, { batch: lightGeometry(far), center: [(i + .5) * TILE, (j + .5) * TILE] });
    return tiles.get(key).batch;
  };
  const colors = Object.fromEntries(ADVENT_DISTRICTS.map(id => [id, tintLight(id)]));
  for (const { road, start, end, sides } of lampRanges) {
    if (road.zone === 'sub' || road.name === 'bridge' || road.name === 'belt') continue;
    for (let i = start; i + sides * 7 < end; i += 7) {
      const light = lamps.slice(i, i + 3), next = lamps.slice(i + sides * 7, i + sides * 7 + 3);
      const district = districtOf((light[0] + next[0]) / 2, (light[2] + next[2]) / 2);
      if (!batches[district] || Math.hypot(light[0], light[2] - 220) > 2300) continue;
      // 彩带和缎带都系在灯杆上，不挂在伸到路面上方的灯头
      const outA = lampShoulder(road, light[0], light[2]), outB = lampShoulder(road, next[0], next[2]);
      const [a, b] = [[light, outA], [next, outB]].map(([[x, y, z], [nx, nz]]) => [x + nx * POLE, y - 1, z + nz * POLE]);
      const batch = tile(batches[district], (a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
      const [hasA, hasB] = [a, b].map(([x, , z]) => open(x, z, .4));
      if (hasA && hasB) garland(batch, a, b, colors[district]);
      if (hasA) lampRibbon(batch, a, outA);
      if (hasB && i + 2 * sides * 7 >= end) lampRibbon(batch, b, outB);
      if (district === 'market' && road.cls <= 1 && i % 5 === 0) {
        batch.stem([light[0], .79, light[2]], [light[0] + 1.4, .79, light[2] + 1.4], .22, ribbon, [trim, 0, 0, 0]);
        batch.stem([light[0] + 1.4, .79, light[2] + 1.4], [light[0] + 2.8, .79, light[2] + 2.8],
          .22, warm, [trim, 0, 0, 0]);
      }
    }
  }
  lots.forEach((lot, i) => {
    if (i % 3 === 0 && batches[lot.district] && Math.hypot(lot.x, lot.z - 220) <= 2000) {
      streetWindows(tile(batches[lot.district], lot.x, lot.z), lot, i);
    }
  });
  const { x, z } = apartments.group.getWorldPosition(new THREE.Vector3());
  apartmentWindows(tile(batches.civic, x, z), apartments);
  return ADVENT_DISTRICTS.map(id => ({ id, far: batches[id].far, tiles: [...batches[id].tiles.values()] }));
}

export function tunnelGeometry(gates) {
  const batch = lightGeometry();
  for (const { point: [x, z], side: [sx, sz], width, distance } of gates) {
    const radius = width / 2 + .8, spring = 5.3;
    const at = (u, y) => [x + sx * u, y, z + sz * u];
    const props = [trim, distance, 0, 0];
    const lights = [bulb, distance, 0, 3.1];
    for (const sign of [-1, 1]) {
      batch.stem(at(radius * sign, .65), at(radius * sign, spring), .24, brass, props);
      for (let y = 1.2; y < spring; y += 1.05) batch.lantern(at(radius * sign, y), .28, warm, lights);
    }
    for (let i = 0; i <= 18; i++) {
      const arch = theta => at(Math.cos(theta) * radius, spring + Math.sin(theta) * 6.4);
      const theta = Math.PI * i / 18;
      const p = arch(theta);
      if (i) batch.stem(arch(theta - Math.PI / 18), p, .22, brass, props);
      batch.lantern(p, i === 9 ? .48 : .32, warm, lights);
    }
  }
  return batch;
}
