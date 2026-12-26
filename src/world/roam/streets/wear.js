// 街道做旧：空调外机、消防梯、落水管、架空电线，以及井盖、补丁、油渍、纸屑和海报贴花。位置由楼体种子决定，每次相同。
import { MeshBasicMaterial } from 'three';
import { rng } from '../../kit.js';
import { snowGLSL, snowUniforms } from '../../snow-cover.js';
import { BEAM_GLSL, STREET_GLSL } from './materials.js';
import { BASE } from './placement.js';

const ROAD = .597, WALK = .716, HIGH = 30; // 楼上零件只放到 30 米高，更高处看不清

/** 相邻路灯之间的电线。 */
export const cableItems = pairs => pairs.map(([a, b, far]) => [(a.x + b.x) / 2, BASE + 8.2, (a.z + b.z) / 2, Math.atan2(-(b.z - a.z), b.x - a.x), far, .55 + far * .012, 1]);

/**
 * @param {object} plan 街景计划
 * @param {(building: object) => Record<string, number[][]>} partsOf 楼面零件清单
 * @param {number} seed 路面贴花的随机种子，各方格不同
 * @returns {Record<'ac' | 'escape' | 'pipe' | 'decal', number[][]>} 每项为 [x, y, z, 朝向, 横, 竖, 深, 附加数据]
 */
export function planWear(plan, partsOf, seed = 4417) {
  const out = { ac: [], escape: [], pipe: [], decal: [] };
  const decal = (x, y, z, yaw, wide, long, kind, upright = 0) => out.decal.push([x, y, z, yaw, wide, long, 1, [kind, upright, 0, 0]]);
  for (const building of plan.buildings) {
    const random = rng(building.seed * 7 + 29), { punched = [] } = partsOf(building), { faces, shops, wall, kind } = building;
    // 有些楼家家装空调，有些楼几乎没有
    const share = random() < .3 ? .04 : .16 + random() * .2, brick = wall < 2 && kind === 'punched';
    const ladders = new Set();
    if (brick) for (const face of faces) if (face.street && !face.hidden && face.width > 12 && random() < .75) {
      const count = Math.max(1, Math.round(face.width / 3.2)), at = Math.floor((.2 + random() * .6) * count), u = (at + .5) * face.width / count - face.width / 2;
      ladders.add((face.x + face.nz * u).toFixed(1) + ',' + (face.z - face.nx * u).toFixed(1));
    }
    for (const [x, y, z, yaw, , stretch] of punched) {
      if (y > HIGH) continue;
      if (ladders.has(x.toFixed(1) + ',' + z.toFixed(1))) out.escape.push([x, y + .42, z, yaw, 1, stretch, 1]);
      else if (random() < share) out.ac.push([x + Math.cos(yaw) * (random() - .5) * .7, y + .74 * stretch, z - Math.sin(yaw) * (random() - .5) * .7, yaw, 1, 1, 1]);
    }
    for (const face of faces) {
      if (face.hidden || kind === 'curtain' || random() < .35) continue;
      const u = (random() < .5 ? -1 : 1) * (face.width / 2 - .22), top = Math.min(building.h - 1.4, 46);
      out.pipe.push([face.x + face.nz * u, BASE, face.z - face.nx * u, face.yaw, 1, top - BASE, 1]);
    }
    for (const { x, z, yaw, width, name } of shops) {
      if (name >= 0) continue;
      const side = (random() - .5) * width * .45, out1 = .13, lift = BASE + 1.35 + random() * .35;
      const put = (offset, gap, w, h, kind) => decal(x + Math.cos(yaw) * offset + Math.sin(yaw) * gap, lift, z - Math.sin(yaw) * offset + Math.cos(yaw) * gap, yaw, w, h, kind, 1);
      if (random() < .45) put(side, -out1, 2.6, 1.9, 14);
      else for (let k = 0, n = 1 + Math.floor(random() * 3); k < n; k++) put(side + (k - 1) * .98, -out1 + k * .004, 1.25, 1.25, 8 + Math.floor(random() * 6));
    }
  }
  // 路面：井盖和补丁落在车道上，雨水篦贴着路缘
  const random = rng(seed);
  for (const { w, points } of plan.lines) for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], far = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / far, dz = (bz - az) / far, yaw = Math.atan2(dx, dz);
    const lay = (t, across, wide, long, kind, spin = 0) => decal(ax + (bx - ax) * t - dz * across, ROAD + random() * .004, az + (bz - az) * t + dx * across, yaw + spin, wide, long, kind);
    const roll = random();
    if (roll < .42) lay(random(), (random() - .5) * w * .5, .86, .86, 0, random() * 3);
    else if (roll < .66) lay(random(), (random() < .5 ? -1 : 1) * w * .24, 1.9 + random() * 1.2, 2.4 + random() * 2.6, 2);
    if (random() < .5) lay(random(), (random() < .5 ? -1 : 1) * w * .25, 1.5 + random(), 1.7 + random() * 1.4, 3, random() * 6);
    if (random() < .3) lay(random(), (random() < .5 ? -1 : 1) * (w / 2 - .42), 1.1, 1.1, 1, Math.PI / 2);
    if (random() < .4) lay(random(), (random() - .5) * w * .7, 3, 3, 6, random() * 6);
  }
  // 人行道：树下落叶，路灯和垃圾桶旁的污点与纸屑
  for (const { x, z } of plan.trees) for (let k = 0; k < 2; k++) if (random() < .8) decal(x + (random() - .5) * 2.6, WALK + random() * .004, z + (random() - .5) * 2.6, random() * 6, 1.8 + random(), 1.8 + random(), 4);
  for (const { x, z, yaw } of plan.lamps) {
    if (random() < .7) decal(x - Math.sin(yaw) * (1 + random() * 1.6), WALK + random() * .004, z - Math.cos(yaw) * (1 + random() * 1.6), random() * 6, 2.4, 2.4, 7);
    if (random() < .22) decal(x - Math.sin(yaw) * random(), WALK + .005, z - Math.cos(yaw) * random() + (random() - .5) * 2, random() * 6, 1.3, 1.3, 5);
  }
  return out;
}

