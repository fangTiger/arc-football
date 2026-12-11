import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { t } from '../../world/i18n-city.js';
import { batch, cube, instance, lit, mesh, sign, surface } from '../market-scene.js';
import { dressExchange } from './props.js';
import { canvasTexture } from '../scene-kit.js';

const gold = '#c49359';
export const bellSpot = [0, 4.18, -5.07];

export function buildHall(scene) {
  const frame = surface('#39474b', { metalness: .23, roughness: .58, emissive: '#374751', emissiveIntensity: .52 });
  const blue = surface('#43616a', { metalness: .37, emissive: '#223e49', emissiveIntensity: .38 });
  const brass = surface(gold, { metalness: .42, roughness: .36, emissive: '#986035', emissiveIntensity: .36 });
  const glow = lit('#9fdee7'), warm = lit('#ffd3a0');
  const plane = new THREE.PlaneGeometry();
  const piece = (mat, x, y, z, w, h, d) => mesh(scene, cube, mat, x, y, z, w, h, d);

  const finish = canvasTexture(1024, 1024, (ctx, w, h) => {
    const rand = rng(622);
    ctx.fillStyle = '#212c33';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) {
      const shade = 36 + Math.floor(rand() * 13);
      ctx.fillStyle = `rgb(${shade - 4},${shade + 4},${shade + 8})`;
      ctx.fillRect(x * w / 12 + 1, y * h / 16 + 1, w / 12 - 2, h / 16 - 2);
    }
    for (let i = 0; i < 690; i++) {
      ctx.fillStyle = rand() > .5 ? '#97c2c619' : '#0a20284c';
      ctx.fillRect(rand() * w, rand() * h, 3 + rand() * 55, .3 + rand() * 1.8);
    }
    // 中轴拼花与两侧边带共用石材贴图，保留地面接缝。
    for (const x of [w * .429, w * .571]) {
      ctx.fillStyle = '#a9895b84';
      ctx.fillRect(x - 3, 0, 6, h);
      ctx.fillRect(x + 8, 0, 1, h);
    }
    for (let y = 90; y < h; y += 120) {
      ctx.save();
      ctx.translate(w / 2, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#222e34';
      ctx.fillRect(-24, -24, 48, 48);
      ctx.strokeStyle = '#b3916289';
      ctx.lineWidth = 2;
      ctx.strokeRect(-24, -24, 48, 48);
      ctx.strokeRect(-17, -17, 34, 34);
      ctx.restore();
    }
    // 石材保留暖色顶灯的软光，三面 LED 倒影由屏幕几何重用。
    for (const [x, y, rx, ry, color] of [[w * .5, h * .82, 405, 190, '#73bacc24'],
      [w * .16, h * .55, 80, 193, '#4c94bf32'], [w * .88, h * .52, 90, 197, '#72becb31'],
      [w * .50, h * .42, 44, 150, '#d6a16067']]) {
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
  const floor = mesh(scene, plane, surface('#c2d6d6', { map: finish, roughness: .2, metalness: .39, transparent: true, opacity: .83 }), 0, 0, 2, 37, 39);
  floor.rotation.x = -Math.PI / 2;
  for (const x of [-15.75, -2.55, 2.55, 15.75]) piece(brass, x, .013, 2, .038, .026, 36);
  piece(frame, 0, 7.5, -17.38, 37.2, 15, .4);
  for (const x of [-13, -9, -5, 5, 9, 13]) {
    piece(blue, x, 2.36, -16.65, 2.9, 3.5, .19);
    piece(frame, x, 2.27, -16.54, 2.69, 3.16, .1);
    piece(warm, x - 1.1, 3.96, -16.45, .42, .028, .042);
  }
  piece(frame, 0, 16.43, 1, 37.2, .44, 36);
  for (const [radius, tint, stretch] of [[14.8, warm, .93], [14.35, brass, .93], [11.3, warm, .9], [7.3, glow, .85]]) {
    const recess = mesh(scene, new THREE.TorusGeometry(radius, .18, 6, 84), frame, 0, 15.98, .3, 1, stretch, 1);
    recess.rotation.x = Math.PI / 2;
    const rim = mesh(scene, new THREE.TorusGeometry(radius, .055, 6, 84), tint, 0, 15.79, .3, 1, stretch, 1);
    rim.rotation.x = Math.PI / 2;
  }
  for (const x of [-17.45, 17.45]) {
    piece(brass, x, 16, .1, .15, .16, 33.2);
    for (let z = -12; z < 17; z += 4) piece(warm, x, 15.88, z, 1.97, .07, .11);
  }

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
  const glass = new THREE.MeshBasicMaterial({ map: glassArt, transparent: true, opacity: .52, side: THREE.DoubleSide, depthWrite: false });
  for (const side of [-1, 1]) {
    const x = side * 18.35;
    const pane = mesh(scene, plane, glass, x, 7.75, .9, 32, 14.9);
    pane.rotation.y = side * Math.PI / 2;
    piece(frame, x, .32, .9, .38, .65, 32.5);
    for (const z of [-15, -11, -7, -3, 1, 5, 9, 13, 17]) piece(frame, x, 7.8, z, .24, 15.2, .2);
    for (const y of [3.15, 8.5, 13.8]) piece(frame, x, y, .9, .29, .095, 32.6);
    piece(warm, side * 17.25, .62, .9, .05, .075, 32.5);
  }

  // 居中设置两级演播台，钟架、成交额翻牌与两根工作台共用中轴。
  const z = -4.76;
  const step = new THREE.CylinderGeometry(1, 1, 1, 64);
  mesh(scene, step, frame, 0, .23, z, 6.05, .46, 3.42);
  mesh(scene, step, brass, 0, .48, z, 5.91, .10, 3.33);
  mesh(scene, step, blue, 0, .69, z, 5.56, .39, 3.05);
  mesh(scene, step, frame, 0, .94, z, 5.45, .13, 2.99);

  piece(frame, 0, 1.55, -1.75, 6.15, 1.78, .52);
  piece(brass, 0, 2.5, -1.78, 6.42, .18, .65);
  piece(warm, 0, .72, -1.44, 6.04, .045, .065);
  for (const side of [-1, 1]) {
    const x = side * 3.6;
    piece(frame, x, 1.36, z + .25, 2.45, .91, 1.14);
    piece(brass, x, 1.87, z + .26, 2.63, .20, 1.31);
    piece(warm, x, 1.84, z + .89, 2.22, .048, .054);
    piece(blue, x, 2.1, z + .17, 1.25, .26, .42);
  }
  for (const x of [-.93, .93]) {
    piece(brass, x, 2.62, bellSpot[2], .17, 3.15, .24);
    piece(frame, x, 1.16, bellSpot[2], .63, .31, .68);
  }
  piece(frame, 0, 1.25, bellSpot[2], 2.72, .36, 1.28);
  piece(brass, 0, 4.24, bellSpot[2], 2.31, .21, .32);
  const bell = new THREE.Group();
  bell.position.set(...bellSpot);
  scene.add(bell);
  mesh(bell, new THREE.CylinderGeometry(.20, .59, .71, 24), brass, 0, -.43, 0);
  mesh(bell, new THREE.CylinderGeometry(.59, .67, .14, 24), brass, 0, -.84, 0);
  mesh(bell, new THREE.SphereGeometry(.119, 12, 8), brass, 0, -1.02, 0);
  const lip = mesh(bell, new THREE.TorusGeometry(.62, .038, 8, 32), brass, 0, -.912, 0);
  lip.rotation.x = Math.PI / 2;
  sign(scene, 2.44, .36, 0, 4.55, bellSpot[2] + .11, { fill: '#243035', ink: '#e9c38f', border: '#8d6949', size: 157, aspectCorrect: true })
    .paint(() => t('exchangeBalcony'));

  const desks = addDesks(scene);
  dressExchange(scene, desks);
  return { bell, desks };
}

function addDesks(scene) {
  const stone = surface('#394b54', { roughness: .39, metalness: .28, emissive: '#243c45', emissiveIntensity: .29 });
  const walnut = surface('#8b6451', { roughness: .56, emissive: '#764b35', emissiveIntensity: .24 });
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
    // 双侧四道弧形席列给钟台中轴留出通道，桌面随座区转向。
    const start = [4.6, 6.4, 5.4, 3.9][row];
    const x = side * (start + j * (14.7 - start) / 3);
    const z = -7 + row * 4.55 - .022 * x ** 2;
    const yaw = -Math.atan(.044 * x);
    const i = anchors.length;
    const point = (dx, dz) => [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z - dx * Math.sin(yaw) + dz * Math.cos(yaw)];
    const place = (object, index, dx, y, dz, w, h, d) => {
      const [px, pz] = point(dx, dz);
      instance(object, index, px, y, pz, w, h, d, undefined, yaw);
    };
    place(desks, i, 0, .56, 0, 2.14, 1.11, .86);
    place(tops, i, 0, 1.13, .07, 2.34, .12, 1.34);
    place(strips, i, 0, .97, .54, 2.1, .044, .035);
    place(chairs, i * 2, 0, .52, 1.28, .63, .12, .55);
    place(chairs, i * 2 + 1, 0, .81, 1.54, .57, .57, .09);
    for (const [k, dx] of [-.57, .57].entries()) {
      place(bezels, i * 2 + k, dx, 1.5, -.18, .96, .52, .07);
      place(monitors, i * 2 + k, dx, 1.5, -.137, .89, .45, 1);
    }
    const [ax, az] = point(0, 1.13);
    anchors.push({ at: [ax, row % 2 ? .02 : .08, az], yaw: Math.PI / 2 + yaw, point, turn: yaw, sitting: (row + j) % 3 !== 0 });
  }
  return anchors;
}
