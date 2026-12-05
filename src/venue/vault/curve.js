import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

// 预采样等弧长路径，供管壁、胶囊和车辆共享。切线在拐角处连续。
export function vaultCurve(points) {
  const knots = points.map(point => new Vector3(...point));
  const samples = [], distances = [];
  const divisions = 24;
  let length = 0;
  for (let segment = 0; segment < knots.length - 1; segment++) {
    const a = knots[Math.max(0, segment - 1)], b = knots[segment], c = knots[segment + 1];
    const d = knots[Math.min(knots.length - 1, segment + 2)];
    for (let step = 0; step < divisions; step++) {
      const t = step / divisions, tt = t * t, ttt = tt * t;
      const p = new Vector3().addScaledVector(a, -.5 * ttt + tt - .5 * t)
        .addScaledVector(b, 1.5 * ttt - 2.5 * tt + 1)
        .addScaledVector(c, -1.5 * ttt + 2 * tt + .5 * t)
        .addScaledVector(d, .5 * ttt - .5 * tt);
      if (samples.length) length += p.distanceTo(samples.at(-1));
      samples.push(p);
      distances.push(length);
    }
  }
  const end = knots.at(-1);
  length += end.distanceTo(samples.at(-1));
  samples.push(end);
  distances.push(length);
  const last = distances.length - 1;

  function getPointAt(u, out = new Vector3()) {
    const offset = Math.min(1, Math.max(0, u)) * length;
    let low = 0, high = last;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (distances[mid] <= offset) low = mid;
      else high = mid;
    }
    const fraction = (offset - distances[low]) / (distances[high] - distances[low]);
    return out.copy(samples[low]).lerp(samples[high], fraction);
  }
  return {
    points: knots,
    getPointAt,
    getTangentAt: u => getPointAt(u + .002).sub(getPointAt(u - .002)).normalize(),
  };
}

export function vaultTube(curve, segments, radius, sides) {
  const positions = [], normals = [], uvs = [], indices = [];
  let normal = new Vector3(0, 1, 0);
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const point = curve.getPointAt(u), axis = curve.getTangentAt(u);
    normal.addScaledVector(axis, -normal.dot(axis)).normalize();
    const across = new Vector3().crossVectors(axis, normal);
    for (let j = 0; j <= sides; j++) {
      const v = j / sides, angle = v * Math.PI * 2;
      const n = new Vector3().addScaledVector(normal, Math.cos(angle)).addScaledVector(across, Math.sin(angle));
      normals.push(n.x, n.y, n.z);
      uvs.push(u, v);
      positions.push(point.x + n.x * radius, point.y + n.y * radius, point.z + n.z * radius);
      if (i && j) {
        const end = i * (sides + 1) + j, begin = end - sides - 1;
        indices.push(begin - 1, begin, end - 1, begin, end, end - 1);
      }
    }
  }
  return new BufferGeometry().setIndex(indices)
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('normal', new Float32BufferAttribute(normals, 3))
    .setAttribute('uv', new Float32BufferAttribute(uvs, 2));
}
