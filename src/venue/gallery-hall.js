import * as THREE from 'three';
import { bake } from '../world/static-batch.js';
import { batch, cube, instance, lit, mesh, surface } from './market-scene.js';

// 上层结构独立于原有工作区，柜台、数据牌和拾取代理沿用各场所的锚点。
export function furnishGalleryHall(scene, { width, back, front, height, gallery, trim, walls, wood, warm, lampZ, lampX = 0 }) {
  const half = width / 2, length = front - back, middle = (front + back) / 2;
  const stone = surface('#aa9280', { roughness: .56, emissive: '#735640', emissiveIntensity: .31 });
  const night = surface('#233136', { roughness: .44, emissive: '#52696b', emissiveIntensity: .36 });
  const panes = surface('#826748', { roughness: .28, metalness: .24, emissive: '#ae7e4c', emissiveIntensity: .42 });
  const rail = surface('#443326', { roughness: .54, metalness: .44 });
  const pieces = new Map();
  const box = (material, ...pose) => {
    if (!pieces.has(material)) pieces.set(material, []);
    pieces.get(material).push(pose);
  };
  box(walls, 0, (height + gallery) / 2, back, width, height - gallery, .45);
  box(wood, 0, height + .22, middle, width, .44, length);
  const openings = new THREE.Group();
  scene.add(openings);
  const arch = new THREE.TorusGeometry(1, .065, 8, 24, Math.PI);
  const fan = new THREE.CircleGeometry(1, 24, 0, Math.PI);
  const bays = Math.floor(length / 5.5);
  const spacing = length / bays;
  for (const side of [-1, 1]) {
    const x = side * (half - .25);
    const edge = side * (half - 2.54);
    box(walls, x, height / 2, middle, .46, height, length);
    box(wood, x - side, gallery, middle, 2.44, .57, length);
    box(trim, edge, gallery - .21, middle, .14, .10, length);
    box(warm, edge + side * .07, gallery - .43, middle, .08, .055, length);
    box(rail, edge, gallery + 1.31, middle, .12, .13, length);
    box(trim, edge, gallery + 1.40, middle, .13, .055, length);
    box(rail, edge, gallery + .35, middle, .11, .077, length);
    for (let i = 0; i <= Math.floor(length / .64); i++) {
      const z = back + i * .64;
      box(rail, edge, gallery + .83, z, .071, 1.01, .075);
      if (i % 4 === 0) box(trim, edge, gallery + .80, z, .12, .91, .065, undefined, 0, .13);
    }
    for (let i = 0; i < bays; i++) {
      const z = back + (i + .5) * spacing;
      const columnZ = z - spacing / 2 + .46;
      box(stone, edge + side * .14, gallery * .49, columnZ, .64, gallery * .95, .74);
      box(trim, edge + side * .14, gallery - .73, columnZ, .83, .18, .87);
      box(wood, edge + side * .15, .34, columnZ, .87, .68, .91);
      const recess = new THREE.Group();
      recess.position.set(x - side * .25, gallery + 1.46, z);
      recess.rotation.y = -side * Math.PI / 2;
      openings.add(recess);
      mesh(recess, cube, night, 0, 1.75, 0, 2.74, 3.5, .13);
      mesh(recess, fan, night, 0, 3.5, .063, 1.38, 1.55);
      mesh(recess, arch, trim, 0, 3.5, .14, 1.45, 1.60);
      for (const dx of [-1.45, 1.45]) mesh(recess, cube, trim, dx, 1.76, .11, .104, 3.51, .15);
      for (const dx of [-.77, 0, .77]) mesh(recess, cube, panes, dx, 1.65, .084, .58, 2.94, .10);
      for (const y of [.35, 1.55, 2.75]) mesh(recess, cube, rail, 0, y, .17, 2.76, .086, .09);
    }
  }

  box(wood, 0, gallery, back + .83, width, .51, 1.9);
  box(trim, 0, gallery - .22, back + 1.76, width, .094, .19);
  box(rail, 0, gallery + 1.30, back + 1.76, width - 1.02, .12, .13);
  for (let x = -half + .65; x < half - .6; x += .64) box(rail, x, gallery + .80, back + 1.76, .084, 1.04, .084);
  for (const x of [-.33 * width, -.20 * width, .20 * width, .33 * width]) {
    const y = (gallery + height) / 2 + .40;
    box(wood, x, y, back + .28, width * .097, 4.8, .21);
    box(stone, x, y, back + .41, width * .078, 4.55, .105);
    box(panes, x, y + .23, back + .48, width * .059, 3.67, .05);
    for (const dy of [-1.05, .08, 1.22]) box(trim, x, y + dy, back + .55, width * .064, .077, .036);
    box(trim, x, y, back + .56, .065, 4.2, .04);
  }

  // 藻井由三跨内收框和窄暖光带组成，吊灯在开阔的中轴下悬挂。
  const bayWidth = (width - 1.5) / 3;
  for (let i = 0; i < bays; i++) {
    const z = back + (i + .5) * spacing;
    for (const x of [-bayWidth, 0, bayWidth]) {
      box(walls, x, height - .02, z, bayWidth - .41, .16, spacing - .37);
      for (const side of [-1, 1]) {
        box(wood, x + side * (bayWidth / 2 - .20), height - .37, z, .47, .54, spacing);
        box(wood, x, height - .37, z + side * (spacing / 2 - .20), bayWidth, .54, .47);
        box(trim, x + side * (bayWidth / 2 - .55), height - .27, z, .16, .19, spacing - .58);
        box(trim, x, height - .27, z + side * (spacing / 2 - .50), bayWidth - .80, .19, .16);
        box(warm, x + side * (bayWidth / 2 - .69), height - .18, z, .048, .05, spacing - 1.07);
        box(warm, x, height - .18, z + side * (spacing / 2 - .65), bayWidth - 1.2, .05, .048);
      }
    }
  }

  for (const [material, poses] of pieces) {
    const object = batch(scene, cube, material, poses.length);
    poses.forEach((pose, i) => instance(object, i, ...pose));
  }

  bake(openings);
  arch.dispose();
  fan.dispose();

  const tierShapes = [1, .72, .43].map(radius => new THREE.TorusGeometry(radius, .037, 8, 40).rotateX(-Math.PI / 2));
  const stem = new THREE.CylinderGeometry(1, 1, 1, 12);
  const faceted = new THREE.SphereGeometry(1, 6, 4);
  const crystal = surface('#ffe3b7', { metalness: .32, roughness: .22, emissive: '#cb9564', emissiveIntensity: .58 });
  const jewel = batch(scene, faceted, crystal, lampZ.length * 84);
  const shining = batch(scene, faceted, lit('#fbd8a1'), lampZ.length * 32);
  for (const z of lampZ) {
    const y = height - 2.5, radius = Math.min(2.55, width * .083);
    mesh(scene, stem, trim, lampX, height - .93, z, .075, 1.85, .075);
    mesh(scene, stem, stone, lampX, height - .14, z, .62, .24, .62);
    mesh(scene, stem, trim, lampX, y - .20, z, .077, 3.12, .077);
    tierShapes.forEach((geometry, tier) => {
      const r = radius * [1, .72, .43][tier], altitude = y - tier * .76;
      mesh(scene, geometry, trim, lampX, altitude, z, radius, 1.7, radius);
      const count = 32 - tier * 8;
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count, x = lampX + Math.cos(angle) * r, dz = Math.sin(angle) * r;
        instance(jewel, jewel.count, x, altitude - .32, z + dz, .11, .27 + .12 * (i % 2), .11);
        if (i % 3 === 0) instance(shining, shining.count, x, altitude + .17, z + dz, .064, .15, .064);
      }
    });
  }
}
