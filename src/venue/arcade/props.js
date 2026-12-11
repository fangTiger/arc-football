import { lang } from '../../world/i18n-city.js';
import * as THREE from 'three';
import { batch, cube, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';

const navy = '#283449';
const plum = '#59394f';
const brass = '#b99063';
const rubber = '#191e2e';
const toys = ['#dda17a', '#d18bac', '#80bfb5', '#b4a0db', '#e0ba79'];

function addPlush(ball, x, y, z, color, size = 1, rabbit = false) {
  const part = (dx, dy, dz, w, h, d, tint = color, tilt = 0) =>
    ball(x + dx * size, y + dy * size, z + dz * size, w * size, h * size, d * size, tint, 0, tilt);
  part(0, .18, 0, .35, .36, .29);
  part(0, .42, .025, .31, .28, .28);
  part(0, .39, .144, .17, .103, .087, '#f2d8bb');
  for (const side of [-1, 1]) {
    part(side * .107, rabbit ? .58 : .525, .018, .102, rabbit ? .24 : .12, .09, color, -side * .27);
    part(side * .118, .064, .097, .132, .119, .16);
    part(side * .060, .445, .149, .028, .035, .024, '#2c2235');
  }
  part(0, .415, .188, .038, .025, .018, '#503249');
}

function prizeCounter(root, pieces, x, z) {
  const { box, tube, ball, glow, glass, jar } = pieces;
  box(x, .45, z, 2.26, .90, .85, plum);
  box(x, .12, z, 2.33, .16, .89, navy);
  box(x, .91, z, 2.38, .11, .95, brass);
  box(x, 1.45, z - .37, 2.22, 1.01, .09, navy);
  box(x, 1.95, z, 2.31, .10, .84, plum);
  for (const side of [-1, 1]) for (const depth of [-.36, .39]) {
    box(x + side * 1.10, 1.43, z + depth, .063, .97, .06, brass);
  }
  glass(x, 1.45, z + .389, 2.15, .92);
  box(x, 1.25, z + .39, 2.22, .035, .053, brass);
  glow(x, 1.885, z + .36, 2.16, .029, .032, '#eebb84');
  sign(root, 1.43, .28, x, .61, z + .43,
    { fill: '#422941', ink: '#ffe0b0', border: '#bc9273', size: 117 }).paint(() => lang() === 'zh' ? '奖品' : 'PRIZES');
  for (const [i, offset] of [-.87, -.47, -.05].entries()) {
    addPlush(ball, x + offset, .97, z + .035, toys[i], .87, i === 1);
  }
  for (const [i, offset] of [.40, .79].entries()) {
    const px = x + offset;
    tube(px, .988, z + .02, .29, .05, .29, i ? '#a7b9c7' : '#a3cac2');
    jar(px, 1.12, z + .02, .29, .26, .29);
    tube(px, 1.266, z + .02, .302, .049, .302, i ? '#b37ca2' : brass);
    for (let j = 0; j < 9; j++) {
      const angle = j * 2.4;
      ball(px + Math.cos(angle) * .074, 1.024 + Math.floor(j / 3) * .067, z + .02 + Math.sin(angle) * .074,
        .095, .083, .074, toys[(i + j) % toys.length], 0, angle);
    }
  }
}

function clawMachine(root, pieces, x, z) {
  const { box, tube, ball, glow, glass } = pieces;
  box(x, .52, z, 1.48, 1.04, 1.26, '#4a607b');
  box(x, .115, z, 1.56, .17, 1.32, navy);
  box(x, 1.05, z + .12, 1.56, .18, 1.50, '#596788');
  box(x, .48, z + .641, .59, .37, .038, rubber);
  box(x, .63, z + .667, .54, .040, .03, '#bd96d7');
  box(x, 2.48, z, 1.56, .27, 1.30, plum);
  for (const side of [-1, 1]) {
    for (const depth of [-.59, .59]) {
      box(x + side * .72, 1.75, z + depth, .061, 1.22, .058, '#7188a1');
    }
    glass(x + side * .72, 1.75, z, 1.18, 1.22, 1, undefined, side * Math.PI / 2);
    glow(x + side * .72, 1.76, z + .624, .022, 1.20, .022, '#b986de');
  }
  glass(x, 1.75, z + .59, 1.44, 1.22);
  box(x, 1.74, z - .61, 1.44, 1.22, .045, '#344a65');
  glow(x, 2.344, z + .604, 1.42, .025, .026, '#85c9d9');
  sign(root, 1.35, .21, x, 2.482, z + .66,
    { fill: '#322540', ink: '#f8d7ff', border: '#bf8bcf', size: 135 }).paint(() => lang() === 'zh' ? '抓娃娃' : 'CLAW');

  box(x, 2.28, z - .09, 1.34, .05, .09, '#849bad');
  box(x + .18, 2.245, z - .09, .22, .08, .17, brass);
  tube(x + .18, 2.107, z - .09, .025, .20, .025, '#bdd5d9');
  tube(x + .18, 1.988, z - .09, .12, .096, .12, '#96abbc');
  for (const side of [-1, 1]) {
    box(x + .18 + side * .075, 1.92, z - .09, .037, .124, .052, '#c3cad9', 0, side * .57);
    box(x + .18 + side * .096, 1.836, z - .09, .036, .097, .049, '#c3cad9', 0, -side * .41);
  }
  for (let i = 0; i < 7; i++) {
    addPlush(ball, x + (i % 3 - 1) * .40 + (i === 6 ? .22 : 0), 1.12 + (i === 6 ? .31 : 0),
      z + (i < 3 ? -.32 : i === 6 ? -.22 : .26), toys[(i * 2) % toys.length], i === 6 ? .64 : .74, i % 3 === 0);
  }
  tube(x - .36, 1.176, z + .766, .16, .076, .16, rubber);
  tube(x - .36, 1.25, z + .766, .036, .147, .036, '#aab5c4');
  ball(x - .36, 1.324, z + .766, .11, .11, .11, '#d88acc');
  tube(x + .29, 1.16, z + .766, .15, .049, .15, '#73d4d1');
}

function hockeyTable(root, pieces, x, z) {
  const { box, tube, glow } = pieces;
  const { texture } = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9ebcc5';
    ctx.fillRect(0, 0, w, h);
    for (let j = 14; j < h - 9; j += 14) for (let i = 12; i < w - 9; i += 14) {
      ctx.fillStyle = '#58788d';
      ctx.fillRect(i, j, 2, 2);
    }
    ctx.strokeStyle = '#375e7c';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.beginPath();
    ctx.moveTo(w / 2, 12);
    ctx.lineTo(w / 2, h - 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 41, 0, Math.PI * 2);
    ctx.stroke();
    for (const edge of [12, w - 12]) {
      ctx.strokeStyle = '#a45378';
      ctx.strokeRect(edge === 12 ? edge : edge - 54, h / 2 - 42, 54, 84);
    }
  });
  box(x, .91, z, 2.71, .24, 1.43, '#3d5072');
  mesh(root, new THREE.PlaneGeometry().rotateX(-Math.PI / 2), surface('#fff', { map: texture }), x, 1.033, z, 2.56, 1, 1.29);
  for (const side of [-1, 1]) {
    const color = side < 0 ? '#db789f' : '#7bcad8';
    box(x + side * 1.32, 1.078, z, .081, .12, 1.42, navy);
    box(x, 1.08, z + side * .674, 2.69, .12, .079, navy);
    box(x + side * 1.22, 1.072, z, .12, .087, .34, rubber);
    glow(x + side * .64, .935, z + .719, 1.15, .031, .022, color);
    tube(x + side * .78, 1.063, z + side * .18, .26, .055, .26, color);
    tube(x + side * .78, 1.123, z + side * .18, .123, .09, .123, color);
    for (const depth of [-.48, .48]) {
      box(x + side * 1.04, .419, z + depth, .17, .84, .17, navy, 0, side * .12);
      box(x + side * 1.08, .045, z + depth, .27, .08, .23, rubber);
    }
  }
  tube(x + .14, 1.053, z - .14, .125, .034, .125, plum);
}

