// 路网以中心线求交。坐标单位为米，容差只用于折线交点的浮点误差。
const EPS = 1e-5;
const LEVEL = .5;
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const delta = (a, b) => [a[0] - b[0], a[1] - b[1]];
const clamp = value => Math.max(0, Math.min(1, value));
export const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function projectPoint(point, a, b) {
  const [dx, dz] = delta(b, a);
  return clamp(((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / (dx * dx + dz * dz || 1));
}

// 平行重叠线段只在重叠区的端点建立节点。
export function intersections(a, b, c, d) {
  const v = delta(b, a), w = delta(d, c), offset = delta(c, a);
  const det = cross(v, w);
  if (Math.abs(det) > EPS) {
    const t = cross(offset, w) / det, u = cross(offset, v) / det;
    return t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS ? [[clamp(t), clamp(u)]] : [];
  }
  if (Math.abs(cross(offset, v)) > EPS) return [];
  const hits = [];
  for (const t of [0, 1, projectPoint(c, a, b), projectPoint(d, a, b)]) {
    const p = along(a, b, t), u = projectPoint(p, c, d);
    if (distance(p, along(c, d, u)) < EPS && !hits.some(([s]) => Math.abs(t - s) < EPS)) hits.push([t, u]);
  }
  return hits;
}

// 每 16 段折线记一个外框，整条的外框放在最前，远处的点一次比较就能排除。折线生成后不再改动。
const boxes = new WeakMap();
export function boxesOf(points) {
  const found = boxes.get(points);
  if (found?.count === points.length) return found.box;
  const box = [Infinity, -Infinity, Infinity, -Infinity];
  for (let from = 1; from < points.length; from += 16) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i = from - 1; i < Math.min(points.length, from + 16); i++) {
      const [x, z] = points[i];
      if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z;
    }
    box.push(a, b, c, d);
    if (a < box[0]) box[0] = a; if (b > box[1]) box[1] = b; if (c < box[2]) box[2] = c; if (d > box[3]) box[3] = d;
  }
  boxes.set(points, { count: points.length, box });
  return box;
}

export function inPolygon(points, x, z) {
  const box = boxesOf(points);
  if (z < box[2] || z > box[3] || x > box[1]) return false;
  let inside = false;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

// 边界有上千段，外框连续存放，逐段比较时不必反复读对象。
const frames = new WeakMap();
function framesOf(edges) {
  const found = frames.get(edges);
  if (found?.length === edges.length * 4) return found;
  const list = Float64Array.from(edges.flatMap(({ minX, maxX, minZ, maxZ }) => [minX, maxX, minZ, maxZ]));
  frames.set(edges, list);
  return list;
}

// 以边界真实交点裁切，合并连续可通行的区间，并保留原曲线折点。
export function cutRoad(points, boundaries, keep) {
  const frame = framesOf(boundaries);
  const runs = [];
  let part;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], cuts = [0, 1];
    const left = Math.min(a[0], b[0]), right = Math.max(a[0], b[0]), back = Math.min(a[1], b[1]), front = Math.max(a[1], b[1]);
    for (let k = 0, at = 0; k < boundaries.length; k++, at += 4) {
      if (right < frame[at] || left > frame[at + 1] || front < frame[at + 2] || back > frame[at + 3]) continue;
      const edge = boundaries[k];
      for (const [t] of intersections(a, b, edge.a, edge.b)) cuts.push(t);
    }
    cuts.sort((a, b) => a - b);
    for (let j = 1; j < cuts.length; j++) {
      const lo = cuts[j - 1], hi = cuts[j];
      if (hi - lo < EPS) continue;
      if (!keep(...along(a, b, (lo + hi) / 2))) {
        part = undefined;
        continue;
      }
      if (!part) {
        part = [along(a, b, lo)];
        runs.push(part);
      }
      part.push(along(a, b, hi));
    }
  }
  return runs;
}

export function segmentsOf(pts) {
  return pts.slice(1).map((b, i) => {
    const a = pts[i];
    return { a, b, minX: Math.min(a[0], b[0]), maxX: Math.max(a[0], b[0]),
      minZ: Math.min(a[1], b[1]), maxZ: Math.max(a[1], b[1]) };
  });
}

