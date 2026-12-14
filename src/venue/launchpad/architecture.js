import * as THREE from 'three';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, mesh, surface } from '../market-scene.js';

export const HANGAR = { width: 33.6, back: -10.2, front: 27.8, height: 23.5 };

export function buildLaunchTower(scene, { beam, dark, amber, rail }) {
  const { width, back, front, height } = HANGAR;
  const depth = front - back, mid = (front + back) / 2;
  const steel = surface('#4f5a5d', { metalness: .32, roughness: .53 });
  const wall = surface('#3f494b', { emissive: '#394443', emissiveIntensity: .27 });
  const bronze = surface('#897057', { metalness: .41, roughness: .42 });
  const lantern = lit('#d4ad78'), marker = lit('#9bbbb5');
  const wing = dressing(scene, ({ box, panel, graphic, ground }) => {
    box(wall, 0, height / 2, back, width, height, .45);
    box(dark, 0, height, mid, width, .52, depth);
    box(wall, 0, height / 2, front, width, height, .44);
    const window = graphic(1280, 520, skyline('hangar'));
    for (const side of [-1, 1]) {
      const x = side * (width / 2 - .24);
      box(wall, x, height / 2, mid, .38, height, depth);
      for (let z = back + 3.1; z < front - 1.8; z += 5.75) {
        box(steel, x - side * .34, height / 2, z - 2.7, .70, height, .62);
        box(bronze, x - side * .63, 9.1, z - 2.7, .22, .16, .69);
        panel(window, x - side * .22, 13.40, z, 5.13, 10.25, side < 0 ? [.12, .46] : [.55, .89]).rotation.y = -side * Math.PI / 2;
        for (const y of [8.25, 11.68, 15.12, 18.55]) box(steel, x - side * .28, y, z, .19, .14, 5.29);
      }
    }
    for (const z of [-8.9, -2.6, 3.7, 10, 16.3, 22.6]) {
      box(beam, 0, height - .60, z, width - .6, .32, .44);
      box(steel, 0, height - 2.23, z, width - .6, .33, .44);
      for (let i = 0; i < 12; i++) {
        const x = (i - 5.5) * 2.72;
        box(beam, x, height - 1.42, z, 3.18, .14, .18).rotation.z = (i % 2 ? 1 : -1) * .539;
        box(i % 3 ? lantern : marker, x, height - 2.43, z, 1.66, .067, .12);
      }
    }
    for (const x of [-14.8, -6.85, 6.85, 14.8]) {
      box(steel, x, height - 2.68, mid, .44, .33, depth - .6);
      box(lantern, x, height - 2.87, mid, .086, .061, depth - 1.24);
    }
    // 后墙的竖向吸声板和暖色检修带从控制层一直延伸到屋架。
    const backing = surface('#303d3f', { emissive: '#54605a', emissiveIntensity: .18 });
    const relief = surface('#465552', { metalness: .24, roughness: .63 });
    box(backing, 3.87, 16.42, -9.73, 22.99, 7.95, .50);
    for (let bay = 0; bay < 9; bay++) {
      const x = -6.25 + bay * 2.53;
      box(dark, x, 16.49, -9.45, 2.40, 7.46, .10);
      for (let slat = 0; slat < 11; slat++) {
        box(relief, x + (slat - 5) * .201, 16.49, -9.29, .080, 7.22, .22);
      }
      box(steel, x - 1.26, 16.47, -9.15, .19, 8.11, .43);
      box(bay % 3 ? bronze : lantern, x, 19.02, -9.16, 2.10, .074, .12);
    }
    box(steel, 3.87, 12.11, -9.17, 23.4, .49, .91);
    box(amber, 3.87, 11.88, -8.70, 23.1, .077, .093);
    box(steel, 3.87, 20.72, -9.33, 23.4, .36, .60);
    box(steel, 2.06, 8.95, -5.60, 14.66, 4.28, .47);
    box(amber, 2.06, 6.79, -5.33, 14.63, .071, .115);
    box(steel, 2.06, 5.28, -5.69, 14.60, 2.90, .39);
    for (const x of [-5.05, 9.17]) {
      box(dark, x, 8.95, -5.34, .21, 4.28, .19);
      box(rail, x, 8.95, -5.22, .058, 3.70, .042);
    }
    const reflection = graphic(128, 128, lightPool, { transparent: true });
    for (const [x, z, w, d] of [[-10.1, -3.2, 7.8, 12], [3.4, -2.8, 11.6, 7.6], [5.1, 10.2, 8.7, 12.4]]) {
      ground(reflection, x, .006, z, w, d);
    }
  });
  wing.name = '机库高跨屋架';

  const x = -10.54, z = -6.45;
  const hull = surface('#b2b1a1', { metalness: .31, roughness: .36, emissive: '#95816e', emissiveIntensity: .17 });
  const heatShield = surface('#343d3e', { metalness: .23, roughness: .46 });
  const glass = surface('#36505a', { metalness: .28, roughness: .22, emissive: '#374e53', emissiveIntensity: .35 });
  const tower = dressing(scene, ({ box, cylinder }) => {
    box(dark, x, .33, z, 5.8, .66, 5.68);
    box(amber, x, .69, z, 5.68, .084, 5.52);
    for (const dx of [-2.45, 2.45]) for (const dz of [-2.30, 2.30]) {
      box(steel, x + dx, 10.93, z + dz, .32, 20.52, .34);
      box(bronze, x + dx, .92, z + dz, .82, .56, .79);
      box(lantern, x + dx, 10.97, z + dz + .18, .056, 19.74, .043);
    }
    for (let tier = 0; tier <= 6; tier++) {
      const y = 1.23 + tier * 3.255;
      for (const dx of [-2.45, 2.45]) box(beam, x + dx, y, z, .21, .19, 4.72);
      box(beam, x, y, z - 2.30, 5.04, .22, .29);
      for (const dx of [-2.45, 2.45]) box(lantern, x + dx, y + .19, z + 2.49, .20, .16, .12);
      if (tier === 6) break;
      // 前方留出观察口，交叉斜撑放在塔的背面和两侧。
      for (const direction of [-1, 1]) {
        box(steel, x, y + 1.63, z - 2.30, 5.88, .13, .16).rotation.z = direction * .586;
        for (const dx of [-2.45, 2.45]) {
          box(beam, x + dx, y + 1.63, z, .14, 5.63, .16).rotation.x = direction * .955;
        }
      }
    }
    for (const tier of [3.7, 9.21, 14.64, 20.8]) {
      box(steel, x, tier, z - 1.75, 4.58, .19, 1.26);
      box(amber, x, tier, z - 1.09, 4.49, .065, .075);
    }
    box(steel, x, 21.14, z, 5.83, .19, 5.43);
    box(lantern, x, 21.01, z + 2.53, 5.42, .065, .12);
    box(steel, x, 22.25, z - 1.53, .33, 2.15, .33);
    cylinder(bronze, x, 1.25, z, 2.95, 1.09, 2.95);
    cylinder(heatShield, x, 2.12, z, 1.59, 1.40, 1.59);
    cylinder(hull, x, 7.81, z, 2.64, 10.44, 2.64);
    for (const y of [2.67, 5.22, 10.14, 12.85]) cylinder(y === 10.14 ? heatShield : bronze, x, y, z, 2.69, .22, 2.69);
    cylinder(glass, x, 11.61, z, 2.65, .68, 2.65);
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3;
      box(bronze, x + 1.34 * Math.cos(angle), 3.92, z + 1.34 * Math.sin(angle), .75, 2.75, .22)
        .rotation.set(0, -angle, -.29, 'YXZ');
    }
  });
  tower.name = '格构发射塔';
  // 用收窄的分段曲面塑造展示火箭的整流罩。
  const nose = new THREE.LatheGeometry([[1.32, 0], [1.33, .6], [1.25, 1.82], [1.05, 2.96], [.69, 3.88], [.28, 4.65], [0, 4.88]]
    .map(([r, y]) => new THREE.Vector2(r, y)), 32);
  mesh(tower, nose, hull, x, 13.0, z);
}
