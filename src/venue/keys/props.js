import * as THREE from 'three';
import { batch, cube, instance, mesh, surface } from '../market-scene.js';

function benchTools(scene, bench, bevel, steel, brass, dark) {
  const [x, , z] = bench;
  const vise = new THREE.Group();
  vise.position.set(x - 1.24, 1.77, z + .35);
  vise.rotation.y = -.25;
  scene.add(vise);
  mesh(vise, bevel, steel, 0, .045, 0, .49, .09, .34);
  mesh(vise, bevel, steel, -.055, .13, 0, .33, .15, .24);
  for (const side of [-1, 1]) {
    mesh(vise, bevel, steel, side * .14, .22, 0, .12, .15, .27);
    mesh(vise, cube, brass, side * .079, .285, 0, .03, .041, .26);
  }
  const rod = new THREE.CylinderGeometry(.018, .018, 1, 10);
  mesh(vise, rod, brass, .24, .14, 0, 1, .28, 1).rotation.z = Math.PI / 2;
  mesh(vise, rod, brass, .37, .14, 0, 1, .27, 1).rotation.x = 1.14;

  const file = new THREE.Group();
  file.position.set(x - 1.44, 1.807, z + .76);
  file.rotation.y = -.37;
  scene.add(file);
  mesh(file, bevel, surface('#735746'), -.20, .001, 0, .26, .071, .083);
  mesh(file, bevel, steel, .077, 0, 0, .40, .036, .070);
  const fileTeeth = batch(file, cube, brass, 12);
  for (let i = 0; i < 12; i++) instance(fileTeeth, i, -.063 + i * .026, .018, 0, .005, .006, .072, undefined, .27);

  const tray = new THREE.Group();
  tray.position.set(x + .55, 1.77, z + .73);
  scene.add(tray);
  mesh(tray, bevel, dark, 0, .023, 0, .57, .046, .32);
  const rim = batch(tray, cube, steel, 4);
  for (const side of [-1, 1]) {
    instance(rim, rim.count, 0, .049, side * .155, .57, .055, .024);
    instance(rim, rim.count, side * .273, .049, 0, .024, .055, .30);
  }
  const bows = batch(tray, new THREE.TorusGeometry(.035, .010, 5, 12).rotateX(-Math.PI / 2), brass, 5);
  const blanks = batch(tray, cube, brass, 5);
  for (let i = 0; i < 5; i++) {
    const dx = -.20 + i * .10, dz = -.05 + i % 2 * .042;
    instance(bows, i, dx, .061, dz + .066);
    instance(blanks, i, dx, .061, dz - .020, .043, .018, .118);
  }
}

function lockDisplay(scene, bevel, brass, steel, dark) {
  const board = new THREE.Group();
  board.position.set(5.79, 3.03, -1.98);
  board.rotation.y = -Math.PI / 2;
  scene.add(board);
  mesh(board, bevel, dark, 0, 0, 0, 2.14, 2.48, .17);
  mesh(board, cube, surface('#535a50'), 0, 0, .089, 1.95, 2.29, .027);
  const rails = batch(board, cube, dark, 3);
  const locks = batch(board, bevel, brass, 15);
  const loops = batch(board, new THREE.TorusGeometry(.10, .020, 6, 12, Math.PI), steel, 15);
  const slots = batch(board, cube, dark, 15);
  for (let row = 0; row < 3; row++) {
    const y = .72 - row * .68;
    instance(rails, row, 0, y + .20, .105, 1.85, .039, .047);
    for (let col = 0; col < 5; col++) {
      const i = row * 5 + col, x = (col - 2) * .36, size = [.91, 1.08, .98][i % 3];
      instance(locks, i, x, y - .066, .195, .238 * size, .222 * size, .145,
        ['#f5c885', '#becac7', '#ece5cb'][i % 3]);
      instance(loops, i, x, y + .046, .195, size, size, size);
      instance(slots, i, x, y - .075, .273, .023, .050, .010);
    }
  }
}

