import { ZONES } from './world.js';

export const isMarketTrafficRoad = road => road.zone === 'mkt' && road.axis === 0 && road.line === 1;
const maxCarsPerLane = 8;
export const marketSpeed = 7.4;

export function marketCrossing(road) {
  const [a, b] = [road.pts[0], road.pts.at(-1)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = (b[0] - a[0]) / length, tz = (b[1] - a[1]) / length;
  const { c, sp } = ZONES.mkt;
  // 与 roadMesh 的网格纵坐标一致，选市集主街南端路口北侧的现有斑马线。
  const from = (a[0] - c[0]) * tx + (a[1] - c[1]) * tz;
  const distance = 4 * sp - 8.3 - from;
  const start = 2.8, duration = 7.8;
  // 两侧留出同等清空时间，路段裁短时同步减少每向车数。
  const carsPerLane = Math.max(1, Math.min(maxCarsPerLane, Math.floor(length / ((2 * start + duration) * marketSpeed))));
  return { x: a[0] + tx * distance, z: a[1] + tz * distance, tx, tz,
    fraction: distance / length, period: length / (carsPerLane * marketSpeed),
    carsPerLane, start, duration, spacing: sp };
}
