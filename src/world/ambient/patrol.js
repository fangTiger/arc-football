import { Vector3 } from 'three';

export const PATROL_DURATION = 90_000;

// 世界坐标依次取体育场、金融天际线、跨链桥、港湾、市集与放映厅。
const route = [
  [[970, 1050, 1490], [-160, 50, -380]],
  [[-230, 650, 940], [-710, 88, -280]],
  [[-1640, 550, 160], [-780, 130, -465]],
  // 从外海高位掠过桥北侧，注视点沿桥向港湾推进，避免镜头越过注视点。
  [[-1420, 620, -1390], [-285, 70, -1510]],
  [[350, 470, -2250], [350, 60, -1010]],
  [[1780, 470, -1580], [950, 62, -895]],
  [[1680, 290, 610], [970, 36, 55]],
  [[505, 145, 970], [365, 30, 740]],
];

const loop = route.length;
const steps = loop * 48;

function interpolate(points, phase, out) {
  const i = Math.floor(phase), u = phase - i, u2 = u * u, u3 = u2 * u;
  // 闭合 Catmull-Rom 曲线用前后机位估算切线。
  return out.copy(points[(i + loop - 1) % loop]).multiplyScalar(-.5 * u + u2 - .5 * u3)
    .addScaledVector(points[i % loop], 1 - 2.5 * u2 + 1.5 * u3)
    .addScaledVector(points[(i + 1) % loop], .5 * u + 2 * u2 - 1.5 * u3)
    .addScaledVector(points[(i + 2) % loop], -.5 * u2 + .5 * u3);
}

export function createPatrol() {
  const positions = route.map(([position]) => new Vector3(...position));
  const targets = route.map(([, target]) => new Vector3(...target));
  const shot = { position: new Vector3(), target: new Vector3(), fov: 44 };
  const point = new Vector3(), prior = positions[0].clone(), lengths = [0];
  // 预先采样弧长，让镜头在较长的区段分配更多时间。
  for (let index = 1; index <= steps; index++) {
    interpolate(positions, index * loop / steps, point);
    lengths.push(lengths[index - 1] + point.distanceTo(prior));
    prior.copy(point);
  }
  return elapsed => {
    const distance = elapsed % PATROL_DURATION / PATROL_DURATION * lengths[steps];
    const high = lengths.findIndex(length => length > distance);
    const low = high - 1;
    const phase = (low + (distance - lengths[low]) / (lengths[high] - lengths[low])) * loop / steps;
    interpolate(positions, phase, shot.position);
    interpolate(targets, phase, shot.target);
    return shot;
  };
}

export function createPatrolFocus(places) {
  const projected = new Vector3();
  let candidate, since, shown;
  return (camera, target, now) => {
    let nearest = null, distance = 470 ** 2;
    for (const { id, base } of places) {
      const squared = (base.x - target.x) ** 2 + (base.z - target.z) ** 2;
      if (squared >= distance) continue;
      projected.copy(base).project(camera);
      if (Math.abs(projected.x) > .7 || Math.abs(projected.y) > .7 || Math.abs(projected.z) > 1) continue;
      nearest = id;
      distance = squared;
    }
    if (nearest !== candidate) {
      candidate = nearest;
      since = now;
    }
    if (!candidate || candidate === shown || now - since < 650) return null;
    shown = candidate;
    return candidate;
  };
}
