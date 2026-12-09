import * as THREE from 'three';
import { batch, cube, instance, lit, mesh, surface } from '../market-scene.js';
import { createGlow } from '../scene-kit.js';
import { addStreetFurniture } from './props.js';

const rubber = '#111719';
const concrete = '#44494b';

export function vehicle(scene, { paint, van = false, x = 0, z = 0, scale = 1 }) {
  const root = new THREE.Group();
  root.position.set(x, .06, z);
  root.scale.setScalar(scale);
  scene.add(root);
  const shell = surface(paint, { roughness: .36, metalness: .22 }), glass = surface('#26374a', { roughness: .18, metalness: .31 });
  const trim = surface('#151e26', { metalness: .31 }), tyre = surface(rubber), hub = surface('#adb1a6', { metalness: .54 });
  const body = mesh(root, cube, shell, 0, .72, 0, van ? 5 : 4.3, .81, 1.83);
  body.rotation.z = van ? 0 : -.015;
  if (van) {
    mesh(root, cube, shell, -.7, 1.65, 0, 3.31, 1.6, 1.91);
    mesh(root, cube, glass, 1.579, 1.29, 0, 1.07, .72, 1.64).rotation.z = -.21;
    mesh(root, cube, shell, 1.34, 1.72, 0, 1.11, .12, 1.68);
    const rib = batch(root, cube, trim, 15);
    for (let i = 0; i < 15; i++) instance(rib, i, -2.16 + i * .218, 2.31, .963, .038, .23, .015);
  } else {
    mesh(root, cube, glass, -.35, 1.22, 0, 2.26, .62, 1.57).rotation.z = .033;
    mesh(root, cube, shell, -.51, 1.55, 0, 1.78, .13, 1.59);
    mesh(root, cube, shell, -.3, 1.24, .79, .12, .61, .045);
    mesh(root, cube, shell, -.3, 1.24, -.79, .12, .61, .045);
  }
  mesh(root, cube, trim, 0, .45, 0, body.scale.x + .09, .17, 1.89);
  const wheelGeo = new THREE.CylinderGeometry(.37, .37, .23, 26).rotateX(Math.PI / 2);
  const hubs = new THREE.CylinderGeometry(.24, .24, .027, 18).rotateX(Math.PI / 2);
  const wheels = batch(root, wheelGeo, tyre, 4), hubcaps = batch(root, hubs, hub, 4);
  const lenses = batch(root, cube, lit('#fff9db'), 2), tails = batch(root, cube, lit('#df4a36'), 2);
  for (const [i, side] of [-1, 1].entries()) {
    instance(lenses, i, body.scale.x / 2 + .02, .83, side * .65, .039, .18, .33);
    instance(tails, i, -body.scale.x / 2 - .02, .87, side * .68, .04, .21, .23);
    for (const [j, axle] of [-1.33, 1.25].entries()) {
      instance(wheels, i * 2 + j, axle, .37, side * .87);
      instance(hubcaps, i * 2 + j, axle, .37, side * .998);
    }
  }
  return root;
}

