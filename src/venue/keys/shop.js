import { t } from '../../world/i18n-city.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture, createGlow } from '../scene-kit.js';
import { batch, cube, instance, lit, mesh, sign, surface } from '../market-scene.js';

export const bench = [-1.3, 1.98, .77];
export const bin = [2.68, .94, 1.29];
export const showcaseSlots = 48;
export const keyPosition = i => {
  if (i < showcaseSlots) return [-1.48 + (i % 8) * .65, 4.76 - Math.floor(i / 8) * .53, -2.84];
  const reserve = i - showcaseSlots;
  return [4.69 + (reserve % 3) * .52, 5.06 - Math.floor(reserve / 21) * .275, -2.90 + Math.floor(reserve % 21 / 3) * .38];
};

function woodTexture() {
  return canvasTexture(768, 384, (ctx, w, h) => {
    const wash = ctx.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, '#63432f'); wash.addColorStop(.5, '#8f5b38'); wash.addColorStop(1, '#492d25');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 320; i++) {
      const y = (i * 41.3) % h;
      ctx.beginPath();
      ctx.lineWidth = .6 + i % 4 * .52;
      ctx.strokeStyle = i % 3 === 0 ? '#f4c88c30' : '#22170f2b';
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * .4, y + 27 * Math.sin(i), w * .75, y + 14 * Math.sin(i * .64), w, y + 5 * Math.sin(i * 7));
      ctx.stroke();
    }
  }).texture;
}

