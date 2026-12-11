import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { dressing } from '../interior-dressing.js';
import { cube, lit, mesh, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';

const HALF_WIDTH = 12.1, BACK = -4.60, FRONT = 11.20, CEILING = 7.85;

function wallpaperTexture() {
  const random = rng(74);
  const { texture } = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#424b47';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x++) {
      ctx.fillStyle = random() < .5 ? '#a2aa9213' : '#171a1822';
      ctx.fillRect(x, 0, 1, h);
    }
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = '#93978730';
      ctx.fillRect(x + 2, 0, 1, h);
      ctx.fillStyle = '#2228263d';
      ctx.fillRect(x + 20, 0, 2, h);
      for (let y = 0; y < h; y += 16) {
        ctx.fillRect(x + 12, y + x % 3 * 4, 2, 6);
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = 3;
  texture.anisotropy = 4;
  return texture;
}

function parquetTexture() {
  const random = rng(218);
  const { texture } = canvasTexture(1024, 832, (ctx, w, h) => {
    const width = 16, length = width * 5;
    const palette = ['#403831', '#453c34', '#4b4139', '#50453b', '#55483e'];
    ctx.fillStyle = '#282421';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(Math.PI / 4);
    function plank(x, y, vertical) {
      ctx.save();
      ctx.translate(x, y);
      if (vertical) {
        ctx.translate(width, 0);
        ctx.rotate(Math.PI / 2);
      }
      ctx.fillStyle = palette[Math.floor(random() * palette.length)];
      ctx.fillRect(.7, .7, length - 1.4, width - 1.4);
      ctx.fillStyle = '#b6a18524';
      ctx.fillRect(1, 1, length - 2, 1);
      for (let i = 0; i < 6; i++) {
        const grain = 2 + random() * (width - 4);
        ctx.strokeStyle = i % 2 ? '#b6a18523' : '#25201e43';
        ctx.lineWidth = .55;
        ctx.beginPath();
        ctx.moveTo(2, grain);
        ctx.bezierCurveTo(length * .32, grain - 2, length * .64, grain + 2, length - 2, grain);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 由一横一竖的木条沿对角线逐格错开，拼成人字纹。
    for (let i = -44; i <= 44; i++) for (let j = -10; j <= 10; j++) {
      const x = i * width + j * 2 * length, y = i * width;
      plank(x, y, false);
      plank(x + length, y - length + width, true);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.62, 1.32);
  texture.anisotropy = 8;
  return texture;
}

export function addShopFinishes(scene) {
  const paper = surface('#e9eae3', { map: wallpaperTexture() });
  const floor = surface('#fff', { map: parquetTexture(), roughness: .65 });
  const centerZ = (BACK + FRONT) / 2, depth = FRONT - BACK;
  mesh(scene, new THREE.PlaneGeometry(2 * HALF_WIDTH, depth).rotateX(-Math.PI / 2), floor, 0, -.009, centerZ);

  dressing(scene, ({ box, panel }) => {
    const ceiling = surface('#3a3b33', { emissive: '#221e19', emissiveIntensity: .55 });
    const timber = surface('#514337'), joist = surface('#6d5640'), bronze = surface('#796043', { metalness: .32 });
    const green = surface('#294239'), raised = surface('#365247'), edge = surface('#476357');
    const light = lit('#d8a472');
    const upperHeight = CEILING - 1.40, upperY = 1.40 + upperHeight / 2;
    panel(paper, 0, upperY, BACK, HALF_WIDTH * 2, upperHeight);
    for (const side of [-1, 1]) {
      panel(paper, side * HALF_WIDTH, upperY, centerZ, depth, upperHeight).rotation.y = -side * Math.PI / 2;
      box(green, side * (HALF_WIDTH - .08), .76, centerZ, .16, 1.52, depth);
      box(edge, side * (HALF_WIDTH - .16), 1.49, centerZ, .10, .12, depth);
      box(timber, side * (HALF_WIDTH - .12), .11, centerZ, .17, .20, depth);
      for (let z = BACK + .50; z < FRONT; z += 1.02) {
        box(raised, side * (HALF_WIDTH - .17), .77, z, .08, 1.05, .85);
      }
    }
    box(green, 0, .76, BACK + .08, HALF_WIDTH * 2, 1.52, .16);
    box(edge, 0, 1.49, BACK + .16, HALF_WIDTH * 2, .12, .10);
    box(timber, 0, .11, BACK + .12, HALF_WIDTH * 2, .20, .17);
    for (let x = -HALF_WIDTH + .53; x < HALF_WIDTH; x += 1.05) {
      box(raised, x, .77, BACK + .17, .87, 1.05, .08);
    }
    // 后墙木柱划分修配、数据墙和橱窗三个开间。
    for (const x of [-11.75, -5.92, 6.30, 11.75]) {
      box(timber, x, CEILING / 2, BACK + .27, .30, CEILING, .58);
      box(joist, x, 1.19, BACK + .54, .41, 2.38, .14);
      box(bronze, x, 5.94, BACK + .569, .35, .042, .046);
    }
    box(ceiling, 0, CEILING + .16, centerZ, HALF_WIDTH * 2, .32, depth);
    for (const z of [-4.2, -.8, 2.6, 6, 9.4]) {
      box(timber, 0, CEILING - .19, z, HALF_WIDTH * 2, .42, .40);
      box(joist, 0, CEILING - .405, z, HALF_WIDTH * 2, .085, .54);
    }
    for (const x of [-10.75, -5.9, 0, 6.3, 10.75]) {
      box(timber, x, CEILING - .23, centerZ, .23, .30, depth);
      box(bronze, x, CEILING - .40, centerZ, .35, .075, depth);
    }
    box(light, 0, CEILING - .81, BACK + .45, HALF_WIDTH * 2 - 1.4, .055, .10);
    box(timber, 0, CEILING - .63, BACK + .37, HALF_WIDTH * 2, .34, .38);
  });
}
