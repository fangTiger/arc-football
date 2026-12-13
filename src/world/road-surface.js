import * as THREE from 'three';
import { along, intersections, segmentsOf } from './road-topology.js';

const TILE = 192;
const PADDING = 4;
const ATLAS_WIDTH = 4096;
const JOIN_RADIUS = 2;
const ARTERIES = new Set(['ring', 'radial', 'stub', 'shore', 'bridge']);
export const ROAD_SURFACE_Y = .59;
const typeAt = road => ARTERIES.has(road.name) ? 1 : [.72, .68, .46, .2][road.cls];
const cellOf = (x, z) => x + ',' + z;

function segmentBuckets(routes, cellSize, margin) {
  const buckets = new Map();
  for (const { segments } of routes.values()) for (const s of segments) {
    const pad = margin(s.road);
    const x0 = Math.floor((s.minX - pad) / cellSize), x1 = Math.floor((s.maxX + pad) / cellSize);
    const z0 = Math.floor((s.minZ - pad) / cellSize), z1 = Math.floor((s.maxZ + pad) / cellSize);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      if (!intersectsTile(s, x * cellSize - pad, z * cellSize - pad, cellSize + 2 * pad)) continue;
      const cell = cellOf(x, z);
      if (!buckets.has(cell)) buckets.set(cell, { x, z, items: [] });
      buckets.get(cell).items.push(s);
    }
  }
  return buckets;
}

function intersectsTile({ a, dx, dz }, x, z, size) {
  let lo = 0, hi = 1;
  if (dx) {
    const p = (x - a[0]) / dx, q = (x + size - a[0]) / dx;
    lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q));
  } else if (a[0] < x || a[0] > x + size) return false;
  if (dz) {
    const p = (z - a[1]) / dz, q = (z + size - a[1]) / dz;
    lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q));
  } else if (a[1] < z || a[1] > z + size) return false;
  return lo <= hi;
}

function findPoint({ segments }, distance) {
  const s = segments.find(({ at, length }) => distance <= at + length + 1e-5) ?? segments.at(-1);
  return { s, point: along(s.a, s.b, Math.max(0, Math.min(1, (distance - s.at) / s.length))) };
}

function mergeIntervals(entries) {
  const result = [];
  for (const [a, b] of entries.sort((left, right) => left[0] - right[0])) {
    const last = result.at(-1);
    if (last && a <= last[1] + .1) last[1] = Math.max(last[1], b);
    else result.push([a, b]);
  }
  return result;
}

export function roadJunctions(roads, bakedCrossing) {
  let id = 0;
  const routes = new Map();
  for (const road of roads) {
    if (road.y) continue;
    let total = 0;
    const segments = [];
    for (const segment of segmentsOf(road.pts)) {
      const dx = segment.b[0] - segment.a[0], dz = segment.b[1] - segment.a[1];
      const length = Math.hypot(dx, dz);
      if (length < 1e-3) continue;
      segments.push({ ...segment, dx, dz, length, at: total, tx: dx / length, tz: dz / length, road, id: id++ });
      total += length;
    }
    if (segments.length) routes.set(road, { segments, total, meetings: [], closed: [] });
  }
  const seen = new Set(), stride = id;
  for (const { items } of segmentBuckets(routes, 96, () => .05).values()) {
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      if (a.road === b.road || a.maxX < b.minX - .01 || b.maxX < a.minX - .01 ||
          a.maxZ < b.minZ - .01 || b.maxZ < a.minZ - .01) continue;
      const sine = Math.abs(a.tx * b.tz - a.tz * b.tx);
      if (sine < .28) continue;
      const key = Math.min(a.id, b.id) * stride + Math.max(a.id, b.id);
      if (seen.has(key)) continue;
      seen.add(key);
      for (const [u, v] of intersections(a.a, a.b, b.a, b.b)) {
        const radiusAlong = w => Math.min(23, (w * .455 + .8) / sine);
        routes.get(a.road).meetings.push({ at: a.at + u * a.length, radius: radiusAlong(b.road.w) });
        routes.get(b.road).meetings.push({ at: b.at + v * b.length, radius: radiusAlong(a.road.w) });
      }
    }
  }

  const crossings = [];
  for (const [road, route] of routes) {
    const { meetings, total } = route;
    meetings.sort((a, b) => a.at - b.at);
    const unique = [];
    for (const meeting of meetings) {
      const last = unique.at(-1);
      if (last && meeting.at < last.at + .75) last.radius = Math.max(last.radius, meeting.radius);
      else unique.push(meeting);
    }
    const gaps = mergeIntervals(unique.map(({ at, radius }) => [at - radius - 3.8, at + radius + 3.8]));
    route.closed = gaps;
    const crossingAt = (distance, sign) => {
      const { s, point } = findPoint(route, distance);
      crossings.push({ point, tx: s.tx, tz: s.tz, sign, road });
    };
    const designated = bakedCrossing?.(road);
    const marked = [];
    for (const [lo, hi] of gaps) {
      for (const sign of [-1, 1]) {
        const distance = sign === -1 ? lo + 1.9 : hi - 1.9;
        if (distance < 2.5 || distance > total - 2.5) continue;
        if (designated !== undefined && Math.abs(distance - designated) < 12) continue;
        crossingAt(distance, sign);
        marked.push(distance);
      }
    }
    if (designated > 2.5 && designated < total - 2.5 && !marked.some(at => Math.abs(at - designated) < 3)) {
      crossingAt(designated, -1);
      route.closed = mergeIntervals([...gaps, [designated - 2.8, designated + 2.8]]);
    }
  }
  return { routes, crossings };
}

