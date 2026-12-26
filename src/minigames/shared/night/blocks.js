// 极速邮差：俯视的老城街区。街区轮廓和可行驶范围与原场景一致，换上真实楼体、屋顶、铺砖和沥青。
import { createCarRows, createGlare, createLampPosts, createMood, createParts, bakeLights, HOME, NEON } from './kit.js';
import { createGround } from './ground.js';
import { rng } from '../../../render/textures.js';
import { BLOCKS, STREET_AXES, WORLD } from '../../sorter/world.js';

const METRE = 2.1, HX = WORLD.width / 2, HZ = WORLD.depth / 2, float = value => value.toFixed(3);
const LAYOUT = `void layout_(vec2 p, inout float walk, inout float kerb, inout vec4 paint, inout float wet) {
  float inside = 1e3;
  ${BLOCKS.map(b => `inside = min(inside, box1(p - vec2(${float((b.minX + b.maxX) / 2)}, ${float((b.minZ + b.maxZ) / 2)}), vec2(${float((b.maxX - b.minX) / 2)}, ${float((b.maxZ - b.minZ) / 2)})));`).join('\n  ')}
  float edge = -box1(p, vec2(${float(HX)}, ${float(HZ)})), solid = min(inside, edge);
  walk = step(solid, 0.); kerb = step(abs(solid + .09), .09);
  // 路边黄线、车道虚线和人行横道
  float yellow = line1(solid - .22, .035); paint = vec4(.62, .43, .09, yellow);
  float white = 0.;
  ${STREET_AXES.x.map(x => `white = max(white, line1(p.x - ${float(x)}, .045) * step(fract(p.y / 3.), .43));`).join(' ')}
  ${STREET_AXES.z.map(z => `white = max(white, line1(p.y - ${float(z)}, .045) * step(fract(p.x / 3.), .43));`).join(' ')}
  ${STREET_AXES.x.flatMap(x => STREET_AXES.z.map(z => `{ vec2 q = p - vec2(${float(x)}, ${float(z)}), a = abs(q); float hub = step(a.x, 3.0) * step(a.y, 3.0); white *= 1. - hub;
    white = max(white, step(abs(a.y - 3.3), .52) * step(a.x, 2.1) * step(.5, fract(q.x / .62)) + step(abs(a.x - 3.7), .52) * step(a.y, 2.1) * step(.5, fract(q.y / .62))); }`)).join('\n  ')}
  paint = mix(paint, vec4(.60, .60, .56, 1.), min(white, 1.) * (1. - walk));
  // 井盖
  vec2 cell = floor(p / 6.3), hole = fract(p / 6.3) - .5 - (vec2(hash1(cell), hash1(cell + 3.)) - .5) * .6; float lid = length(hole) * 6.3;
  if (hash1(cell + 7.) > .62 && walk < .5) paint = mix(paint, vec4(vec3(.055, .058, .062) * (1. + .7 * step(.5, fract(hole.x * 40.))), 1.), 1. - smoothstep(.26, .29, lid));
}`;

