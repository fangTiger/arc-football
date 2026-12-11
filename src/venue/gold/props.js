import { lang } from '../../world/i18n-city.js';
import * as THREE from 'three';
import { batch, cube, instance, lit, mesh, surface } from '../market-scene.js';
import { canvasTexture, localizedCanvasTexture } from '../scene-kit.js';
import { rng } from '../../render/textures.js';

export function addStoneFloor(scene) {
  const random = rng(197);
  const { texture } = canvasTexture(1024, 832, (ctx, w, h) => {
    ctx.fillStyle = '#333032';
    ctx.fillRect(0, 0, w, h);
    // 暗底上先晕开石纹，再叠少量细脉。
    for (let i = 0; i < 26; i++) {
      const y = random() * (h + 260) - 130;
      const bend = random() * 410 - 205;
      const end = y + random() * 340 - 170;
      ctx.beginPath();
      ctx.moveTo(-20, y);
      ctx.bezierCurveTo(w * .26, y + bend, w * .43, y - 158, w * .62, y - 100);
      ctx.bezierCurveTo(w * .76, y - 58, w * .82, end + bend * .35, w + 20, end);
      ctx.strokeStyle = i % 3 ? 'rgba(152,140,145,.032)' : 'rgba(15,13,16,.12)';
      ctx.lineWidth = 9 + random() * 28;
      ctx.stroke();
      ctx.strokeStyle = i % 3 ? 'rgba(177,165,168,.065)' : 'rgba(157,140,146,.115)';
      ctx.lineWidth = .8 + random() * 2.4;
      ctx.stroke();
    }
  });
  texture.anisotropy = 4;
  const stone = surface('#d4d4dc', { map: texture, metalness: .14, roughness: .31 });
  mesh(scene, new THREE.PlaneGeometry(26, 21).rotateX(-Math.PI / 2), stone, 0, -.01, 3.3);
}

function certificates(scene, brass) {
  const texture = localizedCanvasTexture(640, 480, (ctx, w, h) => {
    ctx.fillStyle = '#c8ae80';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#725032';
    ctx.lineWidth = 4;
    ctx.strokeRect(19, 19, w - 38, h - 38);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.fillStyle = '#37261b';
    ctx.textAlign = 'center';
    ctx.font = '600 66px "PingFang SC", serif';
    ctx.fillText(lang() === 'zh' ? '成色检验 999.9' : 'PURITY TEST 999.9', w / 2, 170, w - 80);
    ctx.font = '600 47px Georgia, serif';
    ctx.fillText(lang() === 'zh' ? '足金' : 'FINE GOLD', w / 2, 254);
    ctx.fillRect(184, 294, 272, 2);
    ctx.strokeStyle = '#8a352b';
    for (const radius of [48, 40]) {
      ctx.beginPath();
      ctx.arc(w / 2, 372, radius, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a352b';
    ctx.font = '600 42px "PingFang SC", serif';
    ctx.fillText(lang() === 'zh' ? '验' : '✓', w / 2, 387);
  });
  const paper = batch(scene, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture }), 2);
  const frames = batch(scene, cube, brass, 4);
  const shades = batch(scene, new THREE.CylinderGeometry(.38, .5, 1, 18), brass, 2);
  const bulbs = batch(scene, new THREE.SphereGeometry(.5, 12, 8), lit('#efbd78'), 2);
  for (const [i, x] of [-8.35, 8.35].entries()) { // 左右对称，左侧避开挂钟。
    instance(frames, i * 2, x, 4.54, -6, 2.82, 1.9, .19);
    instance(paper, i, x, 4.54, -5.899, 2.63, 1.72);
    instance(frames, i * 2 + 1, x, 3.39, -5.99, .17, .37, .43);
    instance(shades, i, x, 3.44, -5.72, .7, .26, .7);
    instance(bulbs, i, x, 3.29, -5.72, .39, .1, .39);
  }
}

function counterDetails(scene, brass, velvet) {
  const rails = batch(scene, cube, brass, 9);
  for (const [i, [x, z, width]] of [[-7.7, 1.9, 4.75], [0, 1.7, 5.6], [7.7, 1.9, 4.75]].entries()) {
    instance(rails, i * 3, x, 1.02, z + 1.021, width - .36, .065, .08);
    for (const [j, side] of [-1, 1].entries()) {
      instance(rails, i * 3 + 1 + j, x + side * (width / 2 - .44), 1.02, z + .942, .09, .09, .19);
    }
  }
  const strips = batch(scene, cube, lit('#d89a54'), 6);
  const trays = batch(scene, cube, velvet, 10);
  for (const [i, x] of [-7.7, 7.7].entries()) {
    instance(strips, i * 3, x, 2.302, 2.71, 4.57, .027, .042);
    for (const [j, side] of [-1, 1].entries()) {
      instance(strips, i * 3 + 1 + j, x + side * 2.31, 2.302, 1.9, .04, .027, 1.62);
      instance(trays, i * 5 + 1 + j, x + side * 2.15, 1.377, 1.9, .073, .071, 1.48);
      instance(trays, i * 5 + 3 + j, x, 1.377, 1.9 + side * .74, 4.37, .071, .065);
    }
    instance(trays, i * 5, x, 1.354, 1.9, 4.37, .018, 1.48);
  }

  const loupe = new THREE.Group();
  loupe.position.set(-1.64, 1.40, 1.19);
  loupe.rotation.y = -.57;
  scene.add(loupe);
  mesh(loupe, new THREE.TorusGeometry(.207, .029, 8, 30).rotateX(-Math.PI / 2), brass, 0, 0, 0);
  mesh(loupe, new THREE.CylinderGeometry(.043, .056, .33, 12).rotateZ(Math.PI / 2), brass, -.384, 0, 0);
  const lens = new THREE.MeshPhysicalMaterial({ color: '#a7d6cd', transparent: true, opacity: .23, depthWrite: false,
    roughness: .1, metalness: .46 });
  mesh(loupe, new THREE.CircleGeometry(.185, 28).rotateX(-Math.PI / 2), lens, 0, 0, 0);

  const ledger = new THREE.Group();
  ledger.position.set(1.61, 1.374, 1.26);
  ledger.rotation.y = -.19;
  scene.add(ledger);
  mesh(ledger, cube, surface('#432924'), 0, 0, 0, 1.13, .045, .66);
  const { texture } = canvasTexture(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#c8ad81';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#866444';
    ctx.lineWidth = 2;
    for (let y = 47; y < h - 22; y += 28) {
      for (const x of [22, w / 2 + 22]) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w / 2 - 45, y);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#6e4230';
    ctx.fillRect(w / 2 - 2, 0, 4, h);
  });
  const leaves = surface('#e7d4b8', { map: texture, roughness: .9 });
  mesh(ledger, cube, leaves, 0, .044, 0, 1.07, .052, .61);
}