function atlasTiles(routes, low) {
  const tiles = [...segmentBuckets(routes, TILE, road => road.w * .5 + PADDING * 6 + 3).values()]
    .filter(({ x, z, items }) => items.some(segment => {
      const pad = segment.road.w * .5 + 1.8;
      return intersectsTile(segment, x * TILE - pad, z * TILE - pad, TILE + 2 * pad);
    }));
  for (const tile of tiles) {
    const core = tile.x >= -8 && tile.x < 8 && tile.z >= -7 && tile.z < 7;
    const nearby = tile.x >= -11 && tile.x < 11 && tile.z >= -8 && tile.z < 10;
    tile.metre = core ? (low ? 2 : 1) : nearby ? 3 : 6;
    tile.pixels = TILE / tile.metre + 2 * PADDING;
    tile.groups = Map.groupBy(tile.items, s => s.road);
  }
  tiles.sort((a, b) => b.pixels - a.pixels);
  let x = 0, y = 0, row = 0, width = 1;
  for (const tile of tiles) {
    if (x + tile.pixels > ATLAS_WIDTH) { x = 0; y += row; row = 0; }
    tile.u = x; tile.v = y;
    row = Math.max(row, tile.pixels); x += tile.pixels;
    width = Math.max(width, x);
  }
  return { tiles, width, height: Math.max(1, y + row) };
}

function tracePaths(ctx, grouped, channel, expand = 0) {
  for (const [road, items] of grouped) {
    ctx.strokeStyle = channel ? ['#ff0000', '#00ff00', '#0000ff'][channel - 1]
      : 'rgb(' + Array(3).fill(Math.round(typeAt(road) * 255)).join(',') + ')';
    ctx.lineWidth = channel ? [road.w * .91, road.w * .91 + .75, road.w + 2.35][channel - 1] + expand : road.w + 2.35;
    ctx.beginPath();
    for (const { a, b } of items) { ctx.moveTo(...a); ctx.lineTo(...b); }
    ctx.stroke();
  }
}

