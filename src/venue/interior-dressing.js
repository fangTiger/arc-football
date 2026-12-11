// 室内静态陈设共用几何与贴图工具，所有渲染资源由场所场景持有。
import * as THREE from 'three';
import { rng } from '../render/textures.js';
import { bake } from '../world/static-batch.js';
import { lang } from '../world/i18n-city.js';
import { cube, mesh, sign } from './market-scene.js';
import { canvasTexture, localizedCanvasTexture } from './scene-kit.js';

const noPick = () => {};

export function dressing(scene, build) {
  const set = new THREE.Group();
  const plane = new THREE.PlaneGeometry();
  const drum = new THREE.CylinderGeometry(.5, .5, 1, 12);
  const shade = new THREE.CylinderGeometry(.24, .5, 1, 12);
  const bulb = new THREE.SphereGeometry(.5, 10, 6);
  const box = (material, ...args) => mesh(set, cube, material, ...args);
  const cylinder = (material, ...args) => mesh(set, drum, material, ...args);
  const sphere = (material, ...args) => mesh(set, bulb, material, ...args);
  const originals = new Set([plane, drum, shade, bulb]);
  const panel = (material, x, y, z, w, h, portion) => {
    if (!portion) return mesh(set, plane, material, x, y, z, w, h);
    const window = plane.clone();
    const uv = window.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, THREE.MathUtils.lerp(portion[0], portion[1], uv.getX(i)));
    originals.add(window);
    return mesh(set, window, material, x, y, z, w, h);
  };
  const graphic = (width, height, paint, { floor = false, transparent = false, localized = false } = {}) => {
    const texture = localized ? localizedCanvasTexture(width, height, paint) : canvasTexture(width, height, paint).texture;
    texture.anisotropy = 8;
    return floor
      ? new THREE.MeshStandardMaterial({ map: texture, roughness: .87 })
      : new THREE.MeshBasicMaterial({ map: texture, transparent, depthWrite: !transparent });
  };
  const label = (w, h, x, y, z, zh, en, fill = '#292c29', ink = '#ffe0ae') => {
    const plaque = sign(set, w, h, x, y, z, { aspectCorrect: true, fill, ink, border: '#a18a68', size: 136 });
    plaque.face.userData.sign = true;
    plaque.paint(() => lang() === 'zh' ? zh : en);
    return plaque.face;
  };
  const pendant = (frame, light, x, y, z, top, size = 1) => {
    cylinder(frame, x, (top + y) / 2, z, .075, top - y, .075);
    cylinder(frame, x, top, z, .40, .09, .40);
    mesh(set, shade, frame, x, y, z, size, .34 * size, size);
    cylinder(light, x, y - .164 * size, z, .88 * size, .067 * size, .88 * size);
    sphere(light, x, y - .18 * size, z, .57 * size, .21 * size, .57 * size);
  };
  const ground = (material, x, y, z, w, d) => {
    const face = panel(material, x, y, z, w, d);
    face.rotation.x = -Math.PI / 2;
    return face;
  };
  build({ box, cylinder, sphere, panel, graphic, label, pendant, ground });
  bake(set);
  const retained = new Set();
  set.traverse(object => {
    object.raycast = noPick;
    if (object.geometry) retained.add(object.geometry);
  });
  for (const geometry of originals) {
    if (!retained.has(geometry)) geometry.dispose();
  }
  scene.add(set);
  return set;
}

export function skyline(district) {
  return (ctx, w, h) => {
    const random = rng({ hangar: 16, harbor: 88, finance: 376, civic: 91, market: 149 }[district]);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#101c34');
    sky.addColorStop(.69, district === 'civic' ? '#564350' : '#34506a');
    sky.addColorStop(1, '#233540');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) {
      ctx.fillStyle = i % 7 ? '#cfdded57' : '#fff1ccbb';
      ctx.fillRect(random() * w, random() * h * .59, i % 7 ? 1.3 : 2.8, 1.4);
    }
    const moonX = w * .22, moonY = h * .25;
    const halo = ctx.createRadialGradient(moonX, moonY, 2, moonX, moonY, h * .17);
    halo.addColorStop(0, '#ffdc9c77');
    halo.addColorStop(1, '#ffdc9c00');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(moonX, moonY, h * .043, 0, Math.PI * 2);
    ctx.fillStyle = '#e8d6b2';
    ctx.fill();
    for (let layer = 0; layer < 3; layer++) {
      const base = h * (.73 + layer * .092);
      for (let x = -12; x < w; ) {
        const width = 16 + random() * (district === 'harbor' ? 68 : 38);
        const height = h * (.06 + random() * (district === 'finance' ? .68 : .36)) * (layer + 1) / 3;
        const y = base - height;
        ctx.fillStyle = ['#2b4056', '#233446', '#152638'][layer];
        ctx.fillRect(x, y, width, height);
        ctx.fillRect(x + width * .2, y - 5, width * .6, 5);
        if (district === 'finance' && height > h * .32) {
          ctx.fillRect(x + width * .47, y - 24, 2, 24);
          ctx.fillStyle = '#d17d79';
          ctx.fillRect(x + width * .47, y - 25, 3, 3);
        }
        for (let wx = x + 5; wx < x + width - 4; wx += 8) for (let wy = y + 7; wy < base - 5; wy += 9) {
          if (random() < .44) {
            ctx.fillStyle = random() < .55 ? '#e3ae71b0' : '#79b9cb8c';
            ctx.fillRect(wx, wy, 3.2, 3.7);
          }
        }
        x += width + 3 + random() * 12;
      }
    }
    if (district === 'harbor') {
      for (const x of [w * .36, w * .67, w * .86]) {
        ctx.strokeStyle = '#152437';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x, h * .85);
        ctx.lineTo(x, h * .27);
        ctx.lineTo(x - 77, h * .47);
        ctx.lineTo(x + 49, h * .47);
        ctx.lineTo(x, h * .27);
        ctx.stroke();
      }
    }
    if (district === 'civic') {
      const x = w * .63;
      ctx.fillStyle = '#172838';
      ctx.fillRect(x - 52, h * .66, 104, h * .26);
      ctx.beginPath();
      ctx.ellipse(x, h * .66, 33, h * .21, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(x - 2, h * .39, 4, h * .12);
      for (let i = -4; i <= 4; i++) {
        ctx.fillStyle = '#dbad786c';
        ctx.fillRect(x + i * 11 - 2, h * .71, 4, h * .14);
      }
    }
    ctx.fillStyle = '#172a3a';
    ctx.fillRect(0, h * .914, w, h * .086);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 4 ? '#88a9b131' : '#d6a87757';
      ctx.fillRect(random() * w, h * (.92 + random() * .075), 3 + random() * 24, 1.4);
    }
  };
}

export function lightPool(ctx, w, h) {
  const falloff = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  falloff.addColorStop(0, '#ffd69d75');
  falloff.addColorStop(.4, '#ffc3893a');
  falloff.addColorStop(1, '#ffc38900');
  ctx.fillStyle = falloff;
  ctx.fillRect(0, 0, w, h);
}
