import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { batch, cube, instance, mesh, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';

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
  texture.anisotropy = 8;
  return texture;
}

export function addShopFinishes(scene) {
  const paper = surface('#e9eae3', { map: wallpaperTexture() });
  const floor = surface('#fff', { map: parquetTexture(), roughness: .65 });
  mesh(scene, new THREE.PlaneGeometry(15, 12).rotateX(-Math.PI / 2), floor, 0, -.009, 1.65);

  const back = new THREE.PlaneGeometry(15, 4.52);
  const side = new THREE.PlaneGeometry(7.7, 4.52);
  mesh(scene, back, paper, 0, 3.88, -3.425);
  mesh(scene, side, paper, 5.89, 3.88, -.2).rotation.y = -Math.PI / 2;
  mesh(scene, side, paper, -6.09, 3.88, -.2).rotation.y = Math.PI / 2;

  mesh(scene, new THREE.PlaneGeometry(12, 7.7).rotateX(Math.PI / 2), surface('#353834', { emissive: '#222521', emissiveIntensity: .55 }), -.10, 6.14, -.2);

  const panels = batch(scene, cube, surface('#fff'), 52);
  const panel = (...args) => instance(panels, panels.count, ...args);
  panel(-.1, .82, -3.48, 12.14, 1.64, .16, '#1f3730');
  for (const x of [-6.14, 5.94]) panel(x, .82, -.2, .14, 1.64, 7.7, '#1f3730');
  for (const [y, h, tint] of [[.10, .20, '#182b27'], [1.60, .15, '#29483b'], [1.49, .04, '#406051'], [.24, .035, '#2a4239']]) {
    panel(-.1, y, -3.37, 12.14, h, .13, tint);
    for (const x of [-6.05, 5.85]) panel(x, y, -.2, .13, h, 7.7, tint);
  }
  for (let i = 0; i < 17; i++) panel(-5.85 + i * .72, .87, -3.38, .043, 1.24, .09, '#304b40');
  for (let i = 0; i < 10; i++) for (const x of [-6.065, 5.865]) {
    panel(x, .87, -3.25 + i * .74, .09, 1.24, .043, '#304b40');
  }
}