export function build({ textures, cars }) {
  const mood = createMood({ metre: METRE, haze: '#1c1b2a', near: 60, far: 170, bounce: '#b58f70' }), random = rng(1909), lights = [], glare = [], posts = [], solid = [];
  const shop = (parts, x, z, w, d, h, kind) => {
    parts.tower(x, z, w, h, d, random, { metre: METRE, kind });
    lights.push([x, z + d / 2 + .5, 1.7, random() < .7 ? '#ffc182' : '#9fd2ff', 1.0], [x + w / 2 + .5, z, 1.7, '#ffbd80', .7]);
    if (random() < .55) { const tint = ['#ff5f7d', '#46d7ff', '#ffb252', '#56efb6'][Math.floor(random() * 4)]; parts.add(NEON, x - w * .3, h * .62, z + d / 2 + .10, .34, h * .42, .1, { tint }); lights.push([x - w * .3, z + d / 2 + .8, 2, tint, .8]); }
  };
  // 场内街区：每块单独成形，挡住玩家时可以淡出
  const inner = BLOCKS.map((b, i) => {
    const parts = createParts(), w = b.maxX - b.minX, d = b.maxZ - b.minZ, nx = i ? 1 : 2, nz = i ? 1 : 3, sw = (w - .85) / nx, sd = (d - .85) / nz;
    for (let j = 0; j < nx; j++) for (let k = 0; k < nz; k++) shop(parts, b.minX + w / 2 + (j + .5 - nx / 2) * sw, b.minZ + d / 2 + (k + .5 - nz / 2) * sd, sw - .3, sd - .3, 2.3 + random() * (i ? 1 : 1.5), i % 2 ? HOME : undefined);
    for (const side of [-1, 1]) { const x = b.minX + w / 2 + side * (w / 2 - .22), z = b.maxZ - .25; posts.push([x, z, side > 0 ? 0 : Math.PI]); lights.push([x + side * .8, z, 3, '#ffbc7c', 2.9]); glare.push([x + side * .82, 3, z, 1.15, '#ffc78d', .7]); }
    const mesh = parts.build(mood, { fade: true });
    solid.push({ mesh, minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, top: 4 });
    return mesh;
  });
  // 场外：北侧和两侧较高，南侧压低以免挡住街面
  const outer = createParts(), south = createParts();
  for (let x = -48; x <= 48; x += 6.6) {
    shop(outer, x, -32.4, 6.2, 7, 6 + random() * 9);
    shop(south, x, 32.2, 6.2, 6.6, 2.4 + random() * 1.2, HOME);
  }
  for (const side of [-1, 1]) for (let z = -24; z <= 27; z += 6.8) shop(outer, side * 45, z, 7, 6.4, 4.5 + random() * 5);
  for (let x = -33; x <= 33; x += 11) for (const side of [-1, 1]) { posts.push([x, side * (HZ + .5), side > 0 ? Math.PI / 2 : -Math.PI / 2]); lights.push([x, side * (HZ - .3), 3, '#ffbc7c', 2.7]); glare.push([x, 3, side * (HZ - .3), 1.15, '#ffc78d', .7]); }
  for (const x of STREET_AXES.x) for (const z of STREET_AXES.z) lights.push([x + 3.3, z - 3.3, 3.4, '#ffc48c', 2.2]);
  const free = bakeLights(mood, lights, [-52, -40, 104, 80], 512), list = [], models = ['sedan', 'hatch', 'suv', 'van'];
  for (const side of [-1, 1]) {
    for (let x = -34; x <= 34; x += 3.3 + random() * 3) list.push([models[Math.floor(random() * 4)], x, side * (HZ + 2), Math.PI / 2 * (random() < .5 ? 1 : -1), Math.floor(random() * 7)]);
    for (let z = -20; z <= 20; z += 3.5 + random() * 3) list.push([models[Math.floor(random() * 4)], side * (HX + 2.4), z, random() < .5 ? 0 : Math.PI, Math.floor(random() * 7)]);
  }
  const rows = createCarRows(mood, cars, list), front = south.build(mood, { fade: true });
  solid.push({ mesh: front, minX: -52, maxX: 52, minZ: 28.9, maxZ: 35.5, top: 4 });
  const street = createGround(mood, textures, LAYOUT, { width: 150, depth: 120, y: -.02 });
  return {
    mood, free, solid, haze: '#1c1b2a', sky: '#11111c',
    objects: [street, ...inner, outer.build(mood), front, createLampPosts(mood, posts, { high: 6.3, arm: 1.5 }), createGlare(mood, glare), ...rows.meshes],
    update({ time = 0, ice = false }) { mood.uTime.value = time; mood.uSnow.value = ice ? .42 : 0; },
  };
}
