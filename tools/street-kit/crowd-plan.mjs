// 街区行人计划：人行道上的步行路线，以及店门口停留的人。离线计算后写进 plan.json。
import { rng } from '../../src/world/kit.js';
import { inSite } from '../../src/world/site-footprint.js';
import { landGap, lotBox, lotGap, pointBox, roadBox, roadGap, spatial } from '../../src/world/roam/streets/placement.js';

const LANES = [[2.8, 1], [3.7, -1]];   // [离路缘的距离, 行走方向]，灯杆和行道树都在 2.5 米以内
const STEP = 1.5;

/**
 * @param {{area: object, buildings: object[], roads: object[], trees: object[], props: object[]}} plan 街景计划
 * @param {object[]} sites 场所用地
 * @param {number[][]} coast 岸线
 * @param {{w: number, points: number[][]}} [canal] 运河
 * @param {{others?: object[], outside?: (point: object) => boolean}} [options] 外城用：其他城区的楼、只在城区外布置的判断，以及人流相对内城的比例
 * @returns {{walks: {points: number[][], count: number}[], stands: object[]}}
 */
export function planCrowd({ area, buildings, roads, trees, props }, sites, coast, canal, { others = [], outside = () => true, thin = 1 } = {}) {
  const random = rng(20611), walks = [], stands = [];
  const roadsAt = spatial(roadBox, 2, roads), lotsAt = spatial(lotBox, 1, [...buildings, ...others]), treesAt = spatial(pointBox, 1, trees), propsAt = spatial(pointBox, 1, props), standsAt = spatial(pointBox, 5);
  const free = (x, z, wall = .7) => Math.hypot(x - area.x, z - area.z) < area.r - 4 && outside({ x, z })
    && roadsAt.near(x, z).every(road => roadGap(x, z, road) > 1.6) && lotsAt.near(x, z).every(lot => lotGap(x, z, lot) > wall)
    && !sites.some(site => inSite(site, x, z, 1)) 
    && treesAt.near(x, z).every(tree => Math.hypot(tree.x - x, tree.z - z) > .6) && propsAt.near(x, z).every(prop => Math.hypot(prop.x - x, prop.z - z) > .75) && landGap(coast, x, z, canal) > 2;
  for (const { a, b, w } of roads) {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz), tx = dx / length, tz = dz / length;
    if (length < 16) continue;
    for (const side of [-1, 1]) for (const [gap, turn] of LANES) {
      const off = (w / 2 + gap) * side;
      let run = [];
      const close = () => {
        const span = (run.length - 1) * STEP;
        if (span >= 15 && (thin === 1 || random() < thin * 1.4)) {
          const ends = [run[0], run.at(-1)];
          walks.push({ points: turn * side > 0 ? ends : ends.reverse(), count: Math.max(1, Math.round(span / 19 * thin + random() - .5)) });
        }
        run = [];
      };
      for (let at = 0; at <= length; at += STEP) {
        const x = a[0] + tx * at + tz * off, z = a[1] + tz * at - tx * off;
        if (free(x, z)) run.push([x, z]);
        else close();
      }
      close();
    }
  }
  // 店门口：两三人聊天，或一个人看手机、等人
  for (const { x, z, yaw, width, name } of buildings.flatMap(({ shops }) => shops)) {
    if (name < 0 || random() > .34 * thin) continue;
    const along = (random() - .5) * width * .6, nx = Math.sin(yaw), nz = Math.cos(yaw);
    const cx = x + nx * 1.05 + nz * along, cz = z + nz * 1.05 - nx * along;
    if (!free(cx, cz, .6) || standsAt.near(cx, cz).some(other => Math.hypot(other.x - cx, other.z - cz) < 5)) continue;
    const roll = random(), size = roll < .42 ? 1 : roll < .82 ? 2 : 3;
    if (size === 1) { stands.push(standsAt.add({ x: cx, z: cz, yaw: yaw + (random() - .5) * 1.6, use: random() < .6 ? 'phone' : 'stand' })); continue; }
    const turn = random() * 6.283, reach = size === 2 ? .46 : .58, spots = [];
    for (let i = 0; i < size; i++) {
      const at = turn + i * 6.283 / size;
      spots.push({ x: cx + Math.sin(at) * reach, z: cz + Math.cos(at) * reach, yaw: at + Math.PI, use: i ? 'listen' : 'talk' });
    }
    if (spots.every(spot => free(spot.x, spot.z, .35))) stands.push(...spots.map(standsAt.add));
  }
  return { walks, stands };
}