export function buildShop(scene) {
  const wood = surface('#bc977c', { map: woodTexture() });
  const trim = surface('#614432', { map: wood.map });
  const brass = surface('#c99758', { metalness: .54, roughness: .35 });
  const steel = surface('#4a5353', { metalness: .54, roughness: .51 });
  const dark = surface('#302621');
  const bevel = new RoundedBoxGeometry(1, 1, 1, 1, .14);
  const floor = batch(scene, bevel, surface('#fff', { map: wood.map }), 120);
  for (let row = 0; row < 13; row++) for (let col = 0; col < 8; col++) {
    instance(floor, row * 8 + col, (col - 3.5) * 1.67 + (row % 2) * .52, -.09, -3.7 + row * .85, 1.67, .17, .86, '#875841');
  }
  mesh(scene, cube, surface('#644a3e'), 0, 3.3, -3.7, 15, 6.8, .55);
  mesh(scene, cube, trim, -6.25, 3, -.2, .32, 6.2, 7.7);
  mesh(scene, cube, trim, 6.05, 3, -.2, .32, 6.2, 7.7);
  const slats = batch(scene, bevel, wood, 125);
  for (let i = 0; i < 50; i++) instance(slats, i, (i - 24.5) * .285, .57, -3.34, .283, 1.12, .13);
  for (let i = 0; i < 24; i++) {
    instance(slats, slats.count, 6.05, .62, -3.7 + i * .28, .45, 1.23, .276);
    instance(slats, slats.count, -6.25, .62, -3.7 + i * .28, .45, 1.23, .276);
  }
  mesh(scene, bevel, trim, 0, 1.15, -3.21, 13.6, .15, .24);
  mesh(scene, bevel, trim, 0, 5.58, -3.18, 13.6, .26, .43);
  mesh(scene, bevel, trim, .86, 3.52, -3.27, 5.53, 3.90, .37);
  mesh(scene, cube, surface('#442e24'), .86, 3.45, -3.065, 5.32, 3.51, .12);
  const rails = batch(scene, cube, brass, 6);
  for (let i = 0; i < 6; i++) instance(rails, i, .86, 4.93 - i * .53, -2.975, 5.31, .028, .067, '#a88c65');
  sign(scene, 4.2, .55, .86, 5.25, -2.99, { size: 89 }).paint(() => t('citySignKeys'));

  // 储物架延伸到右侧，正面陈列最近磨好的钥匙。
  mesh(scene, bevel, trim, 5.32, 3.46, -3.14, 1.48, 3.68, .31);
  const plateX = -2.90;
  const plateTop = 4.95;
  mesh(scene, bevel, trim, plateX, 3.54, -3.19, 2.02, 3.55, .30);
  const header = sign(scene, 1.91, .41, plateX, plateTop, -3.01, { size: 89 });
  const plates = Array.from({ length: 8 }, (_, i) => sign(scene, 1.87, .31, plateX, plateTop - .48 - i * .356, -3.01,
    { fill: '#382923', border: '#ac8053', size: 113 }));

  // 木柜台内的玻璃柜和隔层保留透视，铜条勾勒柜体边缘。
  mesh(scene, bevel, trim, -.3, .22, 1.18, 6.4, .42, 1.17);
  mesh(scene, bevel, wood, -.3, .65, 1.18, 6.32, .52, 1.2);
  mesh(scene, bevel, wood, -1.94, 1.22, 1.18, 3.12, .84, 1.18);
  mesh(scene, bevel, wood, -1.93, 1.70, 1.18, 3.22, .14, 1.24);
  const frames = batch(scene, bevel, brass, 28);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#c4d8bb', transparent: true, opacity: .14, roughness: .22,
    metalness: .24, side: THREE.FrontSide, depthWrite: false });
  for (const y of [.89, 1.27, 1.67]) {
    instance(frames, frames.count, 1.27, y, 1.81, 3.24, .04, .048);
    instance(frames, frames.count, 1.27, y, .56, 3.24, .04, .048);
    mesh(scene, cube, y === .89 ? trim : glass, 1.27, y, 1.185, 3.27, .025, 1.25);
  }
  mesh(scene, cube, glass, 1.27, 1.29, 1.809, 3.26, .79, .017);
  for (const x of [-.34, 1.28, 2.92]) for (const z of [.56, 1.81]) instance(frames, frames.count, x, 1.275, z, .05, .8, .05);
  for (let i = 0; i < 16; i++) {
    const x = -.11 + (i % 8) * .39;
    instance(frames, frames.count, x, .92 + Math.floor(i / 8) * .38, 1.37, .26, .04, .54, '#e3b683');
  }

  const lathe = points => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), 32);
  const blue = surface('#31545a', { metalness: .28 });
  const shapes = [
    [bevel, steel, bench[0], 1.82, bench[2], 1.72, .19, .79],
    [bevel, blue, bench[0] - .37, 2.09, bench[2] - .11, .93, .50, .53],
    [bevel, brass, bench[0] - .33, 2.08, bench[2] + .16, .45, .19, .045],
    [bevel, steel, bench[0] + .58, 1.99, bench[2] + .06, .42, .25, .38],
    [bevel, brass, bench[0] + .57, 2.13, bench[2] + .06, .28, .10, .30],
  ];
  shapes.forEach(args => mesh(scene, ...args));
  const wheelGeo = new THREE.CylinderGeometry(.36, .36, .15, 48).rotateX(Math.PI / 2);
  const wheel = new THREE.Group();
  wheel.position.set(bench[0] + .33, 2.20, bench[2] - .01);
  scene.add(wheel);
  mesh(wheel, wheelGeo, surface('#656060', { roughness: 1 }), 0, 0, 0);
  mesh(wheel, new THREE.CylinderGeometry(.25, .25, .03, 32).rotateX(Math.PI / 2), steel, 0, 0, .09);
  const rivets = batch(wheel, new THREE.SphereGeometry(.028, 10, 8), brass, 12);
  for (let i = 0; i < 12; i++) instance(rivets, i, Math.cos(i * Math.PI / 6) * .195, Math.sin(i * Math.PI / 6) * .195, .115);
  const machine = sign(scene, 1.18, .29, -2.53, 1.41, 1.805, { size: 85 });
  mesh(scene, lathe([[0, .02], [.31, .02], [.36, .09], [.43, .58], [.42, .65], [.37, .66], [.36, .59], [.31, .12], [0, .10]]),
    surface('#5c4c3c', { metalness: .60 }), bin[0], bin[1] - .46, bin[2] + .38);
  const recycle = sign(scene, .73, .23, bin[0], bin[1] - .03, bin[2] + .81, { size: 85 });

  // 工具挂板、夹钳和交错悬挂的手工锉。
  mesh(scene, bevel, wood, -5.14, 3.06, -2.99, 1.47, 2.85, .24);
  const tools = batch(scene, bevel, brass, 46), holes = batch(scene, new THREE.SphereGeometry(.02, 8, 6), dark, 140);
  for (let y = 0; y < 13; y++) for (let x = 0; x < 9; x++) instance(holes, holes.count, -5.79 + x * .16, 1.76 + y * .20, -2.855);
  for (let i = 0; i < 16; i++) {
    const x = -5.67 + (i % 4) * .35, y = 4.15 - Math.floor(i / 4) * .63;
    instance(tools, tools.count, x, y, -2.8, .07, .41, .058, i % 3 ? '#b3a592' : '#e4be86', 0, i % 2 ? -.17 : .18);
    instance(tools, tools.count, x + .01, y - .13, -2.78, .10, .17, .10, '#854728');
  }

  const bulb = lit('#ffbe76');
  const shade = lathe([[.06, .48], [.29, .36], [.41, .18], [.58, .03], [.60, 0], [.55, -.035], [.44, .025]]);
  for (const x of [-3.9, -.8, 2.7]) {
    mesh(scene, cube, dark, x, 5.99, -.46, .04, 1.6, .04);
    mesh(scene, shade, brass, x, 5.25, -.46);
    mesh(scene, new THREE.SphereGeometry(.155, 24, 16), bulb, x, 5.19, -.46);
    const glow = createGlow('#ffb06b', { size: 1.34, opacity: .31 });
    glow.position.set(x, 5.16, -.46);
    scene.add(glow);
  }

  return { wheel, machine, recycle, header, plates };
}