export function buildStreet(scene) {
  const paving = surface(concrete), lane = surface('#252b30'), curb = surface('#726a60');
  mesh(scene, cube, lane, 0, -.25, 37, 185, .44, 90);
  mesh(scene, cube, paving, 0, .06, 7.2, 94, .19, 9.2);
  mesh(scene, cube, paving, 0, .03, 54.5, 150, .22, 11);
  const pavers = batch(scene, cube, paving, 280);
  for (let i = 0; i < 280; i++) {
    const offset = i < 140 ? 0 : 1, local = i % 140;
    instance(pavers, i, (local % 35 - 17) * 2.14, .147, (offset ? 52 : 5.2) + Math.floor(local / 35) * 1.6,
      2.11, .067, 1.56, ['#8d8d87', '#b3a89b', '#6b7579'][i % 3]);
  }
  const borders = batch(scene, cube, curb, 162);
  for (let i = 0; i < 152; i++) {
    const x = (i % 76 - 37) * 1.6;
    const crossing = i < 76 && x >= -16 && x <= -8;
    instance(borders, i, x, crossing ? .034 : .11, i < 76 ? 11.75 : 48.9, 1.56, crossing ? .138 : .29, .38,
      i % 3 ? '#e2d9cc' : '#fff4de');
  }
  // 斑马线前用低路沿和两排触感砖衔接人行道。
  for (let i = 0; i < 10; i++) {
    instance(borders, 152 + i, -15.52 + i % 5 * 1.58, .169, 11.13 + Math.floor(i / 5) * .22,
      1.54, .04, .18, '#dfb777');
  }
  const paint = batch(scene, cube, surface('#fff'), 61);
  paint.raycast = () => {};
  borders.raycast = () => {};
  for (let i = 0; i < 35; i++) instance(paint, i, (i - 17) * 3.54, -.016, 32, 1.62, .022, .21, '#b4ab92');
  for (let i = 0; i < 13; i++) instance(paint, 35 + i, -15.4 + i * .54, -.01, 18, .29, .02, 6.8, '#b4ab92');
  for (const [i, x] of [-5, 4].entries()) instance(paint, 48 + i, x, -.01, 14.7, .13, .02, 3.8, '#b4ab92');
  for (const [i, z] of [12.98, 16.63].entries()) instance(paint, 50 + i, -.5, -.01, z, 9, .02, .13, '#b4ab92');

  // 站亭前保留上下客空间，停车格只沿右侧有停靠车辆的路段延伸。
  for (const [i, x] of [6.25, 12.72, 19.19, 25.66, 32.13, 38.6].entries()) {
    instance(paint, 52 + i, x, -.009, 14.44, .095, .022, 3.75, '#ada899');
  }
  instance(paint, 58, 22.425, -.009, 16.31, 32.35, .022, .1, '#ada899');
  for (const [i, z] of [12.34, 12.63].entries()) {
    instance(paint, 59 + i, -19.45, -.009, z, 5.6, .022, .063, '#ad9669');
  }

  const lamp = surface('#303a3d', { metalness: .48 }), yellow = lit('#fff0bd');
  const posts = batch(scene, new THREE.CylinderGeometry(.11, .18, 1, 16), lamp, 10);
  const lanterns = batch(scene, new THREE.SphereGeometry(1, 18, 12), yellow, 10);
  const arms = batch(scene, cube, lamp, 10);
  for (let i = 0; i < 10; i++) {
    const near = i >= 5;
    const x = near ? (i % 5 - 2) * 14 + 5 : [-27, -13, -6.25, 14.35, 26][i];
    const z = near ? 51.5 : 10.4;
    instance(posts, i, x, 3.2, z, 1, 6.45, 1);
    instance(arms, i, x, 6.41, z + .57, .18, .12, 1.35);
    instance(lanterns, i, x, 6.29, z + 1.17, .34, .145, .43);
    const halo = createGlow('#ffd589', { size: 3.9, opacity: .34 });
    halo.position.set(x, 6.28, z + 1.2);
    scene.add(halo);
  }

  const trunks = batch(scene, new THREE.CylinderGeometry(.17, .32, 1, 12), surface('#544039'), 42);
  const foliage = batch(scene, new THREE.IcosahedronGeometry(1, 4), surface('#63745b'), 77);
  const trees = [[-24, 8], [24, 8], [32, 9], [-31, 8], [-19, 53], [21, 54], [31, 52]];
  const leaf = ['#8ea281', '#647d69', '#738a59', '#a2a17b'];
  trees.forEach(([x, z], i) => {
    instance(trunks, i * 6, x, 3.1, z, 1.15, 6.2, 1.15);
    for (let j = 0; j < 5; j++) instance(trunks, i * 6 + j + 1, x + Math.sin(j * 3) * .66,
      5 + j * .24, z + Math.cos(j * 3) * .46, .56, 3.1, .55, undefined, j, Math.sin(j * 3) * .56);
    for (let j = 0; j < 11; j++) {
      const angle = j * 2.4 + i, radius = j < 3 ? .7 : 2.48;
      instance(foliage, i * 11 + j, x + Math.cos(angle) * radius, 6.65 + j % 4 * .77, z + Math.sin(angle) * radius,
        1.6 + j % 3 * .35, 1.7 + j % 3 * .29, 1.72, leaf[(i + j) % leaf.length], angle);
    }
  });
  addStreetFurniture(scene);
  vehicle(scene, { x: 15.9, z: 14.8, paint: '#476c7f' });
  vehicle(scene, { x: -18.3, z: 45.7, paint: '#85524e', scale: 1.18 });
  vehicle(scene, { x: 17.4, z: 45.8, paint: '#c4a776', scale: 1.13 });
  const van = vehicle(scene, { paint: '#e1cca1', van: true, scale: 1.4 });
  van.visible = false;
  return van;
}
