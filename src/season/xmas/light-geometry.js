import * as THREE from 'three';
import { DISTRICTS } from '../../world/catalog.js';
import { districtOf, PARK } from '../../world/world.js';
import { residentialStyle } from '../../world/street-style.js';
import { ADVENT_DISTRICTS } from './light-state.js';

const needles = new THREE.Color('#2e5a43').toArray();
const ribbon = new THREE.Color('#8e2939').toArray();
const gold = new THREE.Color('#ffc979').toArray();
const brass = new THREE.Color('#b78d5e').toArray();
const warm = new THREE.Color('#ffe3b0').toArray();

export const decoration = { trim: 0, bulb: 1, fuse: 2, window: 3, apartment: 4 };
const { trim, bulb, fuse, window: windowType, apartment } = decoration;
const lerp = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
const tintLight = district => new THREE.Color('#ffe3b0').lerp(new THREE.Color(DISTRICTS[district].color), .13).toArray();

export function lightGeometry() {
  const positions = [], colors = [], info = [], points = [], pointColors = [], pointInfo = [];
  const add = (point, color, props) => {
    positions.push(...point);
    colors.push(...color);
    info.push(...props);
  };
  const point = (p, color, props) => {
    points.push(...p);
    pointColors.push(...color);
    pointInfo.push(...props);
  };
  const triangle = (vertices, color, props) => {
    for (const p of vertices) add(p, color, props);
  };
  const quad = (a, b, c, d, color, props) => {
    triangle([a, b, c], color, props);
    triangle([a, c, d], color, props);
  };
  function stem(a, b, width, color, props) {
    const delta = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const side = delta > .0001 ? [(b[2] - a[2]) / delta * width, 0, (a[0] - b[0]) / delta * width] : [width, 0, 0];
    for (const axis of [side, delta > .0001 ? [0, width, 0] : [0, 0, width]]) {
      const offset = (p, sign) => p.map((coord, i) => coord + sign * axis[i]);
      quad(offset(a, -1), offset(a, 1), offset(b, 1), offset(b, -1), color, props);
    }
  }
  function lantern(p, radius, color, props) {
    const [x, y, z] = p;
    const edges = [[x + radius, y, z], [x, y, z + radius], [x - radius, y, z], [x, y, z - radius]];
    for (let i = 0; i < 4; i++) {
      const a = edges[i], b = edges[(i + 1) % 4];
      triangle([a, b, [x, y + radius, z]], color, props);
      triangle([b, a, [x, y - radius, z]], color, props);
    }
    point(p, color, props);
  }
  function geometry(vertices, tints, data) {
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
      .setAttribute('aTint', new THREE.Float32BufferAttribute(tints, 3))
      .setAttribute('aLight', new THREE.Float32BufferAttribute(data, 4));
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
    const p = at(i / density), q = at((i + 1) / density), light = at((i + .5) / density);
    batch.stem(p, q, .24, needles, [trim, 0, 0, 0]);
    light[1] -= .34;
    batch.lantern(light, .37, color, [bulb, ...direction, 2.4]);
  }
}

function lampRibbon(batch, [x, y, z]) {
  const lower = y - 4.8;
  const corners = [[.21, .21], [-.21, .21], [-.21, -.21], [.21, -.21], [.21, .21]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[i + 1], h = lower + i * .19;
    batch.quad([x + ax, h, z + az], [x + ax, h + .39, z + az],
      [x + bx, h + .58, z + bz], [x + bx, h + .19, z + bz], ribbon, [trim, 0, 0, 0]);
  }
  batch.stem([x, lower + 1.2, z], [x + .74, lower + 1.9, z + .23], .23, needles, [trim, 0, 0, 0]);
  batch.stem([x, lower + 1.2, z], [x - .69, lower + 1.88, z + .39], .2, needles, [trim, 0, 0, 0]);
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

function fuseLine(batch, district, clearance) {
  const start = [PARK.cx, 2.4, PARK.cz], [x, z] = DISTRICTS[district].label;
  const end = [x, 2.4, z];
  const length = Math.hypot(x - PARK.cx, z - PARK.cz);
  const steps = Math.ceil(length / 13);
  let edge = start;
  // 引信在城区边界止步，建筑占地处留空并在另一侧继续。
  for (let i = 0; i <= steps; i++) {
    const p = lerp(start, end, i / steps);
    if (i && districtOf(p[0], p[2]) === district) { edge = p; break; }
    edge = p;
    if (clearance(p[0], p[2]) > 1.5) batch.lantern(p, .37, warm, [fuse, 0, 0, 3.2]);
  }
  return edge;
}

export function cityDecorations({ lamps, lampRanges, lots, clearance }, apartments) {
  const batches = Object.fromEntries(ADVENT_DISTRICTS.map(id => [id, lightGeometry()]));
  const colors = Object.fromEntries(ADVENT_DISTRICTS.map(id => [id, tintLight(id)]));
  for (const { road, start, end, sides } of lampRanges) {
    if (road.zone === 'sub' || road.name === 'bridge' || road.name === 'belt') continue;
    for (let i = start; i + sides * 7 < end; i += 7) {
      const a = lamps.slice(i, i + 3), b = lamps.slice(i + sides * 7, i + sides * 7 + 3);
      const district = districtOf((a[0] + b[0]) / 2, (a[2] + b[2]) / 2);
      const batch = batches[district];
      if (!batch || Math.hypot(a[0], a[2] - 220) > 2300) continue;
      a[1] -= 1; b[1] -= 1;
      garland(batch, a, b, colors[district]);
      lampRibbon(batch, a);
      if (i + 2 * sides * 7 >= end) lampRibbon(batch, b);
      if (district === 'market' && road.cls <= 1 && i % 5 === 0) {
        batch.stem([a[0], .79, a[2]], [a[0] + 1.4, .79, a[2] + 1.4], .22, ribbon, [trim, 0, 0, 0]);
        batch.stem([a[0] + 1.4, .79, a[2] + 1.4], [a[0] + 2.8, .79, a[2] + 2.8],
          .22, warm, [trim, 0, 0, 0]);
      }
    }
  }
  lots.forEach((lot, i) => {
    if (i % 3 === 0 && batches[lot.district] && Math.hypot(lot.x, lot.z - 220) <= 2000) {
      streetWindows(batches[lot.district], lot, i);
    }
  });
  apartmentWindows(batches.civic, apartments);
  return ADVENT_DISTRICTS.map(id => ({ id, batch: batches[id], edge: fuseLine(batches[id], id, clearance) }));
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
