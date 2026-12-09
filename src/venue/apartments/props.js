import * as THREE from 'three';
import { batch, cube, instance, lit, mesh, sign, surface } from '../market-scene.js';

const noPick = () => {};

function background(scene, name) {
  const group = new THREE.Group();
  group.name = name;
  scene.add(group);
  return group;
}

function parts(root, geometry, material, placements) {
  const object = batch(root, geometry, material, placements.length);
  placements.forEach((placement, i) => instance(object, i, ...placement));
  object.raycast = noPick;
}

const box = (root, material, placements) => parts(root, cube, material, placements);
const steel = () => surface('#fff', { metalness: .32, roughness: .59 });
const matte = () => surface('#fff');
const glazing = () => new THREE.MeshBasicMaterial({
  color: '#7ea5ae', transparent: true, opacity: .115, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
});

export function buildLobby(scene) {
  const root = background(scene, 'apartments-lobby');
  const wall = matte(), frame = steel();
  const lobbySolids = [
    [0, .16, 6.48, 25.4, .14, 2.65, '#817463'],
    [0, 1.85, 5.34, 25.4, 3.35, .13, '#927a65'],
    [0, .53, 5.44, 25.1, .61, .09, '#564943'],
    [0, 3.47, 6.51, 25.65, .21, 2.78, '#8b8172'],
    ...[-12.65, 12.65].map(x => [x, 1.84, 6.51, .24, 3.35, 2.69, '#6b6660']),
    // 前台木饰面、台面与显示器。
    [-1.25, .79, 6.43, 4.5, 1.12, .79, '#775039'],
    [-1.25, .31, 6.46, 4.26, .18, .83, '#493930'],
    [-1.25, 1.37, 6.43, 4.65, .14, .94, '#b7a078'],
    [-.6, 1.66, 6.29, .65, .37, .08, '#33444a', -.12],
    [-.6, 1.47, 6.28, .1, .2, .12, '#33444a'],
    [0, .23, 7.44, 3.9, .025, .55, '#3c5758'],
  ];
  for (const [x, tint] of [[-8.65, '#527674'], [7.95, '#86615a']]) {
    lobbySolids.push(
      [x, .42, 6.9, 3.12, .37, .83, '#493f37'],
      [x, .86, 6.56, 3.22, .64, .23, tint],
      [x, .66, 6.94, 2.77, .18, .68, tint],
    );
    for (const side of [-1, 1]) lobbySolids.push(
      [x + side * 1.49, .73, 6.91, .29, .36, .85, tint],
      [x + side * .69, .77, 7, 1.3, .09, .57, tint],
    );
  }
  box(root, wall, lobbySolids);
  const trim = [
    [0, 3.24, 7.76, 25.45, .16, .15, '#766854'],
    [0, .29, 7.76, 25.45, .12, .13, '#60594f'],
    [0, 3.59, 7.51, 9.5, .28, 1.15, '#635d55'],
    [-.86, 1.37, 7.81, .06, .38, .08, '#9d8d70'],
    [.86, 1.37, 7.81, .06, .38, .08, '#9d8d70'],
    [8.2, 2.11, 5.54, 5.97, 1.38, .24, '#5b564e'],
  ];
  for (const x of [-12.65, -10.25, -7.85, -5.45, -3.05, -1.52, 0, 1.52, 3.05, 5.45, 7.85, 10.25, 12.65]) {
    trim.push([x, 1.78, 7.76, .088, 2.87, .13, '#8e8069']);
  }
  for (let row = 0; row < 3; row++) for (let col = 0; col < 8; col++) {
    const x = 5.68 + col * .72, y = 1.71 + row * .4;
    trim.push([x, y, 5.685, .68, .36, .08, col % 3 ? '#9f9a87' : '#b0a287'],
      [x, y + .055, 5.732, .36, .044, .014, '#53483d'],
      [x + .235, y - .055, 5.732, .049, .075, .014, '#d4bea0']);
  }
  const pendants = [-8.2, 0, 8.2];
  for (const x of pendants) trim.push([x, 3.15, 7.24, .045, .46, .045, '#63584a']);
  box(root, frame, trim);
  const shade = new THREE.CylinderGeometry(.34, .63, .22, 12);
  parts(root, shade, frame, pendants.map(x => [x, 2.84, 7.24, 1, 1, 1, '#725f48']));
  parts(root, new THREE.CylinderGeometry(.54, .54, .047, 12), lit('#ddba83'),
    pendants.map(x => [x, 2.73, 7.24]));
  parts(root, new THREE.PlaneGeometry(), glazing(), [[0, 1.76, 7.78, 25.25, 2.94, 1]]);
  for (const x of [-7.8, 0, 7.8]) {
    const light = new THREE.PointLight('#ffca90', 12.5, 8, 2);
    light.position.set(x, 2.74, 6.99);
    root.add(light);
  }

  const name = sign(root, 11.45, 1.38, 0, 4.36, 8.14, {
    fill: '#19303a', ink: '#f5d7a1', border: '#ab9573', size: 171, aspectCorrect: true,
  });
  name.face.raycast = noPick;
  return name;
}

