import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, lightPool, neon, signTex, tex } from '../../world/kit.js';

function copperRoof() {
  const [art, ctx] = canvas(512, 256);
  const metal = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [at, color] of [[0, '#ba8755'], [.33, '#925d3d'], [.71, '#644434'], [1, '#442f28']]) {
    metal.addColorStop(at, color);
  }
  ctx.fillStyle = metal;
  ctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = '#271c18ad'; ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = '#eeb07875'; ctx.fillRect(x + 5, 0, 2, 256);
    ctx.fillStyle = '#3a261d6d'; ctx.fillRect(x + 29, 0, 3, 256);
  }
  for (const y of [56, 105, 153, 205, 246]) {
    ctx.fillStyle = '#2d221b68'; ctx.fillRect(0, y, 512, 2);
    ctx.fillStyle = '#df9d5f43'; ctx.fillRect(0, y + 2, 512, 1);
  }
  const map = tex(art);
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#dea071',
    emissiveIntensity: .59, metalness: .43, roughness: .43 });
}

export function buildCouncil(quality) {
  const group = new THREE.Group();
  const low = quality === 'low';
  const ringSegments = low ? 24 : 48;
  const columnSegments = low ? 6 : 12;
  const spireSegments = low ? 8 : 16;
  const stone = new THREE.MeshStandardMaterial({ color: '#8f7866', roughness: .69,
    emissive: '#816343', emissiveIntensity: .45 });
  const frame = new THREE.MeshStandardMaterial({ color: '#413736', roughness: .57,
    emissive: '#514039', emissiveIntensity: .42 });
  const copper = new THREE.MeshStandardMaterial({ color: '#866044', metalness: .38, roughness: .52,
    emissive: '#73513d', emissiveIntensity: .53 });
  const seam = new THREE.MeshStandardMaterial({ color: '#ab7950', roughness: .49, metalness: .33,
    emissive: '#b18452', emissiveIntensity: .53 });
  const warm = neon('#ffbf73', .86), pale = neon('#ffe0a6', .74);
  const ribLight = neon('#ecab63', .49);
  group.add(cyl(28, 28.5, 1.1, frame, 0, 0, 0, ringSegments),
    cyl(26, 27, 1.1, stone, 0, 1.1, 0, ringSegments),
    cyl(21.6, 22.7, 14.1, frame, 0, 2.2, 0, ringSegments),
    cyl(23.8, 23.8, 1.15, stone, 0, 16.3, 0, ringSegments),
    cyl(23.4, 23.4, .28, warm, 0, 17.45, 0, ringSegments),
    cyl(22.75, 23.75, .76, copper, 0, 17.73, 0, ringSegments),
    cyl(18.93, 19.06, 4.1, frame, 0, 18.49, 0, ringSegments),
    cyl(19.43, 19.52, .71, stone, 0, 22.55, 0, ringSegments),
    cyl(19.45, 19.45, .14, pale, 0, 23.26, 0, ringSegments),
    cyl(19.18, 19.42, .44, copper, 0, 23.40, 0, ringSegments));

  // 保留鼓座窗的节奏，低档用正面的发光片替代嵌在窗框里的薄盒。
  const pane = low ? new THREE.PlaneGeometry(2.38, 2.58) : null;
  for (let i = 0; i < 20; i++) {
    const bay = new THREE.Group();
    bay.rotation.y = i * Math.PI / 10;
    const glass = i % 4 ? pale : warm;
    const narrowWindow = low ? new THREE.Mesh(pane, glass) : box(2.38, 2.58, .32, glass);
    narrowWindow.position.set(0, 20.75, low ? 19.52 : 19.36);
    bay.add(box(3.85, 3.35, .43, copper, 0, 19.08, 19.11), narrowWindow,
      box(.16, 2.58, .2, frame, 0, 19.46, 19.55));
    group.add(bay);
  }

  // 低档减少底层柱廊的重复单元，正前方仍留出门厅。
  const bays = low ? 12 : 20;
  const step = 2 * Math.PI / bays;
  for (let i = 0; i < bays; i++) {
    const bay = new THREE.Group();
    bay.rotation.y = i * step;
    if (i !== 0) {
      bay.add(box(4.56, 8.45, .64, stone, 0, 4.22, 22.46),
        box(3.53, 7.35, .13, warm, 0, 4.7, 22.84),
        box(.27, 7.35, .3, frame, 0, 4.7, 22.97),
        box(3.53, .44, .32, frame, 0, 9.34, 22.97),
        box(4.93, .38, .75, copper, 0, 4.14, 22.72));
    }
    bay.rotateY(-step / 2);
    bay.add(cyl(1.05, 1.33, .63, copper, 0, 2.2, 24, columnSegments),
      cyl(.62, .90, 12.95, stone, 0, 2.83, 24, columnSegments),
      cyl(1.06, .72, .56, copper, 0, 15.78, 24, columnSegments),
      cyl(.84, .85, .13, ribLight, 0, 3.11, 24, columnSegments));
    if (!low && i % 2 === 0) {
      const wash = lightPool('#e6aa6b', 6.2, .52);
      wash.position.set(0, 2.21, 24.8);
      bay.add(wash);
    }
    group.add(bay);
  }

  // 穹面铜板的明暗随高度变化，几何肋条与细暖光沿铜板拱起。
  const baseY = 23.81, rise = .94, radius = 18.91;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, low ? 48 : 96, low ? 12 : 26,
    0, Math.PI * 2, 0, Math.PI / 2), copperRoof());
  dome.scale.y = rise;
  dome.position.y = baseY;
  group.add(dome);
  const rib = new THREE.TorusGeometry(radius + .03, .17, low ? 4 : 6, low ? 11 : 22, Math.PI / 2);
  const filament = new THREE.TorusGeometry(radius + .19, .038, 4, 19, Math.PI * .435).rotateZ(.07);
  for (let i = 0; i < 16; i++) {
    const line = new THREE.Mesh(rib, seam);
    line.scale.y = rise;
    line.rotation.y = Math.PI * i / 8;
    line.position.y = baseY;
    group.add(line);
    if (!low) {
      const strip = new THREE.Mesh(filament, ribLight);
      strip.position.copy(line.position);
      strip.scale.copy(line.scale);
      strip.rotation.copy(line.rotation);
      group.add(strip);
    }
  }
  const crown = 41.32;
  group.add(cyl(3.31, 3.74, .76, copper, 0, crown, 0, spireSegments),
    cyl(2.93, 3.29, .36, stone, 0, crown + .76, 0, spireSegments),
    cyl(2.37, 2.50, 2.81, warm, 0, crown + 1.12, 0, spireSegments),
    cyl(3.14, 3.14, .17, pale, 0, crown + 3.87, 0, spireSegments),
    cyl(2.37, 3.50, .66, copper, 0, crown + 4.04, 0, spireSegments),
    cyl(.43, 2.37, 1.32, seam, 0, crown + 4.70, 0, spireSegments),
    cyl(.11, .31, 1.36, stone, 0, crown + 6.02, 0, spireSegments));
  for (let i = 0; i < 8; i++) {
    const angle = Math.PI * i / 4;
    group.add(cyl(.18, .25, 2.98, copper, 2.57 * Math.sin(angle), crown + 1.1, 2.57 * Math.cos(angle), 8));
  }

  for (let i = 0; i < 4; i++) {
    const width = 17.2 - i * .9, z = 29 - i * 1.26;
    group.add(box(width, .44, 4.2, i % 2 ? stone : frame, 0, .44 * i, z),
      box(width - .16, .047, .087, seam, 0, .44 * (i + 1) - .075, z + 2.10));
  }
  group.add(box(13.5, 9.5, .7, copper, 0, 2.14, 22.44),
    box(11.7, 8.67, .33, frame, 0, 2.14, 22.96),
    box(14.2, 1.19, 6.07, copper, 0, 11.37, 23.7),
    box(13, .16, 4.5, pale, 0, 11.22, 24.59));
  for (const side of [-1, 1]) {
    const x = side * 9.54, z = 29.25;
    group.add(box(4.95, 7.91, .19, warm, side * 2.79, 2.31, 23.12),
      box(4.95, .65, .23, frame, side * 2.79, 2.6, 23.28),
      box(.18, 1.53, .36, stone, side * .66, 4.85, 23.4),
      cyl(.58, .78, 9.4, stone, side * 6.3, 2.01, 26.04, columnSegments),
      cyl(.72, .93, .47, stone, x, .10, z, columnSegments),
      cyl(.33, .49, 1.96, stone, x, .57, z, columnSegments),
      cyl(.57, .64, .24, copper, x, 2.53, z, columnSegments),
      cyl(.43, .43, 1.38, pale, x, 2.77, z, columnSegments),
      cyl(.19, .64, .47, copper, x, 4.15, z, columnSegments));
    group.add(lightPool('#ffca85', 12, .72).translateX(x).translateZ(z),
      lightPool('#ffd39c', 10, .55).translateX(side * 4.46).translateZ(24.8));
  }
  const texture = signTex([{ text: () => t('cityPlace_council'), color: '#ffe1ac', blur: 0 }],
    { w: 512, h: 112, font: '700 70px system-ui,sans-serif', bg: '#2d211d', border: '#b28555', glow: 0 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(15.7, 3.44), new THREE.MeshBasicMaterial({ map: texture }));
  group.add(box(16.25, 3.72, .54, frame, 0, 12.29, 25.3));
  sign.position.set(0, 14.15, 25.59);
  sign.userData = { sign: 1, dynamic: true };
  group.add(sign);
  return { group, anchor: new THREE.Vector3(0, 49.5, 1), hub: new THREE.Vector3(0, 7, 26) };
}
