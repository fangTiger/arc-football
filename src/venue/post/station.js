import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { canvasTexture } from '../scene-kit.js';
import { cube, mesh, sign, surface } from '../market-scene.js';
import { MAILBAGS as CURRENCIES } from './rules.js';

export { CURRENCIES };
export const BAG_COLORS = ['#bd8b62', '#799b8d', '#a78d6f', '#9d775a', '#9a8ca0'];
export const BAG_Z = -2.04;
export const BAG_LIP = 2.38;
export const bagX = index => -.27 + (index - (CURRENCIES.length - 1) / 2) * 1.48;

export const metal = () => surface('#414c4a', { metalness: .42, roughness: .32 });
export const brass = () => surface('#c59e5d', { metalness: .35, roughness: .36 });
const box = (root, mat, x, y, z, w, h, d) => mesh(root, cube, mat, x, y, z, w, h, d);

export function woodGrain() {
  const map = canvasTexture(512, 256, (ctx, w, h) => {
    const random = rng(79);
    ctx.fillStyle = '#9a674a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 540; i++) {
      const y = random() * h, phase = random() * 6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, y + Math.sin(x * .024 + phase) * (1 + i % 5));
      ctx.strokeStyle = i % 3 ? '#39251b28' : '#ffcf9334';
      ctx.lineWidth = .4 + random() * 2.3;
      ctx.stroke();
    }
    for (const y of [1, 65, 128, 192]) {
      ctx.fillStyle = '#3726169a'; ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = '#ddb38c7e'; ctx.fillRect(0, y + 2, w, 1);
    }
  }).texture;
  map.anisotropy = 8;
  return surface('#ceaa88', { map, roughness: .46 });
}

export function racks(scene, frame, gold, wood, { detail = 128, otherLabel, highlight = false, shadows = false }) {
  const sacks = new THREE.Group();
  scene.add(sacks);
  const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 20);
  const folds = Math.min(96, detail);
  const profile = Array.from({ length: folds + 1 }, (_, i) => {
    const p = i / folds;
    // 布料从圆底鼓起，临近袋口收窄并向内折一圈。
    const r = p < .92 ? .16 + .44 * Math.sin((p / .92) ** .59 * 2.44) : .448 - (p - .92) * .7;
    return new THREE.Vector2(r, p * 1.47);
  });
  const sackGeo = new THREE.LatheGeometry(profile, detail);
  const vertices = sackGeo.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const theta = Math.atan2(z, x);
    const pleat = Math.sin(theta * 11 + y * 4.4) * .039 + Math.sin(theta * 19 - y * 4) * .024;
    const wave = 1 + pleat * (.7 + y / 1.7) + Math.cos(theta * 3 + y * 3) * .052;
    vertices.setXYZ(i, x * wave, y, z * wave * .83);
  }
  sackGeo.computeVertexNormals();
  const rimGeo = new THREE.TorusGeometry(.443, .049, Math.min(22, detail / 2), Math.min(96, detail * 2)).rotateX(Math.PI / 2).scale(1, 1, .83);
  const cloth = canvasTexture(128, 128, (ctx, w, h) => {
    const random = rng(94);
    ctx.fillStyle = '#ddd1b3'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = '#59523b45'; ctx.fillRect(i, 0, 1, h);
      ctx.fillStyle = '#fff5'; ctx.fillRect(0, i + 1, w, 1);
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = '#4b412633'; ctx.fillRect(random() * w, random() * h, 2, 1);
    }
  }).texture;
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping;
  cloth.repeat.set(12, 7);
  cloth.anisotropy = 8;
  box(sacks, frame, -.27, BAG_LIP + .17, BAG_Z - .43, 7.55, .083, .09);
  box(sacks, frame, -.27, .36, BAG_Z, 7.55, .085, .12);
  for (let i = 0; i <= CURRENCIES.length; i++) {
    const x = bagX(i) - .74;
    box(sacks, frame, x, 1.28, BAG_Z - .42, .09, 2.52, .10);
    box(sacks, frame, x, .075, BAG_Z - .11, .15, .14, 1.12);
    mesh(sacks, cylinder, gold, x, BAG_LIP + .22, BAG_Z - .42, .13, .15, .13);
  }
  return CURRENCIES.map((currency, i) => {
    const root = new THREE.Group();
    root.position.set(bagX(i), BAG_LIP - 1.38, BAG_Z);
    sacks.add(root);
    const fabric = surface(BAG_COLORS[i], { map: cloth, bumpMap: cloth, bumpScale: .032, side: THREE.DoubleSide });
    const sack = mesh(root, sackGeo, fabric, 0, 0, 0, 1.08, 1, 1.13);
    const rim = mesh(root, rimGeo, fabric, 0, 1.38, 0, 1.14, 1, 1.18);
    sack.castShadow = rim.castShadow = sack.receiveShadow = shadows;
    mesh(root, cylinder, surface('#25201a'), 0, 1.305, 0, .91, .035, .74);
    for (const side of [-1, 1]) box(root, wood, side * .43, 1.30, -.19, .13, .41, .075);
    box(root, wood, 0, 1.48, .545, 1.15, .34, .10);
    const label = sign(root, 1.09, .29, 0, 1.48, .602, { fill: '#253b33', ink: '#fff0cb', size: 162 });
    const light = new THREE.Color('#ffe09a');
    const clothLight = new THREE.Color('#f2a94d');
    return {
      swell(size, pulse) {
        sack.scale.set(1.08 * size, 1 + pulse * .23, 1.13 * size);
      },
      light(pulse) {
        label.face.material.color.setScalar(1).lerp(light, pulse * .26).multiplyScalar(1 + pulse * .8);
        if (highlight) fabric.emissive.copy(clothLight).multiplyScalar(pulse * .18);
      },
      localize: () => label.paint(currency === 'other' ? otherLabel() : currency),
    };
  });
}