function counterProps(scene, brass, steel, dark) {
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 16);
  const bell = new THREE.LatheGeometry([
    [0, 0], [.19, 0], [.19, .039], [.165, .046], [.148, .106],
    [.105, .148], [.059, .159], [.029, .16], [0, .16],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  mesh(scene, cylinder, dark, -1.82, 1.798, 1.62, .43, .054, .43);
  mesh(scene, bell, brass, -1.82, 1.823, 1.62);
  mesh(scene, cylinder, steel, -1.82, 1.995, 1.62, .06, .047, .06);

  const rack = new THREE.Group();
  rack.position.set(1.78, 1.686, 1.33);
  scene.add(rack);
  mesh(rack, cylinder, dark, 0, .026, 0, .42, .052, .42);
  mesh(rack, cylinder, steel, 0, .27, 0, .055, .49, .055);
  mesh(rack, cylinder, brass, 0, .501, 0, .45, .065, .45);
  const rings = batch(rack, new THREE.TorusGeometry(.071, .009, 5, 14), steel, 10);
  for (let i = 0; i < 10; i++) {
    const yaw = i * Math.PI / 5;
    instance(rings, i, Math.cos(yaw) * .204, .408 - (i % 2) * .033, -Math.sin(yaw) * .204,
      1, 1 + (i % 3) * .18, 1, undefined, yaw);
  }
}

function toolCabinet(scene, bevel, steel, brass, dark) {
  const x = -4.91, z = -2.48;
  mesh(scene, bevel, surface('#324943'), x, .78, z, 1.39, 1.43, .70);
  mesh(scene, bevel, dark, x, 1.51, z, 1.48, .12, .77);
  const fronts = batch(scene, bevel, steel, 5);
  const pulls = batch(scene, cube, brass, 5);
  for (let i = 0; i < 5; i++) {
    instance(fronts, i, x, .285 + i * .244, z + .351, 1.27, .225, .058, i % 2 ? '#bed1c6' : '#aabeb5');
    instance(pulls, i, x, .30 + i * .244, z + .401, .36, .035, .057);
  }
}

function hangingSign(scene, brass) {
  // 钥匙形吊牌：环用压扁的圆环，杆和齿用方块拼。不用 Shape/ExtrudeGeometry，
  // 因为 three 整体打在首包里，场所里新用到的几何类也会被带进首包。
  const metal = surface('#8f937c', { metalness: .31 });
  const sign = new THREE.Group();
  const depth = .045;
  mesh(sign, new THREE.TorusGeometry(.1935, .0665, 10, 32), metal, 0, 0, depth / 2, 1, 1, depth / .133);
  // 杆体从环的右缘一直到末端，下方三段齿与剪影原稿一致。
  for (const [x0, x1, y0, y1] of [[.22, .84, -.095, .095], [.46, .59, -.21, -.095], [.59, .70, -.15, -.095], [.70, .84, -.25, -.095]]) {
    mesh(sign, cube, metal, (x0 + x1) / 2, (y0 + y1) / 2, depth / 2, x1 - x0, y1 - y0, depth);
  }
  const x = .73, y = 5.43, z = -.70, ceiling = 6.14;
  sign.position.set(x, y, z);
  scene.add(sign);
  for (const [dx, top] of [[0, .258], [.76, .095]]) {
    const height = ceiling - y - top;
    mesh(scene, cube, brass, x + dx, ceiling - height / 2, z + .022, .023, height, .023);
  }
}

export function addShopProps(scene, bench, bevel) {
  const brass = surface('#b89a68', { metalness: .40, roughness: .4 });
  const steel = surface('#72827f', { metalness: .43, roughness: .43 });
  const dark = surface('#30322d');
  benchTools(scene, bench, bevel, steel, brass, dark);
  lockDisplay(scene, bevel, brass, steel, dark);
  counterProps(scene, brass, steel, dark);
  toolCabinet(scene, bevel, steel, brass, dark);
  hangingSign(scene, brass);
}
