// 飞刀夜巷：霓虹十字街口。路网、路灯和灯牌位置与原场景一致，地面换成真实沥青、铺砖和积水反光。
import { createCarRows, createGlare, createLampPosts, createMood, createParts, bakeLights, NEON, PLAIN } from './kit.js';
import { createGround } from './ground.js';
import { rng } from '../../../render/textures.js';

const EDGE = 60.2, AXES = [-45, -15, 15, 45];
const LAYOUT = `void layout_(vec2 p, inout float walk, inout float kerb, inout vec4 paint, inout float wet) {
  vec2 q = abs(mod(p + 60., 30.) - 15.); float inside = step(max(abs(p.x), abs(p.y)), ${EDGE.toFixed(1)}), road = min(q.x, q.y);
  walk = step(3.6, road) + (1. - inside); walk = min(walk, 1.); kerb = step(3.6, road) * step(road, 3.85) * inside;
  vec2 along = vec2(p.y, p.x); float white = 0.;
  // 车道虚线、停止线和斑马线，路口中央留空
  for (int i = 0; i < 2; i++) {
    float across = i == 0 ? q.x : q.y, other = i == 0 ? q.y : q.x, run = i == 0 ? p.y : p.x, sideways = i == 0 ? p.x : p.y;
    if (across < 3.6) {
      white = max(white, line1(across, .06) * step(fract(run / 6.), .42) * step(6.4, other));
      white = max(white, step(abs(other - 4.9), .8) * step(.5, fract(sideways / .96)));
      white = max(white, line1(other - 6.3, .12) * .9);
    }
  }
  paint = vec4(.62, .62, .58, min(white, 1.) * (1. - walk));
  // 广场大块铺装的分缝和边线
  vec2 slab = abs(fract(p / 7.5) - .5) * 7.5; float seam = 1. - smoothstep(.03, .07, 3.75 - max(slab.x, slab.y)); if (walk > .5 && kerb < .5) paint = vec4(vec3(.05), seam * .8);
  vec2 cell = floor(p / 7.), hole = (fract(p / 7.) - .5 - (vec2(hash1(cell), hash1(cell + 3.)) - .5) * .5) * 7.; float lid = length(hole);
  if (hash1(cell + 7.) > .66 && walk < .5) paint = mix(paint, vec4(vec3(.06, .063, .068) * (1. + .8 * step(.5, fract(hole.x * 5.))), 1.), 1. - smoothstep(.42, .46, lid));
  wet = max(wet, smoothstep(.55, .72, cloud1(p * .11 + 2.)));
}`;

export function build({ textures, cars }) {
  const mood = createMood({ haze: '#17182a', near: 60, far: 170, bounce: '#7f7a92', pave: .5 }), random = rng(2681), parts = createParts(), posts = [], lights = [], glare = [];
  const lamp = (x, z, yaw = Math.PI) => { posts.push([x, z, yaw]); const cx = x + Math.cos(yaw) * 1.5, cz = z - Math.sin(yaw) * 1.5; lights.push([cx, cz, 6, '#ffbc80', 1.5]); glare.push([cx, 6, cz, 1.7, '#ffc58a', .6]); };
  for (const x of AXES) for (const z of AXES) { lamp(x + 5, z - 5); lamp(x - 5, z + 5, 0); }
  lamp(-11, -8); lamp(12, 7);
  // 灯牌：立柱加双面灯箱
  const sign = (x, z, tint, yaw = 0) => {
    parts.add(PLAIN, x, 1.1, z, .16, 2.2, .16, { tint: '#3c4148' }); parts.add(PLAIN, x, 2.55, z, .34, 1.1, 2.9, { tint: '#24272c', yaw });
    parts.add(NEON, x, 2.55, z, .40, .74, 2.5, { tint, yaw }); lights.push([x, z, 2.6, tint, 2.6, 2.2]); glare.push([x, 2.6, z, 3.6, tint, .3]);
  };
  for (const side of [-1, 1]) for (let z = -20; z <= 4; z += 12) sign(side * (8 + Math.abs(z % 5)), z, side < 0 ? '#23d9ec' : '#ff3f92');
  for (const x of AXES) for (const z of AXES) if (Math.abs(x) + Math.abs(z) > 40) sign(x + (x > 0 ? -6 : 6), z + 9, random() < .5 ? '#2bd8f0' : random() < .5 ? '#ff4a8e' : '#ffb04a');
  // 场地外围的楼。镜头从南侧俯视，南面压低
  for (let side = 0; side < 4; side++) for (let i = 0; i < 11; i++) {
    const along = -66 + i * 13.2, out = 74 + random() * 3, yaw = side * Math.PI / 2, x = along * Math.cos(yaw) + out * Math.sin(yaw), z = out * Math.cos(yaw) - along * Math.sin(yaw), low = side === 0;
    parts.tower(x, z, 11.6, low ? 6 + random() * 3 : 16 + random() * 26, 14, random, { yaw: side * Math.PI / 2 });
    const fx = along * Math.cos(yaw) + 65.6 * Math.sin(yaw), fz = 65.6 * Math.cos(yaw) - along * Math.sin(yaw), tint = ['#ffbf86', '#ffbf86', '#49dcff', '#ff5b93'][Math.floor(random() * 4)];
    lights.push([fx, fz, 4, tint, 1.7, 2]);
  }
  const free = bakeLights(mood, lights, [-80, -80, 160, 160], 512), list = [], models = ['sedan', 'hatch', 'suv', 'van'];
  for (let side = 0; side < 4; side++) for (let a = -56; a <= 56; a += 6 + random() * 6) {
    const yaw = side * Math.PI / 2; list.push([models[Math.floor(random() * 4)], a * Math.cos(yaw) + 62.6 * Math.sin(yaw), 62.6 * Math.cos(yaw) - a * Math.sin(yaw), yaw + Math.PI / 2, Math.floor(random() * 7)]);
  }
  const rows = createCarRows(mood, cars, list), street = createGround(mood, textures, LAYOUT, { width: 190, depth: 190, y: -.03 });
  return {
    mood, free, haze: '#17182a', sky: '#0b0c16',
    objects: [street, parts.build(mood), createLampPosts(mood, posts, { high: 6, arm: 1.5 }), createGlare(mood, glare), ...rows.meshes],
    update({ time = 0, ice = false }) { mood.uTime.value = time; mood.uSnow.value = ice ? .16 : 0; },
  };
}