function entrance(scene, brass, velvet) {
  const posts = batch(scene, new THREE.CylinderGeometry(1, 1, 1, 16), brass, 12);
  const finials = batch(scene, new THREE.SphereGeometry(1, 12, 8), brass, 4);
  const length = 1.53;
  // 下垂的丝绒绳用十段短圆柱沿二次贝塞尔曲线排出。不用 TubeGeometry 和曲线类，
  // 因为 three 整体打在首包里，场所里新用到的几何类也会被带进首包。
  const segments = 10;
  const ropes = batch(scene, new THREE.CylinderGeometry(1, 1, 1, 8), velvet, segments * 2);
  const bend = u => [(u - .5) * length, .96 * (1 - u) ** 2 + .46 * 2 * (1 - u) * u + .96 * u * u];
  for (const [i, side] of [-1, 1].entries()) {
    const x = side * 4.85, z = 6.35;
    for (let k = 0; k < segments; k++) {
      const [x0, y0] = bend(k / segments), [x1, y1] = bend((k + 1) / segments);
      const span = Math.hypot(x1 - x0, y1 - y0);
      // 圆柱沿 y 轴，绕 z 轴转到线段方向；两端略加长，避免分段处露缝。
      instance(ropes, i * segments + k, x + (x0 + x1) / 2, (y0 + y1) / 2, z, .038, span + .02, .038,
        undefined, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2);
    }
    for (const [j, end] of [-1, 1].entries()) {
      const n = i * 2 + j, px = x + end * length / 2;
      instance(posts, n * 3, px, .039, z, .183, .095, .183);
      instance(posts, n * 3 + 1, px, .525, z, .041, .91, .041);
      instance(posts, n * 3 + 2, px, .934, z, .079, .089, .079);
      instance(finials, n, px, 1.02, z, .085, .085, .085);
    }
  }
}

function corners(scene, black, brass) {
  const camera = new THREE.Group();
  camera.position.set(-7.23, 7.81, -5.73);
  camera.rotation.y = .58;
  scene.add(camera);
  mesh(camera, cube, brass, 0, .18, -.08, .21, .33, .22);
  const housing = new THREE.Group();
  housing.rotation.x = .39;
  camera.add(housing);
  mesh(housing, cube, surface('#9a8b77'), 0, 0, 0, .4, .29, .54);
  mesh(housing, cube, black, 0, -.014, .28, .31, .22, .048);
  mesh(housing, new THREE.CircleGeometry(.077, 16), surface('#526166', { roughness: .16, metalness: .58 }), 0, -.024, .309);

  const pots = batch(scene, new THREE.CylinderGeometry(.5, .35, 1, 16), surface('#594134'), 2);
  const rims = batch(scene, new THREE.CylinderGeometry(.5, .5, 1, 16), brass, 2);
  const soil = batch(scene, new THREE.CircleGeometry(.5, 16).rotateX(-Math.PI / 2), surface('#261f1b'), 2);
  const leaf = new THREE.SphereGeometry(.5, 8, 5).translate(0, .5, 0);
  const foliage = batch(scene, leaf, surface('#fff', { roughness: .72 }), 28);
  for (const [i, x] of [-10.25, 10.25].entries()) {
    const z = -4.55;
    instance(pots, i, x, .35, z, .9, .72, .9);
    instance(rims, i, x, .70, z, .95, .08, .95);
    instance(soil, i, x, .742, z, .84, 1, .84);
    for (let j = 0; j < 14; j++) {
      const angle = j * 2.4;
      instance(foliage, i * 14 + j, x + .075 * Math.cos(angle), .73, z + .075 * Math.sin(angle),
        .064, .83 + j % 5 * .24, .31 + j % 3 * .04, ['#34482b', '#4d6035', '#61763c'][j % 3],
        angle, .22 + j % 5 * .16);
    }
  }
}

export function addGoldProps(scene, { brass, velvet, black }) {
  certificates(scene, brass);
  counterDetails(scene, brass, velvet);
  entrance(scene, brass, velvet);
  corners(scene, black, brass);
}
