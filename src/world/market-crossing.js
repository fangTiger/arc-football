import { ZONES } from './world.js';

export const isMarketTrafficRoad = road => road.zone === 'mkt' && road.axis === 0 && road.line === 1;
export const marketCarsPerLane = 8;
export const marketSpeed = 7.4;

export function marketCrossing(road) {
  const [a, b] = [road.pts[0], road.pts.at(-1)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = (b[0] - a[0]) / length, tz = (b[1] - a[1]) / length;
  const { c, sp } = ZONES.mkt;
  // 与 roadMesh 的网格纵坐标一致，选市集主街南端路口北侧的现有斑马线。
  const from = (a[0] - c[0]) * tx + (a[1] - c[1]) * tz;
  const distance = 4 * sp - 8.3 - from;
  return { x: a[0] + tx * distance, z: a[1] + tz * distance, tx, tz,
    fraction: distance / length, period: length / (marketCarsPerLane * marketSpeed),
    start: 2.8, duration: 7.8, spacing: sp };
}
