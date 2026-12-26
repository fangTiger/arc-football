// 链上节拍：雨后的城市大道。音轨悬在路面上方，两侧是真实比例的高楼、店铺、路灯和车流，路面映出全部灯光。
import { createCarRows, createGlare, createLampPosts, createParts, createSky, bakeLights, createMood, HOME, NEON, OFFICE } from './kit.js';
import { createMirror, groundMaterial } from './ground.js';
import { rng } from '../../../render/textures.js';

const ROAD = 15.5, FRONT = 21, LENGTH = 250, HAZE = '#30283f';
const LAYOUT = `void layout_(vec2 p, inout float walk, inout float kerb, inout vec4 paint, inout float wet) {
  float x = abs(p.x); walk = step(${ROAD.toFixed(1)}, x); kerb = step(${ROAD.toFixed(1)}, x) * step(x, ${(ROAD + .3).toFixed(1)});
  float dash = step(fract(p.y / 9.), .42);
  paint = vec4(.62, .62, .58, max(line1(x - 9.3, .07) * dash, line1(x - 12.7, .07) * .8) * (1. - walk));
  paint = mix(paint, vec4(.66, .46, .10, 1.), line1(x - 5.9, .07));
  float cross_ = mod(p.y + 20., 62.); paint = mix(paint, vec4(.62, .62, .58, 1.), step(cross_, 4.) * step(.5, fract(p.x / 1.1)) * (1. - walk) * .9);
}`;
const MODELS = ['sedan', 'hatch', 'suv', 'sedan'];

export function build({ textures, cars }) {
  const mood = createMood({ haze: HAZE, near: 60, far: 236, bounce: '#a67a5c' }), random = rng(271), parts = createParts(), lights = [], glare = [], posts = [];
  for (const side of [-1, 1]) {
    for (let z = 14, i = 0; z > -LENGTH + 14; i++) {
      const w = 13 + random() * 12, d = 15 + random() * 8, far = Math.max(0, -z) / LENGTH, h = 17 + random() * 26 + far * 26;
      parts.tower(side * (FRONT + d / 2), z - w / 2, d, h, w - .8, random);
      // 竖向灯箱挑出墙面，最近的一段留空，免得压住章节文字
      if (z < -38 && random() < .7) {
        const tint = ['#ff5a7c', '#48d8ff', '#ffb04a', '#8f7bff', '#53f0b4'][Math.floor(random() * 5)], y = 8 + random() * 5, tall = 4 + random() * 6, at = z - 1.5 - random() * 3;
        parts.add(NEON, side * (FRONT - .8), y + tall / 2, at, 1.3, tall, .24, { tint });
        lights.push([side * (FRONT - 1.4), at, 7, tint, .7, 1.2]); glare.push([side * (FRONT - .9), y + tall / 2, at + .3, 5, tint, .32]);
      }
      z -= w;
    }
    for (let i = 0; i < 13; i++) parts.tower(side * (52 + random() * 34), 4 - i * 19 - random() * 6, 18 + random() * 9, 44 + random() * 46, 17, random, { shops: false, kind: random() < .6 ? OFFICE : HOME });
    for (let z = 6, i = 0; z > -LENGTH + 20; z -= 22, i++) {
      const at = z - (side > 0 ? 11 : 0);
      posts.push([side * (ROAD + .9), at, side > 0 ? Math.PI : 0]);
      lights.push([side * (ROAD - 1.4), at, 8.2, '#ffbe82', 1.25]); glare.push([side * (ROAD - .9), 8.1, at, 2.5, '#ffc387', .9]);
    }
  }
  // 大道尽头的楼群，中间留出一条天光。相机只看到 260 米，再远楼脚会被裁掉
  for (let i = 0; i < 16; i++) parts.tower((i - 7.5) * 15 + random() * 5, -LENGTH + 30 - random() * 12, 13, 34 + random() * 44 - (Math.abs(i - 7.5) < 1 ? 16 : 0), 14, random, { shops: false });
  for (let z = 8; z > -LENGTH + 10; z -= 7) for (const side of [-1, 1]) lights.push([side * (FRONT - 1.6), z - random() * 3, 3.4, random() < .7 ? '#ffc58a' : '#a9d4ff', .34]);
  const free = bakeLights(mood, lights, [-46, -LENGTH, 92, LENGTH + 24], 384);

  const parked = [], moving = [];
  for (const side of [-1, 1]) for (let z = 0; z > -190; z -= 6.4 + random() * 7) parked.push([MODELS[Math.floor(random() * 4)], side * 14.1, z, side > 0 ? Math.PI : 0, Math.floor(random() * 7)]);
  for (const side of [-1, 1]) for (const lane of [7.6, 11]) for (let k = 0; k < 5; k++) moving.push({ side, lane, start: k * 47 + random() * 24 + lane * 3, speed: side > 0 ? 13 + lane * .4 : 15 - lane * .3 });
  const rows = createCarRows(mood, cars, [...parked, ...moving.map(({ side, lane }, i) => [MODELS[i % 4], side * lane, 0, side > 0 ? Math.PI : 0, i])]);
  const trail = createGlare(mood, moving.flatMap(({ side }) => side > 0 ? [[0, 0, 0, 1.1, '#ff2a1c', .55]] : [[0, 0, 0, 2.6, '#fff0d8', 1.1]])), spots = trail.geometry.attributes.aSpot;
  const street = createMirror(groundMaterial(mood, textures, LAYOUT, { mirror: true }), { width: 96, depth: LENGTH + 30, y: -.07, z: 15 - (LENGTH + 30) / 2 });
  const sky = createSky(mood, { moon: [.26, .30, -1] }), city = parts.build(mood), lamps = createLampPosts(mood, posts, { high: 8.2, arm: 1.9 }), halo = createGlare(mood, glare);
  const back = [sky, city, lamps, halo, trail, ...rows.meshes];
  for (const mesh of back) mesh.layers.enable(1);
  return {
    mood, objects: [...back, street], free, haze: HAZE,
    update({ time = 0, pulse = 0, reduced = false, whale = false }) {
      mood.uTime.value = time; mood.uPulse.value = reduced ? pulse * .25 : pulse * .8 + (whale ? .4 : 0);
      moving.forEach(({ side, lane, start, speed }, i) => {
        const run = ((start + time * speed) % 236 + 236) % 236, z = side > 0 ? 12 - run : run - 224;
        rows.put(parked.length + i, side * lane, z, side > 0 ? Math.PI : 0);
        spots.setXYZ(i, side * lane, .75, z + 2.3);
      });
      spots.needsUpdate = true;
    },
  };
}