export function sortingDesk(scene, wood, green, dark, gold, deskX, deskZ) {
  box(scene, wood, deskX, .58, deskZ, 4.37, 1.15, 1.70);
  box(scene, wood, deskX, 1.18, deskZ, 4.62, .12, 1.96);
  box(scene, dark, deskX, .14, deskZ, 4.48, .17, 1.79);
  box(scene, gold, deskX, 1.095, deskZ, 4.43, .038, 1.81);
  for (const x of [-1.43, -.01, 1.41]) box(scene, green, deskX + x, .61, deskZ + .876, 1.22, .68, .073);
  for (const x of [-2.09, -.73, .71, 2.12]) box(scene, wood, deskX + x, .61, deskZ + .917, .105, .9, .12);
  return sign(scene, 1.20, .31, deskX, .63, deskZ + .933, { fill: '#243830', size: 122 });
}

export function stampPress(scene, iron, gold, warm, [x, y, z]) {
  const rounded = new THREE.CylinderGeometry(.5, .5, 1, 28);
  box(scene, iron, x + .63, y + .047, z - .16, 1.03, .10, .81);
  box(scene, iron, x + .87, y + .51, z - .34, .27, 1.02, .28);
  box(scene, iron, x + .475, y + 1.04, z - .34, 1.06, .25, .31);
  box(scene, iron, x + .035, y + 1.04, z - .16, .29, .25, .59);
  const ram = new THREE.Group();
  ram.position.set(x, y, z);
  scene.add(ram);
  mesh(ram, rounded, gold, 0, .68, .015, .13, .68, .13);
  mesh(ram, rounded, warm, 0, .37, .015, .40, .10, .40);
  mesh(ram, rounded, iron, 0, .31, .015, .365, .065, .365);
  return ram;
}

export function buildSortingStation(scene, { detail, otherLabel, deskLabel, shadows }) {
  const wood = woodGrain(), gold = brass(), frame = metal();
  const green = surface('#385349'), dark = surface('#26382f');
  const desk = new THREE.Group();
  desk.position.x = -.27;
  desk.position.z = -.12;
  desk.scale.set(2.46, 1, 1.55);
  scene.add(desk);
  const label = sortingDesk(desk, wood, green, dark, gold, 0, .72);
  label.face.scale.x *= .84;
  label.face.rotation.x = -.17;
  label.face.position.z += .015;
  label.face.material.map.anisotropy = 8;
  label.paint(deskLabel);
  const bags = racks(scene, frame, gold, wood, { detail, otherLabel, highlight: true, shadows });
  bags.forEach(bag => bag.localize());
  return { bags, gold, frame, wood, green, dark };
}