// 两通道图集保存从步道到沥青的分段覆盖值，以及俯瞰使用的道路等级。
function createAtlas(layout) {
  const { tiles, width, height } = layout;
  const data = new Uint8Array(width * height * 2), canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  for (const tile of tiles) {
    const { pixels: n, metre, x, z, u, v, groups } = tile;
    if (canvas.width !== n) { canvas.width = canvas.height = n; }
    const setPass = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, n, n);
      ctx.globalCompositeOperation = 'lighten'; ctx.lineCap = 'round';
      ctx.setTransform(1 / metre, 0, 0, 1 / metre, PADDING - x * TILE / metre, PADDING - z * TILE / metre);
    };
    const close = metre === 1 ? JOIN_RADIUS : 0;
    setPass();
    for (const channel of [1, 2, 3]) tracePaths(ctx, groups, channel, close * 2);
    const mask = ctx.getImageData(0, 0, n, n).data;
    setPass();
    tracePaths(ctx, groups, 0);
    const type = ctx.getImageData(0, 0, n, n).data;
    const shifts = close ? [-2, 2, -2 * n, 2 * n, -n - 1, -n + 1, n - 1, n + 1] : [];
    for (let y = 0; y < n; y++) {
      let dst = ((v + y) * width + u) * 2;
      for (let x = 0, s = y * n * 4; x < n; x++, s += 4, dst += 2) {
        let field = 0;
        for (let c = 0; c < 3; c++) {
          let value = mask[s + c];
          // 先外扩再缩回，给交汇处的内角留圆弧。分块边缘使用同一世界坐标及留白。
          if (value && close && x >= 2 && x < n - 2 && y >= 2 && y < n - 2) {
            for (const offset of shifts) value = Math.min(value, mask[s + c + offset * 4]);
          }
          field += value * (c === 2 ? .4 : .3);
        }
        data[dst] = Math.round(field);
        data[dst + 1] = type[s];
      }
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGFormat);
  texture.name = 'city-road-coverage';
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function drawGeometry(layout, raised, routes, crossings) {
  const positions = [], coords = [], styles = [], indices = [];
  function vertex(x, y, z, u, v, mode, type, strength) {
    positions.push(x, y, z); coords.push(u, v); styles.push(mode, type, strength);
  }
  function quad(a, b, c, d, y, mode, type, strength, uv = [0, 0, 0, 0]) {
    const base = positions.length / 3;
    for (const [point, u, v] of [[a, uv[0], uv[1]], [b, uv[2], uv[1]], [c, uv[2], uv[3]], [d, uv[0], uv[3]]]) {
      vertex(point[0], y, point[1], u, v, mode, type, strength);
    }
    indices.push(base, base + 3, base + 1, base + 1, base + 3, base + 2);
  }
  const { width, height, tiles } = layout;
  for (const tile of tiles) {
    const [x, z] = [tile.x * TILE, tile.z * TILE];
    const u = (tile.u + PADDING) / width, v = (tile.v + PADDING) / height;
    quad([x, z], [x + TILE, z], [x + TILE, z + TILE], [x, z + TILE], ROAD_SURFACE_Y, 0, 0, 0,
      [u, v, u + TILE / tile.metre / width, v + TILE / tile.metre / height]);
  }

  for (const road of raised) {
    const { pts, y } = road, base = positions.length / 3;
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1;
      if (i) u += Math.hypot(x - a[0], z - a[1]);
      for (const side of [-1, 1]) {
        const offset = side * road.w / 2;
        vertex(x - dz * offset / length, y[i] + .55, z + dx * offset / length, u, offset, 1, typeAt(road), road.w);
      }
      if (i) {
        const j = base + i * 2;
        indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
      }
    }
  }

  function paint(point, tx, tz, near, far, left, right, road, power, kind = 2, offset = 0) {
    const [x, z] = point;
    const p = (u, v) => [x + tx * u - tz * v, z + tz * u + tx * v];
    quad(p(near, left), p(far, left), p(far, right), p(near, right), ROAD_SURFACE_Y + .013, kind, typeAt(road), power,
      [near + offset, left, far + offset, right]);
  }
  for (const [road, { closed, segments, total }] of routes) {
    if (road.w < 7 || road.zone === 'sub') continue;
    let gap = 0;
    for (const s of segments) {
      const end = Math.min(total - 2, s.at + s.length);
      let begin = Math.max(2, s.at);
      while (gap < closed.length && closed[gap][1] <= begin) gap++;
      for (let i = gap; i < closed.length && closed[i][0] < end; i++) {
        const [a, b] = closed[i];
        if (a > begin + .001) paint(s.a, s.tx, s.tz, begin - s.at, a - s.at, -.085, .085, road, .42, 4, s.at);
        begin = Math.max(begin, b);
      }
      if (end > begin + .001) paint(s.a, s.tx, s.tz, begin - s.at, end - s.at, -.085, .085, road, .42, 4, s.at);
    }
  }
  for (const { point, tx, tz, sign, road } of crossings) {
    if (road.zone === 'sub' || road.cls === 0) continue;
    const half = road.w * .355;
    paint(point, tx, tz, -.98, .98, -half, half, road, .61, 3);
    const stop = sign * 2.14;
    paint(point, tx, tz, stop - .105, stop + .105, sign < 0 ? 0 : -half, sign < 0 ? half : 0, road, .52);
  }

  const geometry = new THREE.BufferGeometry().setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aRoadUV', new THREE.Float32BufferAttribute(coords, 2));
  geometry.setAttribute('aRoadStyle', new THREE.Float32BufferAttribute(styles, 3));
  return geometry;
}

export function buildRoadSurface(roads, { low, bakedCrossing } = {}) {
  const { routes, crossings } = roadJunctions(roads, bakedCrossing);
  const layout = atlasTiles(routes, low);
  const { tiles, width, height } = layout;
  const texture = createAtlas(layout);
  const geometry = drawGeometry(layout, roads.filter(road => road.y), routes, crossings);
  return { geometry, texture, info: { tiles: tiles.length, width, height,
    coreMetresPerPixel: low ? 2 : 1, bytes: Math.round(width * height * 2 * 4 / 3) } };
}