export function addFacadeProps(scene, balconies, rooftopY) {
  const root = background(scene, 'apartments-facade');
  const clay = matte(), metal = steel(), boxes = [], leaves = [], laundry = [];
  for (const { x, y, z, floor, col } of balconies) {
    if ((floor + col) % 4 === 0 || floor < 5 && (floor + col) % 2 === 0) {
      const px = x + ((floor + col) % 3 - 1) * .45;
      boxes.push([px, y - .405, z + .73, .57, .23, .35, '#a07559']);
      for (let i = 0; i < 5; i++) {
        leaves.push([px + (i - 2) * .105, y - .21 + (i % 3) * .062, z + .73 + Math.sin(i * 2) * .1,
          .14, .20 + (i % 3) * .085, .15, ['#5d7c4a', '#819a58', '#4c775f'][i % 3], i, (2 - i) * .33]);
      }
    } else if ((floor * 2 + col) % 5 < 2) {
      boxes.push([x, y + .46, z + .86, 1.77, .025, .027, '#8e877a']);
      for (const side of [-1, 1]) boxes.push([x + side * .86, y + .02, z + .86, .038, .92, .038, '#8e877a']);
      const tints = ['#c0a27e', '#819b9a', '#ab7665', '#c1b6a0'];
      for (const [i, offset] of [-.51, -.04, .46].entries()) {
        const length = [.48, .64, .36][i];
        laundry.push([x + offset, y + .46 - length / 2, z + .858, .37, length, .042,
          tints[(floor + col + i) % tints.length], .09 * (i - 1), .07 * (i - 1)]);
        boxes.push([x + offset, y + .465, z + .89, .054, .073, .035, '#7b6555']);
      }
    }
  }
  box(root, clay, [...boxes, ...laundry,
    // 侧翼女儿墙和检修平台把同样的楼顶设备带入街景机位。
    [19.3, 1.91, 5.79, 4.6, 3.71, 4.26, '#61676d'],
    [19.3, 3.83, 5.9, 4.95, .27, 4.46, '#8a8478'],
    [19.3, 4.03, 7.97, 4.95, .18, .22, '#7c7970'],
    [19.33, 1.62, 7.947, 1.31, 2.76, .06, '#3e4950'],
    [19.8, 1.56, 7.99, .17, .045, .06, '#a7987c'],
  ]);
  parts(root, new THREE.IcosahedronGeometry(.5, 0), clay, leaves);

  const tanks = [[-9, rooftopY + 1.3, 3.45, 4.35, 3.18], [10, rooftopY + 1.3, 3.45, 4.35, 3.18],
    [18.2, 3.98, 6.77, 1.6, 1.14]];
  const drum = new THREE.CylinderGeometry(.5, .5, 1, 20);
  const dome = new THREE.SphereGeometry(.5, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  parts(root, drum, metal, tanks.flatMap(([x, base, z, width, height]) => [
    [x, base + .09, z, width * .85, .18, width * .85, '#454e51'],
    [x, base + .17 + height / 2, z, width, height, width, '#75878b'],
    ...[.19, .5, .82].map(ratio => [x, base + height * ratio + .17, z, width * 1.035, .055, width * 1.035, '#a1a298']),
  ]));
  parts(root, dome, metal, tanks.map(([x, base, z, width, height]) =>
    [x, base + height + .17, z, width * 1.015, height * .42, width * 1.015, '#7c8d8c']));
  box(root, metal, [[-5, rooftopY + 1.3, 3.24, 2.8], [14, rooftopY + 1.3, 3.24, 3.35], [20.66, 3.96, 6.88, .82]]
    .flatMap(([x, base, z, scale]) => [
      [x, base + scale, z, .083 * scale, scale * 2, .083 * scale, '#737d7e'],
      ...[1.05, 1.35, 1.64, 1.88].map((y, i) => [x, base + y * scale, z, (1.35 - i * .2) * scale, .038 * scale, .058 * scale, '#a3aaa3']),
    ]));
}

export function addStreetFurniture(scene) {
  const root = background(scene, 'apartments-street-furniture');
  const frame = steel(), solid = matte();
  const shelter = { x: -19.42, z: 10.43, w: 5.55 };
  const { x, z, w } = shelter;
  const rails = [
    [x, 3.14, z, w + .38, .21, 2.23, '#466467'],
    [x, 3.01, z + 1.12, w + .42, .14, .11, '#839388'],
    [x, .79, z - .59, w, .065, .10, '#667978'],
    [x, 2.89, z - .59, w, .075, .10, '#667978'],
    [x + .42, .67, z - .25, 3.55, .13, .56, '#b19571'],
    [x + .42, 1.01, z - .51, 3.55, .27, .09, '#aa8b68'],
    [x - 1.94, 1.84, z - .478, 1.05, 1.96, .15, '#405d62'],
  ];
  for (const side of [-1, 1]) {
    for (const offset of [-.66, .91]) rails.push([x + side * w / 2, 1.59, z + offset, .12, 2.84, .12, '#658280']);
    rails.push([x + side * .99 + .42, .4, z - .24, .105, .47, .33, '#43545a']);
  }
  parts(root, new THREE.PlaneGeometry(), glazing(), [
    [x, 1.83, z - .65, w, 2.04, 1],
    ...[-1, 1].map(side => [x + side * (w / 2 - .022), 1.84, z + .11, 1.54, 2.04, 1, undefined, side * Math.PI / 2]),
  ]);
  box(root, lit('#fff'), [
    [x - 1.94, 1.84, z - .391, .86, 1.76, .026, '#90a89a'],
    [x + .62, 2.97, z + .19, 3.4, .028, .097, '#d5b589'],
  ]);

  const bins = [[-22.87, 10.77, '#4a6061'], [-23.8, 10.77, '#596658']];
  box(root, solid, bins.flatMap(([x, z, tint]) => [
    [x, .65, z, .64, .96, .63, tint],
    [x, 1.16, z, .71, .12, .7, tint, 0, -.045],
    [x, 1.024, z + .323, .43, .115, .024, '#2b3a3c'],
  ]));

  const hydrantX = 5.45, hydrantZ = 11.22;
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 12);
  parts(root, cylinder, solid, [
    [hydrantX, .24, hydrantZ, .55, .12, .55, '#73413b'],
    [hydrantX, .66, hydrantZ, .41, .8, .41, '#a95043'],
    [hydrantX, .97, hydrantZ, .58, .10, .58, '#b75f49'],
    [hydrantX, 1.13, hydrantZ, .15, .11, .15, '#935044'],
  ]);
  parts(root, new THREE.SphereGeometry(.5, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), solid,
    [[hydrantX, 1.02, hydrantZ, .51, .21, .51, '#bd624d']]);
  parts(root, new THREE.CylinderGeometry(.5, .5, 1, 8).rotateX(Math.PI / 2), solid, [
    [hydrantX, .72, hydrantZ + .22, .31, .31, .23, '#cb7863'],
    [hydrantX - .23, .69, hydrantZ, .29, .29, .23, '#a85a48', Math.PI / 2],
  ]);

  const wheels = [], bikes = [];
  const yaw = Math.PI * .315;
  for (const [i, bx] of [7.9, 9.55, 11.2, 12.85].entries()) {
    const bz = 10.59;
    rails.push([bx - .2, .52, bz + .82, .07, .72, .07, '#85928b'],
      [bx + .2, .52, bz + .82, .07, .72, .07, '#85928b'],
      [bx, .88, bz + .82, .47, .07, .07, '#85928b']);
    if (i === 2) continue;
    const tint = i === 1 ? '#aa8a5d' : '#52928c';
    // 把整辆车斜停在车架前，在默认机位能分辨两只轮子。
    const at = (x, y) => [bx + Math.cos(yaw) * x, y, bz - Math.sin(yaw) * x];
    const tube = (x, y, w, h, d, tint, tilt = 0) => [...at(x, y), w, h, d, tint, yaw, tilt];
    for (const side of [-1, 1]) {
      wheels.push(tube(side * .55, .51, 1, 1, 1, '#303b40'));
      for (const angle of [0, 1.05, 2.09]) {
        bikes.push(tube(side * .55, .51, .021, .54, .016, '#909f9b', angle));
      }
    }
    bikes.push(tube(-.04, .802, .69, .045, .05, tint, .09),
      tube(.20, .65, .61, .047, .05, tint, .54),
      tube(-.13, .724, .048, .48, .052, tint, .47),
      tube(-.24, .529, .61, .05, .05, tint, .034),
      tube(-.424, .68, .43, .041, .05, tint, .8),
      tube(.434, .73, .054, .471, .051, tint, .42),
      tube(.35, 1.01, .045, .21, .045, '#8c9d97', .2),
      tube(.34, 1.112, .08, .06, .49, '#394a4b'),
      tube(-.25, .925, .25, .07, .18, '#3a4342'));
  }
  rails.push([-4.42, .67, 10.82, .095, 1.01, .095, '#575d56']);
  box(root, frame, [...rails, ...bikes]);
  parts(root, new THREE.TorusGeometry(.29, .035, 5, 16), solid, wheels);
}
