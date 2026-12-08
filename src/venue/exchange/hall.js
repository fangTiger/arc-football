import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { t } from '../../world/i18n-city.js';
import { batch, cube, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';

const gold = '#c49359';

export function buildHall(scene) {
  const frame = surface('#263944', { metalness: .52, roughness: .42 });
  const blue = surface('#385f70', { metalness: .44 });
  const brass = surface(gold, { metalness: .55, roughness: .31, emissive: '#6e3612', emissiveIntensity: .32 });
  const glow = lit('#9fdee7'), warm = lit('#ffd3a0');
  const plane = new THREE.PlaneGeometry();
  const piece = (mat, x, y, z, w, h, d) => mesh(scene, cube, mat, x, y, z, w, h, d);

  const finish = canvasTexture(1024, 1024, (ctx, w, h) => {
    const rand = rng(622);
    ctx.fillStyle = '#3a515c';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) {
      const shade = 54 + Math.floor(rand() * 18);
      ctx.fillStyle = `rgb(${shade - 7},${shade + 8},${shade + 14})`;
      ctx.fillRect(x * w / 12 + 1, y * h / 16 + 1, w / 12 - 2, h / 16 - 2);
    }
    for (let i = 0; i < 690; i++) {
      ctx.fillStyle = rand() > .5 ? '#97c2c619' : '#0a20284c';
      ctx.fillRect(rand() * w, rand() * h, 3 + rand() * 55, .3 + rand() * 1.8);
    }
    // 石材上保留幕墙与灯格栅的低频反光，避开逐帧镜面渲染。
    for (const [x, y, rx, ry, color] of [[w * .5, h * .82, 405, 190, '#73bacc70'],
      [w * .16, h * .55, 80, 193, '#4c94bf68'], [w * .88, h * .52, 90, 197, '#72becb65'],
      [w * .50, h * .42, 44, 150, '#d6a16070']]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const sheen = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      sheen.addColorStop(0, color);
      sheen.addColorStop(1, '#00000000');
      ctx.fillStyle = sheen;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }).texture;
  finish.anisotropy = 8;
  const floor = mesh(scene, plane, surface('#c2d6d6', { map: finish, roughness: .27, metalness: .36 }), 0, 0, 2, 35, 37);
  floor.rotation.x = -Math.PI / 2;
  for (const x of [-15.75, -2.55, 2.55, 15.75]) piece(brass, x, .013, 2, .038, .026, 36);
  piece(frame, 0, 7.5, -15.25, 35.2, 15, .55);
  for (const x of [-13, -9, -5, 5, 9, 13]) {
    piece(blue, x, 2.36, -14.88, 2.9, 3.5, .19);
    piece(frame, x, 2.27, -14.74, 2.69, 3.16, .1);
    piece(warm, x - 1.1, 3.96, -14.65, .42, .028, .042);
  }
  piece(frame, 0, 16.4, 1, 35.1, .44, 33);
  for (const z of [-13.1, -9.4, -5.7, -2, 1.7, 5.4, 9.1, 12.8, 16.5]) {
    piece(blue, 0, 16.05, z, 34.8, .3, .3);
    for (const x of [-10.9, 0, 10.9]) piece(glow, x, 15.88, z, 7.8, .048, .13);
  }
  for (const x of [-15.3, -5.9, 5.9, 15.3]) piece(frame, x, 16.01, 1.3, .27, .36, 31.4);

  const glassArt = canvasTexture(256, 512, (ctx, w, h) => {
    const sheen = ctx.createLinearGradient(0, 0, w * .73, h);
    sheen.addColorStop(0, '#46789ba6');
    sheen.addColorStop(.36, '#23517155');
    sheen.addColorStop(.48, '#92d5ed51');
    sheen.addColorStop(.52, '#5c9aba22');
    sheen.addColorStop(1, '#32546e63');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
  }).texture;
  const glass = new THREE.MeshBasicMaterial({ map: glassArt, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  for (const side of [-1, 1]) {
    const x = side * 17.54;
    const pane = mesh(scene, plane, glass, x, 7.75, .9, 32, 14.9);
    pane.rotation.y = side * Math.PI / 2;
    piece(frame, x, .32, .9, .38, .65, 32.5);
    for (const z of [-15, -11, -7, -3, 1, 5, 9, 13, 17]) piece(frame, x, 7.8, z, .24, 15.2, .2);
    for (const y of [3.15, 8.5, 13.8]) piece(frame, x, y, .9, .29, .095, 32.6);
    piece(warm, side * 17.25, .62, .9, .05, .075, 32.5);
  }
  addSkyline(scene);

  // 开市钟置于大屏下方的二层阳台中央，从后排可越过席位看到悬钟。
  const z = -9.68;
  piece(frame, 0, 2.45, z - .04, 12.6, .44, 3.55);
  piece(blue, 0, 2.16, z - .04, 11.65, .22, 3.26);
  for (const x of [-5.9, 5.9]) piece(frame, x, 1.08, z, .46, 2.16, 2.5);
  for (const x of [-5.8, -4, -2.3, 2.3, 4, 5.8]) piece(brass, x, 2.96, z + 1.62, .073, .56, .08);
  for (const x of [-3.95, 3.95]) piece(brass, x, 3.24, z + 1.62, 3.91, .063, .10);
  piece(frame, 1.62, 3.03, z + .23, .65, .75, .58);
  piece(brass, 1.62, 3.43, z + .23, .79, .09, .66);
  for (const x of [-.94, .94]) piece(brass, x, 3.58, z, .13, 1.82, .17);
  piece(brass, 0, 4.46, z, 2.02, .14, .19);
  const bell = new THREE.Group();
  bell.position.set(0, 4.37, z);
  scene.add(bell);
  mesh(bell, new THREE.CylinderGeometry(.16, .54, .66, 24), brass, 0, -.44, 0);
  mesh(bell, new THREE.CylinderGeometry(.54, .62, .13, 24), brass, 0, -.83, 0);
  mesh(bell, new THREE.SphereGeometry(.112, 12, 8), brass, 0, -.98, 0);
  const lip = mesh(bell, new THREE.TorusGeometry(.572, .035, 8, 32), brass, 0, -.89, 0);
  lip.rotation.x = Math.PI / 2;
  sign(scene, 3.5, .49, 0, 2.35, z + 1.77, { fill: '#17303c', ink: '#f9d9a3', border: '#a88057', size: 77 })
    .paint(() => t('exchangeBalcony'));
  piece(warm, 0, 2.12, z + 1.78, 11.9, .055, .07);

  // 中央立柱与翻牌屏框，正中留通道。
  piece(frame, 0, .95, 4.03, .64, 1.9, .7);
  piece(brass, 0, .12, 4.03, 1.14, .24, .99);
  piece(blue, 0, 2.66, 4.04, 4.63, 1.44, .4);
  piece(warm, 0, 1.91, 4.22, 4.6, .035, .055);

  return { bell, desks: addDesks(scene) };
}

function addSkyline(scene) {
  const random = rng(39498);
  const mass = batch(scene, cube, lit('#fff'), 54);
  const windows = batch(scene, cube, lit('#fff'), 2400);
  for (const side of [-1, 1]) for (let i = 0; i < 27; i++) {
    const rise = 6 + random() * 19, x = side * (26 + 17 * (i % 3) + random() * 7);
    const z = -37 + i * 3.1, w = 2.7 + random() * 3.1, d = 2.3 + random() * 3.9;
    instance(mass, mass.count, x, rise / 2 - 5, z, w, rise, d, ['#1b3246', '#233e50', '#152a40'][i % 3]);
    for (let y = -2; y < rise - 6; y += 1.32) for (const dz of [-.26, .04, .34]) {
      if (random() < .34) continue;
      const color = random() < .26 ? '#b79a67' : '#638f9f';
      instance(windows, windows.count, x - side * (w / 2 + .03), y, z + dz * d, .06, .38, Math.min(.63, d * .19), color);
    }
  }
}

function addDesks(scene) {
  const stone = surface('#344353', { roughness: .39, metalness: .36 });
  const walnut = surface('#675046', { roughness: .56 });
  const stem = surface('#273845');
  const terminal = canvasTexture(256, 144, (ctx, w, h) => {
    ctx.fillStyle = '#112d3a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3fa6a6';
    ctx.fillRect(11, 12, w - 22, 5);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 3 ? '#386a7d' : '#a78965';
      ctx.fillRect(14, 28 + i * 14, 62 + i % 3 * 15, 3);
      ctx.fillRect(155, 28 + i * 14, 86, 2);
      ctx.fillRect(118 - i * 4, 28 + i * 14, 17, 4);
    }
  }).texture;
  const count = 32;
  const desks = batch(scene, cube, stone, count);
  const tops = batch(scene, cube, walnut, count);
  const chairs = batch(scene, cube, stem, count * 2);
  const bezels = batch(scene, cube, stem, count * 2);
  const monitors = batch(scene, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: terminal }), count * 2);
  const strips = batch(scene, cube, lit('#509eab'), count);
  const anchors = [];
  for (let row = 0; row < 4; row++) for (const side of [-1, 1]) for (let j = 0; j < 4; j++) {
    const x = side * (3.95 + j * 2.97), z = -6.75 + row * 4.05 - .009 * x ** 2;
    const yaw = -x * .019;
    const i = anchors.length;
    const point = (dx, dz) => [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z - dx * Math.sin(yaw) + dz * Math.cos(yaw)];
    const place = (object, index, dx, y, dz, w, h, d) => {
      const [px, pz] = point(dx, dz);
      instance(object, index, px, y, pz, w, h, d, undefined, yaw);
    };
    place(desks, i, 0, .56, 0, 2.54, 1.11, .86);
    place(tops, i, 0, 1.13, .07, 2.73, .12, 1.34);
    place(strips, i, 0, .97, .54, 2.46, .044, .035);
    place(chairs, i * 2, 0, .52, 1.28, .63, .12, .55);
    place(chairs, i * 2 + 1, 0, .81, 1.54, .57, .57, .09);
    for (const [k, dx] of [-.57, .57].entries()) {
      place(bezels, i * 2 + k, dx, 1.5, -.18, .96, .52, .07);
      place(monitors, i * 2 + k, dx, 1.5, -.137, .89, .45, 1);
    }
    const [ax, az] = point(0, 1.13);
    anchors.push({ at: [ax, row % 2 ? .02 : .08, az], yaw: Math.PI / 2 + yaw, sitting: (row + j) % 3 !== 0 });
  }
  return anchors;
}