function indexRoads(roads) {
  const cells = new Map(), entries = [], size = 128;
  function keys(minX, maxX, minZ, maxZ) {
    const result = [];
    for (let x = Math.floor(minX / size); x <= Math.floor(maxX / size); x++) {
      for (let z = Math.floor(minZ / size); z <= Math.floor(maxZ / size); z++) result.push(x + ',' + z);
    }
    return result;
  }
  roads.forEach((road, route) => {
    segmentsOf(road.pts).forEach((segment, i) => {
      const entry = { ...segment, road, route, i, index: entries.length,
        y0: road.y?.[i] ?? 0, y1: road.y?.[i + 1] ?? 0, cuts: [0, 1] };
      entries.push(entry);
      for (const key of keys(segment.minX, segment.maxX, segment.minZ, segment.maxZ)) {
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(entry);
      }
    });
  });
  return { entries, nearby(minX, maxX, minZ, maxZ) {
    return new Set(keys(minX, maxX, minZ, maxZ).flatMap(key => cells.get(key) ?? []));
  } };
}

const elevation = (segment, t) => segment.y0 + (segment.y1 - segment.y0) * t;
const meets = (road, y, segment, t) => Math.abs(elevation(segment, t) - y) <= LEVEL ||
  // 跨海桥的三米桥台与引道是显式连接点。
  ((road.name === 'bridge' || segment.road.name === 'bridge') && Math.abs(y - elevation(segment, t)) <= 3.01);

export function roadDeadEnds(roads, { include = () => true, allow = () => false, allowGap = () => false,
  tolerance = .08, maxGap = 70 } = {}) {
  const index = indexRoads(roads), ends = [], tips = [];
  for (const road of roads) {
    const last = road.pts.length - 1;
    if (last < 1 || distance(road.pts[0], road.pts[last]) <= tolerance) continue;
    for (const at of [0, last]) {
      const point = road.pts[at], [x, z] = point, y = road.y?.[at] ?? 0;
      if (!include(point, road) || allow(point, road)) continue;
      const candidates = index.nearby(x - tolerance, x + tolerance, z - tolerance, z + tolerance);
      const joined = [...candidates].some(s => {
        if (s.road === road && (at === 0 ? s.i === 0 : s.i === last - 1)) return false;
        const t = projectPoint(point, s.a, s.b);
        return meets(road, y, s, t) && distance(point, along(s.a, s.b, t)) <= tolerance;
      });
      const tip = { point, road, tip: at, y };
      tips.push(tip);
      if (!joined) ends.push(tip);
    }
  }

  const gaps = [];
  const sameLine = (a, b) => a.zone === b.zone && a.axis === b.axis && a.line === b.line;
  const facing = (end, vector) => {
    const next = end.road.pts[end.tip === 0 ? 1 : end.tip - 1];
    const out = delta(end.point, next), length = Math.hypot(...out);
    return (out[0] * vector[0] + out[1] * vector[1]) / length > 0 &&
      Math.abs(cross(out, vector)) / length <= tolerance;
  };
  tips.forEach((end, i) => {
    for (let j = i + 1; j < tips.length; j++) {
      const other = tips[j];
      if (end.road === other.road || !sameLine(end.road, other.road) || Math.abs(end.y - other.y) > LEVEL) continue;
      const length = distance(end.point, other.point);
      if (length <= maxGap && facing(end, delta(other.point, end.point)) && facing(other, delta(end.point, other.point))) {
        const gap = { from: end.point, to: other.point, length, roads: [end.road, other.road] };
        if (!allowGap(gap)) gaps.push(gap);
      }
    }
  });
  return { ends, gaps };
}