export function addArcadeProps(root, limits) {
  // 跨布景合批。同一几何体和材质的颜色、位置都写在实例上。
  const materials = new Map();
  const collect = (name, geometry, material) => {
    const placements = [];
    materials.set(name, { geometry, material, placements });
    return (...values) => placements.push(values);
  };
  const paint = surface('#fff');
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 14);
  const glass = new THREE.MeshBasicMaterial({
    color: '#a3dceb', transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  const pieces = {
    box: collect('布景箱体', cube, paint),
    tube: collect('布景圆柱', cylinder, paint),
    ball: collect('布景玩偶', new THREE.SphereGeometry(.5, 10, 7), paint),
    glow: collect('布景灯条', cube, lit('#fff')),
    glass: collect('展示玻璃', new THREE.PlaneGeometry(), glass),
    jar: collect('糖罐玻璃', new THREE.CylinderGeometry(.5, .5, 1, 14, 1, true), glass),
  };
  const { tube } = pieces;
  prizeCounter(root, pieces, -limits + 1.32, -1.76);
  clawMachine(root, pieces, limits - 1.32, -1.53);
  hockeyTable(root, pieces, 4.38, 5.07);
  for (const [i, x] of [-5.46, -4.36, -3.26, -2.16, -1.06].entries()) {
    const z = 4.75;
    tube(x, .052, z, .47, .096, .47, rubber);
    tube(x, .297, z, .14, .49, .14, '#8798ab');
    tube(x, .535, z, .64, .095, .64, navy);
    tube(x, .595, z, .59, .10, .59, i % 2 ? '#8d5274' : '#59798d');
  }
  for (const [name, { geometry, material, placements }] of materials) {
    const group = batch(root, geometry, material, placements.length);
    group.name = name;
    placements.forEach((placement, i) => instance(group, i, ...placement));
  }
}
