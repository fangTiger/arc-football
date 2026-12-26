import * as THREE from 'three';
import { batch, instance, surface } from '../market-scene.js';

const coats = ['#637e89', '#b77c57', '#5f7866', '#8a626f', '#524b58', '#c2a88c', '#46486a', '#82938d'];
const skins = ['#bd8b70', '#d4a58a', '#865e4d', '#ebbd9c', '#a7785d'];
const hair = ['#302328', '#3e302e', '#231e25', '#624636', '#4e3a37'];

export const rows = 14;
export const tread = 1.56;
export const rise = .31;
export const firstRow = -5.8;
const columns = 20;

export function addAudience(scene, cube) {
  const total = rows * columns;
  const iron = batch(scene, cube, surface('#28232b'), total * 3);
  const backs = batch(scene, cube, surface('#552838'), total);
  const pads = batch(scene, cube, surface('#943e53'), total * 2);
  const rounded = new THREE.SphereGeometry(.5, 8, 5);
  const soft = surface('#ffffff');
  const limbs = batch(scene, cube, soft, total * 11);
  const bodies = batch(scene, rounded, soft, total);
  const headMaterial = surface('#ffffff');
  const time = { value: 0 };
  // 发型与脸共用同一座位相位，小幅转头时头发不会与脸分离。
  headMaterial.onBeforeCompile = shader => {
    shader.uniforms.audienceTime = time;
    shader.vertexShader = 'uniform float audienceTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 seat = vec2(round(instanceMatrix[3].x), round((instanceMatrix[3].z - (${firstRow})) / ${tread}));
      float phase = dot(seat, vec2(4.71, 1.23));
      float wave = (sin(audienceTime * (1.12 + .23 * cos(phase)) + phase) - sin(phase));
      transformed.x += .15 * wave;
      transformed.y += .05 * wave;
    `);
  };
  const heads = batch(scene, rounded, headMaterial, 2 * total);
  const tubs = batch(scene, new THREE.CylinderGeometry(.44, .33, 1, 8), soft, Math.ceil(total / 5));
  const actors = [];
  // 写实层据此换成真人，接管后隐去方块身体
  const host = new THREE.Group();
  Object.assign(host.userData, { people: [], bodies: [bodies, heads, limbs] });
  scene.add(host);

  // 椅背在观众后方，座垫顶面与臀部共用高度。脚落在同一级台阶上。
  function pose(person, stand = 0, pass = 0) {
    const { x, y, z, i, p, size, top, skin, cap, tub } = person;
    const seat = y + .54;
    const hip = seat + stand;
    const torso = hip + .32 * size;
    const shoulders = hip + .50 * size;
    const neck = hip + .56 * size;
    const head = hip + .72 * size;
    const front = z - .25 * stand;
    instance(bodies, i, x, torso, front, .58 * size, .65 * size, .38, top);
    instance(heads, i * 2, x + pass * .03, head, front - .022, .31 * size, .37 * size, .30, skin);
    instance(heads, i * 2 + 1, x + pass * .03, head + .051, front + .044, .33 * size, .32 * size, .30, cap);
    instance(limbs, p, x, neck, front, .15, .20, .14, skin);
    for (const side of [-1, 1]) {
      const index = p + (side < 0 ? 1 : 6);
      const leg = x + side * .133;
      const reach = side === 1 ? pass : 0;
      instance(limbs, index, leg, hip + .074, front - .19, .238, .155, .55, '#393542');
      instance(limbs, index + 1, leg, (hip + .12) / 2 + y / 2, front - .44, .163, hip - y + .12, .17, '#393542');
      instance(limbs, index + 2, x + side * (.24 + reach * .39), shoulders - .17, front - .095 - reach * .13,
        .135 + reach * .29, .28 - reach * .13, .225, top, 0, reach * .15);
      instance(limbs, index + 3, leg, y + .059, front - .52, .19, .115, .32, '#25222b');
      instance(limbs, index + 4, x + side * (.255 + reach * .63), hip + .27 + reach * .10, front - .231 - reach * .05,
        .12, .114, .16, skin);
    }
    if (tub >= 0) instance(tubs, tub, x + .25 + pass * .61, hip + .25 + pass * .10, front - .28, .19, .20, .19, '#e2ba8a');
  }

  for (let row = 0; row < rows; row++) {
    const y = (row + 1) * rise;
    const z = firstRow + row * tread;
    for (let col = 0; col < columns; col++) {
      const side = col < columns / 2 ? -1 : 1;
      const x = side * (1.95 + col % 10 * 1.41);
      const n = row * columns + col;
      instance(iron, n * 3, x, y + .23, z + .06, .61, .46, .57);
      for (let arm = 0; arm < 2; arm++) {
        instance(iron, n * 3 + 1 + arm, x + (arm ? .46 : -.46), y + .64, z, .128, .18, .78);
      }
      instance(backs, n, x, y + .72, z + .35, .94, .84, .20);
      instance(pads, n * 2, x, y + .46, z - .08, .79, .16, .72);
      instance(pads, n * 2 + 1, x, y + 1.10, z + .34, .90, .13, .23);
      const variation = (n * 29 + row * 13 + col * col) % 97;
      if (variation < 15) continue;
      const i = bodies.count;
      const person = { x, y, z, i, p: i * 11, size: .87 + (variation % 9) * .031,
        top: coats[variation % coats.length], skin: skins[variation % skins.length],
        cap: hair[(variation + row) % hair.length], tub: n % 5 === 0 ? tubs.count : -1 };
      pose(person);
      const root = new THREE.Object3D();
      root.position.set(x, y, z);
      root.rotation.y = Math.PI / 2;
      root.scale.setScalar(person.size);
      host.userData.people.push({ root, worker: true, actor: {}, slots: [], props: [], held: [], shown: 'sit', visible: true });
      if (row % 3 === 1 && (col === 5 || col === 15) && person.tub >= 0) actors.push({ ...person, passing: true });
      else if (col === 0 && row % 4 === 1) actors.push(person);
    }
  }
  return clock => {
    time.value = clock;
    actors.forEach((actor, i) => {
      const phase = (clock + i * 7.1) % 31;
      const motion = phase < 3.8 ? Math.sin(Math.PI * phase / 3.8) ** 2 : 0;
      if (motion || actor.motion) pose(actor, actor.passing ? 0 : motion * .32, actor.passing ? motion : 0);
      actor.motion = motion;
    });
  };
}
