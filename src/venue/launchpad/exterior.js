import './map-copy.js';
import * as THREE from 'three';
import { box, cyl, glowTex, lightPool, neon, panel, prism, signTex, torus } from '../../world/kit.js';
import { t } from '../../world/i18n-city-common.js';
import { facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

function launchTower(group, steel, copper, gold, z) {
  const x = -28.2, width = 6.2;
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
    group.add(box(.64, 40.3, .64, steel, x + dx * width / 2, 1, z + dz * width / 2),
      box(.18, 39.7, .18, copper, x + dx * 3.48, 1.2, z + dz * 3.46));
  }
  // 固定平台和角柱保留在远景，四面重复格构在近景用一个实例批次提交。
  const workLight = neon('#ffdb9f', 1.48);
  for (const y of [1, 13.2, 25.8, 40.5]) {
    group.add(box(7.25, .74, 7.15, steel, x, y, z),
      box(7.1, .17, .19, gold, x, y + .6, z + 3.63),
      box(.19, .17, 7.06, gold, x + 3.66, y + .6, z));
    if (y > 1) group.add(box(.84, .45, .27, workLight, x + 2.65, y - .4, z + 3.52),
      box(.27, .45, .84, workLight, x + 3.56, y - .4, z + 2.58));
  }
  const bays = 9, rise = 4.2;
  const braces = new THREE.InstancedMesh(new THREE.BoxGeometry(), copper, 4 * 2 * bays);
  braces.raycast = () => {};
  const pose = new THREE.Object3D();
  let index = 0;
  for (let face = 0; face < 4; face++) {
    const quarter = face * Math.PI / 2;
    const offset = new THREE.Vector3(0, 0, width / 2).applyAxisAngle(new THREE.Vector3(0, 1, 0), quarter);
    for (let bay = 0; bay < bays; bay++) {
      for (const diagonal of [false, true]) {
        pose.position.set(x + offset.x, 2.3 + rise * (bay + (diagonal ? .5 : 0)), z + offset.z);
        pose.rotation.set(0, quarter, diagonal ? (bay % 2 ? 1 : -1) * Math.atan2(rise, width) : 0, 'YXZ');
        pose.scale.set(diagonal ? Math.hypot(width, rise) : width, diagonal ? .31 : .4, .35);
        pose.updateMatrix();
        braces.setMatrixAt(index++, pose.matrix);
      }
    }
  }
  const lattice = new THREE.Group();
  lattice.add(braces);
  group.add(lattice, box(3.2, .82, 3.2, copper, x, 41.24, z),
    box(.42, 1.25, .42, steel, x, 42.06, z),
    box(.62, .25, .62, gold, x, 43.31, z));

  const pulse = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 5.8), new THREE.MeshBasicMaterial({
    map: glowTex(), color: '#ffd39c', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  pulse.name = '发射塔光脉冲';
  pulse.position.set(x + 3.39, 5, z + 3.53);
  pulse.userData.dynamic = true;
  pulse.raycast = () => {};
  group.add(pulse);
  return pulse;
}

function rocket(group, x, z, copper, gold, steel) {
  const craft = new THREE.Group();
  craft.name = '原创火箭';
  craft.position.set(x, 3.11, z);
  // 收腰、圆腹和短圆鼻锥塑成原创轮廓，舷窗与尾翼均为无字几何。
  const ivory = facadeMaterial('#ebd1aa', '#d9ab78', .35);
  const profile = [[0, 0], [1.45, 0], [1.9, 1.1], [2.4, 3.5], [2.95, 7],
    [3.12, 11], [3, 14.75], [2.66, 17.65], [2.12, 20], [1.4, 22.05], [.65, 23.15], [0, 23.5]];
  const hull = new THREE.Mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 24), ivory);
  craft.add(hull, cyl(1.72, 1.99, .9, steel, 0, -.62, 0),
    cyl(1.58, 1.72, .34, gold, 0, -.78, 0),
    new THREE.Mesh(torus(2.91, .11, 6, 24), copper).translateY(6.55));
  for (const angle of [0, 2 * Math.PI / 3, 4 * Math.PI / 3]) {
    const fin = new THREE.Mesh(prism([[1.67, .52], [4.22, .52], [4.28, 1.66], [2.7, 6.8]], .43), copper);
    fin.rotation.y = angle;
    craft.add(fin);
  }
  const window = new THREE.Group();
  window.rotation.y = .34;
  window.add(cyl(1.31, 1.31, .35, copper, 0, 0, 3.01).rotateX(Math.PI / 2),
    cyl(1, 1, .24, neon('#83c8c3', .63), 0, .055, 3.17).rotateX(Math.PI / 2));
  window.position.y = 14.05;
  craft.add(window);
  group.add(craft);
}

