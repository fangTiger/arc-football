import * as THREE from 'three';
import { box, lightPool, neon, panel, prism, signTex } from '../../world/kit.js';
import { archFace, entranceSteps, facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

export function buildWorkshop(quality) {
  const group = new THREE.Group();
  const brick = facadeMaterial('#47443e', '#4a4039', .57);
  const steel = facadeMaterial('#313640', '#3a3539', .55);
  const paving = facadeMaterial('#504c4a', '#493b35');
  const copper = facadeMaterial('#956a47', '#774b2e', .64);
  const brass = neon('#c7965f', .74), rim = neon('#ffcb8c', 1.08);
  const glass = neon('#f1bc80', .55), door = neon('#ffcb94', .71);
  group.add(box(54, .51, 50, paving, 0, 0, 6),
    box(51, 30.3, 31, brick, 0, .32, -2.5),
    box(52.2, .56, 32, steel, 0, 30.62, -2.5));
  // 三跨锯齿的高侧朝东。顶板盖住暖光窗的上缘，竖梃压在玻璃外侧。
  for (const x of [-17, 0, 17]) {
    const profile = [[-8.5, 0], [8.5, 8.6], [8.5, 9.2], [-8.5, .6]];
    const roof = new THREE.Mesh(prism(profile, 32), steel);
    roof.position.set(x, 31.12, -18.5);
    group.add(roof);
    for (const z of [-18.36, 13.14]) {
      const end = new THREE.Mesh(prism([[-8.5, 0], [8.5, 0], [8.5, 8.6]], .22), brick);
      end.position.set(x, 31.12, z);
      group.add(end);
    }
    group.add(box(.38, 8.65, 31.8, steel, x + 8.33, 31.15, -2.5),
      box(.16, 7.56, 30.8, glass, x + 8.57, 31.68, -2.5),
      box(.34, .17, 32.12, rim, x + 8.48, 40.32, -2.5),
      box(.25, .18, 31.2, brass, x + 8.64, 31.5, -2.5));
    for (let z = -17.8; z <= 13; z += 3.85) {
      group.add(box(.27, 7.75, .31, steel, x + 8.65, 31.6, z));
    }
  }
  // 铜框、内侧暗边和玻璃逐层收窄，门前台阶搭到前庭。
  group.add(archFace(0, 1.68, 13.02, 23.5, 21.7, 14, copper, .43),
    archFace(0, 1.68, 13.46, 22.1, 20.9, 13.7, steel, .16),
    archFace(0, 1.68, 13.63, 20.3, 19.85, 13.1, door, .13),
    box(.26, 18.9, .35, copper, 0, 1.68, 13.78),
    box(19.2, .19, .34, copper, 0, 12.82, 13.78),
    box(.19, 17.75, .25, copper, -5.9, 1.68, 13.79),
    box(.19, 17.75, .25, copper, 5.9, 1.68, 13.79),
    box(23.6, 4.5, .83, copper, 0, 24.3, 13.18));
  entranceSteps(group, paving, brass, 28, 20.75, 12.85);
  const sign = panel(signTex([
    { text: '开发者工坊', font: '750 80px system-ui,"PingFang SC",sans-serif', color: '#ffe2ae' },
    { text: 'DEV WORKSHOP', font: '680 40px system-ui,sans-serif', color: '#edb778' },
  ], { w: 640, h: 176, bg: '#352422', border: '#b58453', glow: 0 }), 22.8, 4.15, 1.08);
  sign.position.set(0, 26.55, 13.66);
  const pool = lightPool('#ffc182', 8, .76);
  pool.position.set(0, .53, 23);
  pool.raycast = () => {};
  group.add(sign, pool);
  for (const side of [-1, 1]) {
    const x = side * 19;
    group.add(box(9.2, 11.9, .55, steel, x, 4, 13.15),
      box(8.4, 10.9, .24, glass, x, 4.5, 13.49),
      box(.32, 11.2, .35, steel, x, 4.35, 13.65),
      box(8.8, .32, .35, steel, x, 9.8, 13.65),
      box(51.2, .17, .29, brass, 0, 30.23, side > 0 ? 13.67 : -18.2));
    for (const pier of [12.5, 24.7]) {
      group.add(box(.74, 28.6, .8, copper, side * pier, 1.2, 13.12),
        box(.14, 27.4, .18, brass, side * pier, 1.8, 13.57));
    }
    group.add(box(.21, .17, 31.9, brass, side * 25.59, 30.23, -2.5));
    for (const z of [-13, -5, 3, 10]) {
      group.add(box(.56, 26, .34, copper, side * 25.5, 2, z),
        box(.24, 4, 4.4, glass, side * 25.57, 19, z + 2));
    }
  }

  // 双腿立在前庭两侧，离厂房正面约十四米；主架作为静态几何并入远景。
  const craneZ = 28;
  const craneMetal = facadeMaterial('#bf9462', '#8b633f', .59);
  for (const x of [-23.4, 23.4]) {
    group.add(box(4.7, 1.4, 5.6, steel, x, .32, craneZ),
      box(3.42, .75, 3.64, copper, x, 39.92, craneZ),
      box(1.22, .32, 1.06, steel, x, 43.55, craneZ),
      box(.79, .48, .7, neon('#ffe0a1', 1.7), x, 43.87, craneZ));
    const half = 1.24, rise = 4.7;
    for (const dx of [-half, half]) for (const dz of [-half, half]) {
      group.add(box(.45, 38.65, .45, craneMetal, x + dx, 1.42, craneZ + dz));
    }
    for (let bay = 0; bay < 8; bay++) for (const side of [-1, 1]) {
      const y = 1.75 + bay * rise;
      group.add(box(2.8, .34, .31, craneMetal, x, y, craneZ + side * half),
        box(.31, .34, 2.8, craneMetal, x + side * half, y, craneZ));
      const brace = box(Math.hypot(2 * half, rise), .37, .31, craneMetal,
        x, y + rise / 2 - .185, craneZ + side * half);
      brace.rotation.z = (bay % 2 ? -1 : 1) * Math.atan2(rise, 2 * half);
      group.add(brace);
    }
  }
  group.add(box(50.8, 2.95, 3.06, craneMetal, 0, 40.6, craneZ),
    box(51, .21, .22, rim, 0, 43.28, craneZ + 1.57),
    box(49.4, .46, 1.03, steel, 0, 40.14, craneZ));
  for (const side of [-1, 1]) {
    const brace = box(9, .69, 1.1, craneMetal, side * 20.1, 37.48, craneZ);
    brace.rotation.z = side * -.74;
    group.add(brace);
  }
  const trolley = new THREE.Group();
  trolley.name = '龙门吊小车';
  trolley.userData.dynamic = true;
  // 小车携绳索、吊钩和带发光芯的零件一同移动。
  const part = new THREE.Mesh(new THREE.OctahedronGeometry(1.13), neon('#ffc783', 1.23));
  part.position.set(.3, 30, craneZ);
  group.add(trolley);
  trolley.add(box(3.3, 1.36, 2.35, steel, 0, 38.84, craneZ),
    box(3.1, .17, .21, rim, 0, 39.01, craneZ + 1.22),
    box(.19, 6.09, .19, craneMetal, 0, 32.75, craneZ),
    box(.25, 1.15, .27, craneMetal, 0, 31.6, craneZ),
    box(.86, .24, .32, brass, .29, 31.59, craneZ),
    box(.22, .5, .29, brass, .62, 31.72, craneZ),
    box(.15, .56, .15, craneMetal, .3, 31.04, craneZ),
    part, box(1.73, .28, 1.73, craneMetal, .3, 29.86, craneZ));
  for (const part of trolley.children) part.raycast = () => {};

  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: -8, y: .51, z: 22, yaw: .5, stride: .34, coat: '#605565', skin: '#c39378' },
    { x: 6.4, y: .51, z: 23.8, yaw: -.7, stride: .30, coat: '#596b69', skin: '#ac805e' },
    { x: 9.1, y: 1.68, z: 15.8, yaw: 2.4, coat: '#7e6148', skin: '#c69578' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 21.5, 3), hub: new THREE.Vector3(0, 6, 20),
    update(time, { reduced } = {}) {
      if (!trolley.parent.visible) return;
      trolley.position.x = reduced ? 0 : Math.sin(time * .23) * 19;
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