/** 贴花材质：图集 4×4 格。平铺的受街灯和车灯照明并接收影子，竖贴的按街面反光照亮。 */
export function decalMaterial(map, uniforms) {
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, snowUniforms());
    shader.vertexShader = 'attribute vec4 aStreet; varying vec3 vDecalAt, vDecalN; varying float vPatch;\n' + shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = (vec2(mod(aStreet.x, 4.), 3. - floor(aStreet.x / 4.)) + uv) / 4.;')
      .replace('#include <begin_vertex>', 'vec3 transformed = aStreet.y > .5 ? position : vec3(position.x, 0., -position.y);')
      // 平铺的贴花把竖缩放用作进深
      .replace('#include <project_vertex>', `
        mat4 lay = instanceMatrix; if (aStreet.y < .5) lay[2] *= length(instanceMatrix[1].xyz);
        vec4 mvPosition = modelMatrix * lay * vec4(transformed, 1.);
        vPatch = aStreet.x == 2. ? 1. : 0.; vDecalAt = mvPosition.xyz; vDecalN = aStreet.y > .5 ? normalize(lay[2].xyz) : vec3(0., 1., 0.);
        mvPosition = viewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = 'varying vec3 vDecalAt, vDecalN; varying float vPatch;\n' + STREET_GLSL + BEAM_GLSL + snowGLSL + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float flatOn = step(.5, vDecalN.y);
      // 与路面一致：没有路灯的大路口留一点城市余光
      vec3 light = max(streetAt(vDecalAt.xz + vDecalN.xz * 1.6), vec3(.30, .23, .165) * flatOn) * mix(.6, .95 * (1. - .72 * floorShade(vDecalAt.xz)), flatOn) + vec3(.03, .027, .034);
      diffuseColor.a *= 1. - .62 * vPatch; // 沥青补丁只比路面略深
      diffuseColor.rgb *= light + beamAt(vDecalAt, vDecalN);
      // 人行道上的贴花被积雪盖住；路面不积雪，照常显示
      if (vDecalAt.y > .65) diffuseColor.a *= 1. - flatOn * min(1., uSnow * 1.3);`);
  };
  material.customProgramCacheKey = () => 'street-decal-4';
  return material;
}
