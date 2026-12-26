// 守桥人：夜色里的跨江大桥。桥面随跑动后退，江面映出对岸的整片楼群。
import { Group, InstancedMesh, Matrix4, CylinderGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { createGlare, createLampPosts, createMood, createParts, createSky, bakeLights, COMMON, HOME, OFFICE, PLAIN } from './kit.js';
import { createGround, createMirror, waterMaterial } from './ground.js';
import { rng } from '../../../render/textures.js';

const HAZE = '#231d30', WIDE = 7.8, PERIOD = 16, WATER = -9;
const LAYOUT = `void layout_(vec2 p, inout float walk, inout float kerb, inout vec4 paint, inout float wet) {
  float x = abs(p.x); kerb = step(7.1, x); wet *= .9;
  float dash = step(fract(p.y / 8.), .44);
  paint = vec4(.62, .62, .58, max(line1(x - 2.35, .06) * dash, line1(x - 6.7, .07)));
  // 桥面伸缩缝
  float joint = abs(mod(p.y, 16.) - 8.); paint = mix(paint, vec4(.012, .013, .016, 1.), 1. - smoothstep(.07, .10, joint)); kerb *= smoothstep(.07, .1, joint);
}`;

function cableMesh(mood, list) {
  const material = new ShaderMaterial({ uniforms: mood,
    vertexShader: 'varying vec3 vAt, vN; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vAt = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${COMMON} varying vec3 vAt, vN; void main() { vec3 c = vec3(.34, .32, .31) * (.16 + .5 * max(vN.z, 0.) + .3 * max(-vN.y, 0.)) * (1.1 * exp(-max(vAt.y, 0.) * .07) + .25) * vec3(1., .82, .62); gl_FragColor = vec4(film(hazed(c, distance(cameraPosition, vAt))), 1.);
      #include <colorspace_fragment>
    }` });
  const mesh = new InstancedMesh(new CylinderGeometry(.055, .055, 1, 5), material, list.length), place = new Matrix4(), turn = new Quaternion(), up = new Vector3(0, 1, 0);
  list.forEach(([from, to], i) => { const along = to.clone().sub(from), length = along.length(); mesh.setMatrixAt(i, place.compose(from.clone().add(to).multiplyScalar(.5), turn.setFromUnitVectors(up, along.normalize()), new Vector3(1, length, 1))); });
  mesh.name = 'night-cables'; mesh.frustumCulled = false;
  return mesh;
}

export function build({ textures }) {
  const mood = createMood({ haze: HAZE, near: 55, far: 250, bounce: '#a87c5c' }), random = rng(577), city = createParts(), tower = createParts(), rail = createParts(), cables = [], glare = [], beacons = [];
  // 正前方与两岸的楼群
  for (let row = 0; row < 3; row++) for (let i = 0; i < 25; i++) city.tower((i - 12) * 15 + random() * 6 + row * 5, -178 - row * 20, 11 + random() * 5, 15 + random() * 26 + row * 14, 13, random, { shops: row === 0, base: -7, kind: random() < .5 ? OFFICE : HOME });
  for (const side of [-1, 1]) for (let row = 0; row < 2; row++) for (let i = 0; i < 10; i++) city.tower(side * (66 + row * 24 + i * 2.5 + random() * 6), -36 - i * 15, 13, 13 + random() * 20 + row * 16, 12 + random() * 3, random, { shops: row === 0, base: -7 });
  city.add(PLAIN, 0, -8, -172, 420, 2.6, 6, { tint: '#6b665f' });
  for (const side of [-1, 1]) city.add(PLAIN, side * 58, -8, -96, 6, 2.6, 160, { tint: '#6b665f' });
  // 斜拉桥塔与拉索
  for (const z of [-30, -84]) {
    for (const side of [-1, 1]) {
      tower.add(PLAIN, side * 9.1, 9, z, 1.5, 38, 2.2, { tint: '#b9b2a6', wide: true });
      tower.add(PLAIN, side * 9.1, 28.4, z, 1.8, .7, 2.6, { tint: '#d8d0c0', wide: true });
      beacons.push([side * 9.1, 29.6, z]);
      for (let k = 1; k <= 9; k++) for (const way of [-1, 1]) cables.push([new Vector3(side * 8.7, 27 - k * 1.25, z + way * .8), new Vector3(side * 7.9, .5, z + way * (3 + k * 2.75))]);
    }
    tower.add(PLAIN, 0, 11.6, z, 17, 1.5, 1.7, { tint: '#b9b2a6', wide: true });
    tower.add(PLAIN, 0, 25.4, z, 17, 1.1, 1.5, { tint: '#b9b2a6', wide: true });
  }
  // 护栏、栏杆和路灯每 16 米重复一组，整组随跑动平移
  const posts = [], lights = [], moving = new Group();
  for (const side of [-1, 1]) {
    rail.add(PLAIN, side * 7.55, .30, -78, .42, .78, 224, { tint: '#8f8a82', wide: false });
    rail.add(PLAIN, side * 7.55, 1.16, -78, .09, .09, 224, { tint: '#c8c4ba', wide: true });
    rail.add(PLAIN, side * 7.55, .92, -78, .06, .06, 224, { tint: '#c8c4ba', wide: true });
    rail.add(PLAIN, side * 7.9, -.75, -78, .3, 1.3, 224, { tint: '#77736c' });
    for (let z = 32; z > -190; z -= 2) rail.add(PLAIN, side * 7.55, .92, z, .08, .56, .1, { tint: '#a9a59b' });
    for (let z = 32, i = 0; z > -190; z -= PERIOD, i++) { const at = z - (side > 0 ? PERIOD / 2 : 0); posts.push([side * 7.75, at, side > 0 ? Math.PI : 0]); lights.push([side * 6.1, at, 6.2, '#ffbd80', 1.8]); glare.push([side * 6.15, 6.1, at, 2.1, '#ffc68c', .85]); }
  }
  const area = [-26, -200, 52, 256], free = bakeLights(mood, lights, area, 320);
  const sky = createSky(mood, { moon: [-.34, .20, -1] }), blocks = city.build(mood), pylons = tower.build(mood), rails = rail.build(mood), wires = cableMesh(mood, cables), lamps = createLampPosts(mood, posts, { high: 6.2, arm: 1.5 }), halo = createGlare(mood, glare);
  const red = createGlare(mood, beacons.map(([x, y, z]) => [x, y, z, 2.2, '#ff3b30', 1])), blink = red.geometry.attributes.aTint;
  const road = createGround(mood, textures, LAYOUT, { width: WIDE * 2, depth: 224, y: -.055, z: -78 });
  const water = createMirror(waterMaterial(mood), { width: 460, depth: 300, y: WATER, z: -110, size: [800, 450] });
  moving.add(rails, lamps, halo);
  const back = [sky, blocks, pylons, wires, red];
  for (const mesh of back) mesh.layers.enable(1);
  return {
    mood, objects: [...back, moving, road, water], free, haze: HAZE,
    update({ time = 0, distance = 0, ice = false, reduced = false }) {
      const run = distance % PERIOD;
      mood.uTime.value = time; mood.uSnow.value = ice ? .55 : 0;
      moving.position.z = run; road.material.uniforms.uShift.value.set(0, -(distance % 4096)); mood.uArea.value.y = area[1] + run;
      for (let i = 0; i < beacons.length; i++) { const on = reduced || (time + i * .15) % 2.4 < .9 ? 1 : .12; blink.setXYZ(i, on, on * .05, on * .035); }
      blink.needsUpdate = true;
    },
  };
}
