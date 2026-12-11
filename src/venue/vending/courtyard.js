import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { batch, cube, instance, lit, sign, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';
import { t } from '../../world/i18n-city.js';

export const ALLEY_WIDTH = 16.6;
export const STAIR = { x: -6.06, start: .2, end: -8.6, height: 3.38 };

export const cabinets = [
  { x: 3.55, y: 0, z: 4.8, yaw: -.59 },
  { x: -4.35, y: 0, z: 3.8, yaw: .56 },
  { x: 4.7, y: 0, z: -8.2, yaw: -.58 },
  { x: -4.95, y: STAIR.height, z: -10.65, yaw: .65 },
];

export function buildCourtyard(scene, asphalt, masonry) {
  const room = new THREE.Group();
  room.name = 'vending-courtyard';
  scene.add(room);
  const structure = batch(room, cube.clone(), surface('#fff', { roughness: .82, metalness: .2 }), 1200);
  const windows = batch(room, cube.clone(), lit(new THREE.Color().setScalar(1.45)), 140);
  const lights = batch(room, cube.clone(), lit(new THREE.Color().setScalar(1.9)), 80);
  const bulb = batch(room, new THREE.SphereGeometry(1, 10, 6), lit(new THREE.Color().setScalar(1.03)), 42);
  const rods = batch(room, new THREE.CylinderGeometry(1, 1, 1, 6), surface('#7b7067'), 230);
  const paint = (x, y, z, w, h, d, tint, yaw, tilt) =>
    instance(structure, structure.count, x, y, z, w, h, d, tint, yaw, tilt);
  const glazed = (x, y, z, w, h, d, tint) => instance(windows, windows.count, x, y, z, w, h, d, tint);
  const warm = (x, y, z, w, h, d, tint = '#ffcf8c') => instance(lights, lights.count, x, y, z, w, h, d, tint);
  const random = rng(8881);
  const beam = new THREE.Object3D(), tail = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function bar(a, b, width) {
    const [x, y, z] = a, [xx, yy, zz] = b;
    tail.set(xx - x, yy - y, zz - z);
    beam.position.set((x + xx) / 2, (y + yy) / 2, (z + zz) / 2);
    beam.scale.set(width, tail.length(), width);
    beam.quaternion.setFromUnitVectors(up, tail.normalize());
    beam.updateMatrix();
    rods.setMatrixAt(rods.count++, beam.matrix);
  }
  const iron = '#514943', edge = '#88736a', stone = '#686367', black = '#211e25';
  const trim = '#a47a52';
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(26, 24), asphalt);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -.001, -29.5);
  room.add(ground);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 9.7), masonry);
  wall.position.set(-7.45, 4.85, -34.3);
  const rightWall = wall.clone();
  rightWall.position.x = 7.45;
  room.add(wall, rightWall);

  // 雨水引到场坪中间的细排水沟，铜框和石材拼花引向下一条街。
  for (const side of [-1, 1]) {
    paint(side * 2.91, .019, -7.4, .046, .029, 35.4, '#a68454');
    paint(side * 3.02, .018, -7.4, .037, .025, 35.4, '#35353b');
    paint(side * 6.92, .054, -14.7, .68, .11, 17.75, '#494046');
    for (let i = 0; i < 16; i++) {
      paint(side * 1.53, .023, 7.45 - 1.84 * i, .95, .014, .96, i % 2 ? '#494048' : '#4c4950', Math.PI / 4);
      paint(side * 2.12, .031, 7.45 - 1.84 * i, .102, .016, .102, '#b28e5c', Math.PI / 4);
    }
  }
  for (let i = 0; i < 76; i++) paint(0, .012, 8.2 - i * .49, .21, .025, .082, '#2d3036');
  paint(0, .015, -10.15, .075, .016, 36.9, '#29272c');

  // 二层步道与侧楼梯围合天井，栏杆上层留取售货机的操作空间。
  paint(-6.45, STAIR.height - .14, -16.55, 4, .28, 15.9, iron);
  paint(-4.44, STAIR.height - .08, -16.55, .09, .15, 16, trim);
  paint(-.28, 3.24, -23.1, 14.3, .27, 2.15, iron);
  paint(4.9, 3.22, -23.1, 4.6, .34, 2.38, stone);
  paint(6.9, 1.41, -22.78, .28, 2.82, .31, iron);
  paint(-7.8, 1.48, -22.78, .26, 2.96, .28, iron);
  paint(-7.8, 1.48, -9.45, .26, 2.96, .28, iron);
  for (let i = 0; i < 24; i++) {
    const ratio = (i + 1) / 24, z = THREE.MathUtils.lerp(STAIR.start, STAIR.end, ratio), y = ratio * STAIR.height;
    paint(STAIR.x, y - .07, z, 2.4, .14, .405, i % 2 ? edge : iron);
    paint(STAIR.x, y + .005, z + .16, 2.41, .026, .039, trim);
    if (i % 3 === 0) for (const offset of [-1.14, 1.14]) {
      paint(STAIR.x + offset, y + .48, z, .046, .96, .045, iron);
    }
  }
  for (const offset of [-1.14, 1.14]) bar(
    [STAIR.x + offset, .96, STAIR.start], [STAIR.x + offset, STAIR.height + .96, STAIR.end], .037);
  for (const z of [-9, -14.12, -22.05]) paint(-4.45, 3.91, z, .072, 1.06, .08, iron);
  for (const [start, end] of [[-8.65, -9.32], [-12.55, -22.05]]) {
    for (const y of [3.78, 4.29]) bar([-4.45, y, start], [-4.45, y, end], .036);
    for (let z = start; z > end; z -= .43) paint(-4.45, 3.86, z, .038, .90, .037, iron);
  }
  for (const z of [-22.03, -24.15]) {
    for (const y of [3.81, 4.32]) bar([-8.10, y, z], [6.82, y, z], .042);
    for (let x = -8.1; x <= 6.84; x += .47) paint(x, 3.86, z, .054, 1.02, .05, iron);
  }
  for (const x of [-6.5, -4.5, -2.5, -.5, 1.5, 3.5, 5.5]) warm(x, 3.075, -22.05, .68, .045, .065);

  // 低处是收摊的店面，高处的窗子朝天井亮着。
  for (const [side, x, z] of [[-1, -7.38, -14.15], [1, 6.72, -13.15], [1, 5.3, -32.8], [-1, -6.06, -32.8]]) {
    paint(x, 1.59, z, 4.3, 3.15, .44, stone);
    paint(x, 1.52, z + .26, 3.78, 2.81, .10, black);
    for (let row = 0; row < 18; row++) paint(x, .19 + row * .144, z + .36, 3.53, .074, .075,
      row % 2 ? '#59505a' : '#635968');
    paint(x, 2.88, z + .38, 4.52, .20, .66, iron);
    paint(x, 2.95, z + .68, 4.55, .16, .82, side < 0 ? '#704842' : '#63504d', 0, -.025);
    warm(x, 2.79, z + .84, 3.1, .08, .07);
    for (const offset of [-1.9, 1.90]) paint(x + offset, 1.47, z + .41, .16, 2.82, .16, trim);
  }
  for (const [x, z, yaw] of [[-6.63, 6.7, .85], [-6.55, -3.9, .48], [6.04, -16.2, -.41], [5.8, -25, -.34]]) {
    const [cos, sin] = [Math.cos(yaw), -Math.sin(yaw)];
    for (const offset of [-.82, .82]) {
      paint(x + cos * offset, .22, z + sin * offset, .115, .44, .55, iron, yaw);
      paint(x + cos * offset, .57, z + sin * offset - .25, .081, 1.06, .10, iron, yaw);
    }
    for (const dz of [-.20, -.04, .13, .26]) paint(x, .49, z + dz, 2.08, .082, .112, '#9c704d', yaw);
    for (const y of [.76, .94]) paint(x, y, z - .27, 2.08, .11, .074, '#a27854', yaw);
  }
  for (const [side, z] of [[-1, 7.67], [1, 1.5], [-1, -6.1], [1, -15.5], [-1, -25.5]]) {
    const x = side * 6.85;
    paint(x, .34, z, .72, .67, .72, '#675048');
    paint(x, .69, z, .82, .12, .82, '#897362');
    paint(x, .75, z, .65, .08, .65, '#32272a');
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2, radius = .12 + random() * .24;
      paint(x + Math.cos(angle) * radius, .94 + random() * .37, z + Math.sin(angle) * radius,
        .095, .39, .13, i % 2 ? '#626b54' : '#7a7954', angle, (random() - .5) * 1.5);
    }
  }
  for (const side of [-1, 1]) for (let bay = 0; bay < 4; bay++) {
    const x = side * (3.4 + bay * 2.45);
    for (let level = 0; level < 3; level++) {
      const y = 3.96 + level * 1.77;
      paint(x, y, -34.19, 1.56, 1.34, .15, edge);
      paint(x, y, -34.08, 1.41, 1.21, .12, iron);
      glazed(x, y, -34, 1.23, 1.03, .074, (bay + level) % 3 ? '#b68961' : '#3f536b');
      paint(x, y, -33.93, .057, 1.24, .07, iron);
      paint(x, y - .12, -33.92, 1.4, .073, .072, iron);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = -13.2 + 3.35 * i, z = -42.8 - random() * 9, height = 12 + random() * 9;
    paint(x, height / 2, z, 3.3, height, 4.6, i % 2 ? '#353d4e' : '#3c4558');
    paint(x, height, z, 3.45, .18, 4.75, '#525563');
    paint(x, height + .47, z, 1.22, 1.03, 1.30, '#434b5c');
    for (let row = 0; row < 5; row++) for (const offset of [-.83, .10, .93]) {
      if (random() > .53) glazed(x + offset, height - .92 - row * 1.16, z + 2.32, .30, .49, .04, '#ac8f7e');
    }
  }

  const canopy = sign(room, 4.4, 1.12, .15, 7.65, -13.29, {
    fill: '#34282b', ink: '#ffe3a5', border: '#ae825b', size: 95, aspectCorrect: true,
  });
  canopy.paint(() => t('vdCourt'));
  paint(.15, 7.65, -13.46, 4.54, 1.26, .20, iron);
  paint(.15, 6.98, -13.49, 4.67, .08, .34, trim);
  for (const x of [-2.01, 2.30]) bar([x, 8.25, -13.44], [x, 8.99, -13.55], .025);
  bar([-8.07, 9.02, -13.53], [8.07, 8.93, -13.53], .035);
  const doorway = sign(room, 2.92, .42, 0, 3.31, -34.09, { size: 116 });
  doorway.paint(() => t('vdNightStreet'));
  paint(0, 2.88, -34.07, 3.77, .19, .23, iron);
  warm(0, 2.76, -33.91, 2.8, .11, .07, '#ffb572');

  for (const [index, z] of [8.1, 1.04, -7.92, -15.1, -21.11, -27.13].entries()) {
    const width = index > 3 ? 10.9 : 8.0;
    const at = step => [width * (2 * step - 1), 7.80 + index * .13 - 4.5 * step * (1 - step), z - .76 * step];
    for (let segment = 0; segment < 24; segment++) bar(at(segment / 24), at((segment + 1) / 24), .017);
    for (let lamp = 0; lamp < 7; lamp++) {
      const [x, y, position] = at((lamp + .5) / 7);
      paint(x, y - .076, position, .071, .14, .07, iron);
      instance(bulb, bulb.count, x, y - .186, position, .061, .098, .061, index % 3 ? '#dea360' : '#e8b674');
    }
  }
  for (const [x, y, z] of [[-5.9, 4.1, 6.9], [4.55, 4.25, .6], [-5.93, 6.9, -10.8], [5.45, 4, -13.5]]) {
    paint(x, y, z, .82, .17, .53, iron);
    paint(x, y - .17, z, .52, .16, .34, trim);
    warm(x, y - .255, z, .39, .053, .25);
    bar([x, y + .08, z], [x, y + 1.18, z], .03);
  }
  for (const [x, y, z, tilt] of [[-1.88, 6.68, -19.33, -.08], [-.78, 6.62, -19.38, .04], [.38, 6.60, -19.44, -.075]]) {
    paint(x, y, z, .67, .82, .017, x > 0 ? '#7f8b91' : '#917b6f', 0, tilt);
  }

  // 将暖光斑独立留在地表，避免依赖反射探针。
  const { texture } = canvasTexture(128, 128, (ctx, w, h) => {
    const fade = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, h / 2);
    fade.addColorStop(0, '#ffbd7677'); fade.addColorStop(.37, '#eca16f31'); fade.addColorStop(1, '#bb7e4200');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  });
  const pools = batch(room, new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 7);
  for (const [x, z, width, length] of [[-5.5, 6.5, 5, 7], [4, 2.2, 6.1, 8], [0, -7, 7, 7],
    [5.4, -13.5, 6.7, 9], [-6.2, -18.13, 5, 7], [.45, -25.4, 8.3, 9.1], [0, -33.5, 5.8, 5.9]]) {
    instance(pools, pools.count, x, .008, z, width, 1, length);
  }
  pools.renderOrder = 1;
}