// 手绘主干道路口允许米级吸附，避免环路与曲线采样误差留下缝隙。
export function snapRoadEnds(roads, maxDistance = 4) {
  const index = indexRoads(roads);
  return roads.map(road => {
    if (road.y) return road;
    const pts = road.pts.slice(), last = pts.length - 1;
    if (distance(pts[0], pts[last]) < EPS) return road;
    for (const at of [0, last]) {
      const point = pts[at], [x, z] = point, d = maxDistance;
      let best = d;
      for (const s of index.nearby(x - d, x + d, z - d, z + d)) {
        if (s.road === road) continue;
        const t = projectPoint(point, s.a, s.b), p = along(s.a, s.b, t), gap = distance(p, point);
        // 目标端点也可能移动，只吸附到稳定的线段内部或闭环。
        const atTip = (s.i === 0 && t < EPS) || (s.i === s.road.pts.length - 2 && 1 - t < EPS);
        if (gap < best && meets(road, 0, s, t) && (!atTip || s.road.y || distance(s.road.pts[0], s.road.pts.at(-1)) < EPS)) {
          best = gap;
          pts[at] = p;
        }
      }
    }
    return { ...road, pts };
  });
}

// 交叉口是真实图节点。递归收回只通向断头的分支，保留路口之间的短连接。
export function retainConnectedRoads(roads, allowEnd) {
  const { entries, nearby } = indexRoads(roads);
  for (const s of entries) {
    for (const b of nearby(s.minX - EPS, s.maxX + EPS, s.minZ - EPS, s.maxZ + EPS)) {
      if (b.index <= s.index || b.maxX < s.minX - EPS || b.minX > s.maxX + EPS ||
          b.maxZ < s.minZ - EPS || b.minZ > s.maxZ + EPS) continue;
      for (const [t, u] of intersections(s.a, s.b, b.a, b.b)) {
        if (!meets(s.road, elevation(s, t), b, u)) continue;
        s.cuts.push(t);
        b.cuts.push(u);
      }
    }
  }

  const nodes = new Map(), edges = roads.map(() => []);
  const nodeAt = (point, y) => {
    const key = point.map(n => Math.round(n * 1e4)).join(',');
    if (!nodes.has(key)) nodes.set(key, []);
    const stack = nodes.get(key);
    const found = stack.find(node => Math.abs(node.y - y) <= LEVEL);
    if (found) return found;
    const node = { point, y, degree: 0, edges: [], keep: false };
    stack.push(node);
    return node;
  };
  for (const s of entries) {
    s.cuts.sort((a, b) => a - b);
    let start = 0;
    for (const end of s.cuts) {
      if (end - start < EPS) continue;
      const a = nodeAt(along(s.a, s.b, start), elevation(s, start));
      const b = nodeAt(along(s.a, s.b, end), elevation(s, end));
      if (a !== b) {
        const duplicate = a.edges.find(edge => (edge.a === b || edge.b === b));
        const edge = { a, b, removed: Boolean(duplicate) };
        edges[s.route].push(edge);
        if (!duplicate) {
          a.edges.push(edge); a.degree++;
          b.edges.push(edge); b.degree++;
        }
        if (s.road.y || (start === 0 && s.i === 0 && allowEnd(a.point, s.road))) a.keep = true;
        if (s.road.y || (end === 1 && s.i === s.road.pts.length - 2 && allowEnd(b.point, s.road))) b.keep = true;
      }
      start = end;
    }
  }

  const leaves = [...nodes.values()].flat().filter(node => node.degree === 1 && !node.keep);
  for (const leaf of leaves) {
    for (const edge of leaf.edges) {
      if (edge.removed) continue;
      edge.removed = true;
      const other = edge.a === leaf ? edge.b : edge.a;
      if (--other.degree === 1 && !other.keep) leaves.push(other);
    }
  }
  return roads.flatMap((road, index) => {
    if (road.y) return [road];
    const chunks = [];
    let pts;
    for (const edge of edges[index]) {
      if (edge.removed) { pts = undefined; continue; }
      if (!pts) { pts = [edge.a.point, edge.b.point]; chunks.push(pts); }
      else if (pts.length === 2 && road.axis !== undefined) pts[1] = edge.b.point;
      else pts.push(edge.b.point);
    }
    return chunks.map(pts => ({ ...road, pts }));
  });
}