export function buildLaunchpad(quality) {
  const group = new THREE.Group();
  const steel = facadeMaterial('#3b414a', '#4b3d43', .56);
  const cladding = facadeMaterial('#4d4b50', '#584647', .56);
  const copper = facadeMaterial('#91694c', '#795338', .6);
  const brass = neon('#c99860', .75), gold = neon('#ffcc8d', 1.1);
  const glass = neon('#ffc78a', .55);
  // 前坪沿右侧道路收窄，机库和发射圈仍共用一块地坪。
  group.add(box(58.2, .45, 27.35, steel, -3.85, 0, -5.675),
    box(54.95, .45, 13.05, steel, -5.475, 0, 14.525),
    box(33.2, 19.3, 24.6, cladding, 7.6, .45, -7.45),
    box(34.15, .85, 25.3, steel, 7.6, 19.75, -7.45),
    box(34.4, .23, .26, gold, 7.6, 20.09, 5.27),
    box(.22, .19, 25.3, brass, 24.82, 20.08, -7.45),
    box(21.3, 12.1, .66, copper, 7.6, .45, 4.95),
    box(19.7, 11.28, .28, glass, 7.6, .7, 5.36),
    box(20.46, .19, .21, gold, 7.6, .62, 5.59),
    box(20.46, .19, .21, gold, 7.6, 12.02, 5.59),
    box(22.7, .85, 1.95, steel, 7.6, 12.35, 5.65),
    box(22.6, .2, .23, gold, 7.6, 12.55, 6.7),
    box(20.1, 3.55, .75, copper, 7.6, 13.63, 5.17),
    box(17.5, .12, .19, neon('#85c6c1', .64), 7.6, 13.6, 5.62));
  for (let y = 1.27; y < 11.9; y += .59) {
    group.add(box(19.7, .085, .16, copper, 7.6, y, 5.57));
  }
  for (const x of [-7.15, 22.35]) {
    group.add(box(.65, 18.25, .69, steel, x, 1, 5.05),
      box(2.55, 5.42, .26, neon('#e8b984', .46), x, 6.6, 5.19));
  }
  for (const x of [-2.56, 17.76]) group.add(box(.19, 11.46, .21, gold, x, .74, 5.59));
  for (const z of [-16.2, -8.8, -1.4]) {
    group.add(box(.46, 14.25, .32, steel, 24.41, 1, z - 2.4),
      box(.26, 4.16, 4.65, neon('#e8b984', .46), 24.41, 8.6, z));
  }
  const sign = panel(signTex([{ text: () => t('cityPlace_launchpad'), color: '#ffe2ad' }],
    { w: 768, h: 142, font: '730 93px system-ui,sans-serif', bg: '#322525', border: '#af8053', glow: 0 }),
  19.5, 3.3, 1.08);
  sign.position.set(7.6, 15.42, 5.59);

  const rx = -18.4, rz = 10.6;
  group.add(sign, cyl(7.05, 7.64, 1.34, steel, rx, .45, rz, 32),
    cyl(6.96, 6.96, .26, cladding, rx, 1.79, rz, 32));
  for (const [radius, thickness, material] of [[6.28, .25, copper], [6.28, .11, gold], [6.79, .066, brass]]) {
    const ring = new THREE.Mesh(torus(radius, thickness, 8, 36).rotateX(-Math.PI / 2), material);
    ring.position.set(rx, material === copper ? 2.06 : 2.3, rz);
    group.add(ring);
  }
  const padLight = lightPool('#ffc18a', 4, .96);
  padLight.position.set(rx, 2.085, rz);
  padLight.raycast = () => {};
  const entryLight = lightPool('#ffbf84', 9, .85);
  entryLight.position.set(7.6, .47, 10.85);
  entryLight.raycast = () => {};
  group.add(padLight, entryLight, box(7.25, .69, 2.1, steel, -23.6, 10.8, 4.31));
  const pulse = launchTower(group, steel, copper, gold, 3.6);
  rocket(group, rx, rz, copper, brass, steel);
  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: 12, y: .45, z: 9.5, yaw: -.53, stride: .29, coat: '#6c5265', skin: '#b98d71' },
    { x: 16, y: .45, z: 8.6, yaw: .9, coat: '#52656c', skin: '#c89675' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 18.5, 3), hub: new THREE.Vector3(5, 3, 8),
    update(time, { reduced } = {}) {
      if (!pulse.parent.visible) return;
      pulse.position.y = reduced ? 5 : 5 + (time * 2.9 % 34);
      pulse.material.opacity = reduced ? .74 : .74 * Math.min(1, (pulse.position.y - 3) / 3, (40 - pulse.position.y) / 3);
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
