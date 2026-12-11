import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lang, t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, lightPool, neon, panel, signTex, tex, torus } from '../../world/kit.js';
import { facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

function productAtlas() {
  const [surface, ink] = canvas(256, 256);
  function rect(color, x, y, w, h) {
    ink.fillStyle = color;
    ink.fillRect(x, y, w, h);
  }
  const texture = tex(surface);
  function paint() {
    rect('#211d26', 0, 0, 256, 256);
    rect('#bc845c', 7, 6, 242, 171);
    rect('#473340', 14, 12, 228, 159);
    const flavors = ['#ffdfa2', '#e9ba86', '#f5d6ad', '#c69578', '#b58b6a'];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 7; col++) {
        const x = 22 + col * 31, y = 20 + row * 49, bag = (col + row) % 3 === 0;
        const color = flavors[(col * 2 + row * 3) % 13 % flavors.length];
        rect('#745346', x - 2, y + 4, 27, 35);
        rect(color, x + (bag ? 1 : 5), y + 5, bag ? 21 : 13, 28);
        rect('#ffedcb', x + 7, y + 2, 9, 4);
        rect('#63464b', x + 7, y + 14, 9, 9);
        rect(color, x + 9, y + 16, 5, 5);
        if (col === 1 || col === 5) rect(col === 1 ? '#d293a4' : '#8dbbb2', x + 6, y + 29, 11, 2);
        rect('#ffdcad', x - 3, y + 38, 28, 3);
      }
    }
    rect('#544050', 12, 184, 148, 61);
    rect('#ad7957', 168, 184, 77, 61);
    rect('#27202a', 174, 189, 65, 23);
    rect('#4a3540', 174, 218, 65, 19);
    rect('#f1bc84', 181, 226, 45, 3);
    ink.fillStyle = '#ffe6ae';
    ink.textAlign = 'center';
    ink.font = 'bold 30px monospace';
    ink.fillText(lang() === 'zh' ? '夜售' : 'NIGHT', 85, 225, 132);
    ink.font = 'bold 16px monospace';
    ink.fillText('06.50', 207, 206);
    texture.needsUpdate = true;
  }
  texture.userData.localize = paint;
  paint();
  return texture;
}

function machineWalls(group, detail, steel, brass, amber) {
  const bays = 8, floors = 3;
  const material = new THREE.MeshBasicMaterial({ map: productAtlas() });
  const panels = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.6, 4.42), material, 4 * floors * bays);
  panels.name = '内外售货机格';
  panels.raycast = () => {};
  const pose = new THREE.Object3D(), tint = new THREE.Color();
  // 两面共用三层机格图集，临街一面按巷内亮度的六成出光。
  for (const side of [-1, 1]) {
    group.add(box(5.25, 15.8, 44, steel, side * 13.7, .31, -1),
      box(5.54, .62, 44.4, steel, side * 13.7, 16.11, -1),
      box(5.66, .20, 44.6, brass, side * 13.7, 16.73, -1));
    for (const inside of [false, true]) {
      const x = side * (inside ? 11.035 : 16.365);
      pose.rotation.y = side * (inside ? -1 : 1) * Math.PI / 2;
      group.add(box(.18, .10, 44.6, amber, side * (inside ? 10.91 : 16.49), 16.58, -1));
      for (let floor = 0; floor < floors; floor++) {
        const bottom = .86 + floor * 5.05;
        group.add(box(.23, .18, 43.4, brass, x, bottom - .22, -1),
          box(.25, .065, 43.4, inside ? amber : brass, x, bottom - .06, -1));
        for (let bay = 0; bay < bays; bay++) {
          const z = -1 + (bay - (bays - 1) / 2) * 5.4;
          pose.position.set(x, bottom + 2.22, z);
          pose.updateMatrix();
          const face = (inside ? 2 : 0) + (side + 1) / 2;
          const index = (face * floors + floor) * bays + bay;
          panels.setMatrixAt(index, pose.matrix);
          panels.setColorAt(index, tint.setScalar((1.23 + .08 * ((bay + floor) % 3)) * (inside ? 1 : .6)));
          group.add(box(.36, 4.85, .30, steel, x, bottom - .12, z + 2.7));
        }
      }
    }
    for (const z of [-16, -5, 6, 17]) {
      const x = side * 14.82;
      group.add(box(1.85, 1.13, 5.4, steel, x, 16.93, z),
        box(1.98, .16, 5.56, brass, x, 18.06, z),
        box(.10, .34, 4.67, amber, x + side * .94, 17.42, z));
    }
    group.add(box(4.65, 10.4, .2, brass, side * 13.7, 2.52, 21.11),
      box(4.13, 9.8, .23, steel, side * 13.7, 2.76, 21.25));
    for (let i = 0; i < 5; i++) {
      group.add(box(3.5, .13, .14, amber, side * 13.7, 3.48 + i * 1.82, 21.44));
    }
  }
  detail.add(panels);
}

function overheadLights(group, detail, steel, amber) {
  const spans = [-14, -5, 4, 13];
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.19, 6, 4),
    new THREE.MeshBasicMaterial(), spans.length * 19);
  dots.name = '跨巷灯珠';
  dots.raycast = () => {};
  const transform = new THREE.Matrix4();
  const tint = new THREE.Color(), wires = [];
  for (const [span, z] of spans.entries()) {
    let previousX, previousY;
    for (let i = 0; i < 19; i++) {
      const x = (i - 9) * 1.22;
      const y = 11.75 + 11 * (Math.cosh(x / 11) - 1) * .44;
      // 灯珠贴合悬链线，线缆以现有方块几何的短段连接。
      if (i > 0) {
        const dx = x - previousX, dy = y - previousY;
        wires.push(new THREE.BoxGeometry(Math.hypot(dx, dy) + .03, .10, .10)
          .rotateZ(Math.atan2(dy, dx)).translate((x + previousX) / 2, (y + previousY) / 2, z));
      }
      previousX = x;
      previousY = y;
      const color = i === 5 ? '#e1a0b2' : i === 13 ? '#a6cbc4' : '#ffcc86';
      dots.setMatrixAt(span * 19 + i, transform.makeTranslation(x, y - .12, z));
      dots.setColorAt(span * 19 + i, tint.set(color));
    }
  }
  const cable = new THREE.Mesh(mergeGeometries(wires), steel);
  wires.forEach(geometry => geometry.dispose());
  cable.userData.dynamic = true;
  cable.raycast = () => {};
  detail.add(dots, cable);

  const [surface, ink] = canvas(96, 96);
  ink.fillStyle = '#453046';
  ink.fillRect(0, 0, 96, 96);
  ink.fillStyle = '#ffc684';
  for (const [x, y, w, h] of [[21, 24, 48, 8], [28, 32, 34, 41], [35, 73, 20, 7], [57, 15, 7, 13]]) {
    ink.fillRect(x, y, w, h);
  }
  ink.fillStyle = '#553b45';
  ink.fillRect(34, 42, 22, 12);
  const faces = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.14, 2.14),
    new THREE.MeshBasicMaterial({ map: tex(surface) }), 6);
  faces.raycast = () => {};
  for (const [i, z] of spans.slice(0, 3).entries()) {
    const x = i % 2 ? 2.1 : -2.1;
    group.add(box(.08, 1.01, .08, steel, x, 10.79, z),
      box(2.35, 2.4, .42, steel, x, 8.55, z),
      box(2.38, .11, .52, amber, x, 8.55, z));
    for (const side of [-1, 1]) {
      transform.makeRotationY(side < 0 ? Math.PI : 0).setPosition(x, 9.76, z + side * .222);
      faces.setMatrixAt(i * 2 + (side + 1) / 2, transform);
    }
  }
  detail.add(faces);
  return dots.material;
}

function hostTower(group, steel, copper, brass, amber, pink) {
  const z = -26;
  const beacon = neon('#ffda9c', 1.48);
  const body = box(13, 31.2, 9.4, steel, 0, .31, z);
  body.name = '主机塔身';
  group.add(body, box(14.15, .71, 10.12, copper, 0, 30.83, z),
    box(10.8, 6.8, 7.8, steel, 0, 31.54, z),
    cyl(6.41, 5.7, .84, copper, 0, 38.34, z, 12),
    cyl(6.50, 6.45, .3, amber, 0, 39.18, z, 12),
    cyl(4.6, 5.24, 1.61, steel, 0, 39.48, z, 12),
    cyl(4.65, 4.77, .32, brass, 0, 41.09, z, 12),
    cyl(.47, .73, .39, brass, 0, 41.41, z, 8),
    cyl(.31, .38, .68, beacon, 0, 41.8, z, 8),
    cyl(.16, .43, .21, brass, 0, 42.48, z, 8));
  for (const [radius, width, y, material, name] of [
    [5.8, .24, 40.12, beacon, '主机塔冠环'],
    [5.28, .075, 40.27, pink, ''],
  ]) {
    const ring = new THREE.Mesh(torus(radius, width, 8, 40), material);
    ring.name = name;
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, y, z);
    group.add(ring);
  }
  for (const side of [-1, 1]) {
    group.add(box(.47, 29.95, .25, beacon, side * 4.86, 1.38, z + 4.82),
      box(.25, 29.4, .44, beacon, side * 6.57, 1.92, z + 2.7),
      box(.32, 27.2, .22, amber, side * 5.8, 3.47, z - 4.82),
      box(.38, 6.6, .19, beacon, side * 3.85, 31.71, z + 4.02));
    for (let i = 0; i < 9; i++) {
      const y = 3.4 + i * 3.05;
      group.add(box(8.63, .27, .56, i % 3 === 2 ? amber : copper, 0, y, z + side * 4.84),
        box(.42, .25, 7.8, copper, side * 6.57, y, z));
      if (i % 3 !== 2) continue;
      for (const x of [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6]) {
        group.add(box(.21, .64, .14, amber, x, y + .28, z + side * 4.91));
      }
      for (const offset of [-2.8, -1.4, 0, 1.4, 2.8]) {
        group.add(box(.14, .54, .19, brass, side * 6.62, y + .25, z + offset));
      }
    }
  }
}

export function buildVending(quality) {
  const group = new THREE.Group(), detail = new THREE.Group();
  group.add(detail);
  const steel = facadeMaterial('#2e2934', '#33262e');
  const paving = facadeMaterial('#514342', '#493538', .66);
  const copper = facadeMaterial('#845b49', '#6c443e', .55);
  const brass = neon('#c79161', .74), amber = neon('#ffd49a', 1.12), pink = neon('#d581a1', .78);
  machineWalls(group, detail, steel, brass, amber);
  hostTower(group, steel, copper, brass, amber, pink);
  const lights = overheadLights(group, detail, steel, amber);

  group.add(box(36.4, .31, 60, paving, 0, 0, -2),
    box(24.5, 2.8, 3.0, steel, 0, 13.1, 23.1),
    box(26.4, .78, 4.3, copper, 0, 15.9, 23.1),
    box(27.5, .23, 4.58, brass, 0, 16.68, 23.1),
    box(27.8, .34, 4.92, steel, 0, 16.91, 23.1),
    box(27.92, .085, .12, amber, 0, 17.09, 25.57),
    box(23.95, .15, .2, pink, 0, 15.42, 24.68),
    box(20.7, .15, .28, amber, 0, 13.03, 24.71));
  const gateLights = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 6, 4), amber, 15);
  gateLights.raycast = () => {};
  const transform = new THREE.Matrix4();
  for (let i = 0; i < gateLights.count; i++) {
    gateLights.setMatrixAt(i, transform.makeTranslation((i - 7) * 1.35, 12.91, 24.71));
  }
  detail.add(gateLights);
  for (const side of [-1, 1]) {
    const x = side * 10.52;
    group.add(box(3.5, 1.36, 3.6, copper, x, .31, 23.1),
      box(2.58, 12.6, 2.85, steel, x, 1.67, 23.1),
      box(3.8, .46, 3.48, copper, x, 12.64, 23.1),
      box(.54, 9.92, .22, amber, x, 2.38, 24.58),
      box(.12, 9.58, .23, pink, x + side * .78, 2.5, 24.58),
      box(.13, .03, 53.25, brass, side * 8.5, .31, -1.56));
  }
  const sign = panel(signTex([{ text: () => t('citySignVending'), color: '#ffe5b4' }],
    { w: 768, h: 104, bg: '#302332', border: '#b88260', font: '760 69px system-ui,sans-serif', glow: 0 }),
  17.5, 2.33, 1.18);
  sign.position.set(0, 14.52, 24.64);
  group.add(sign);

  for (const z of [-19, -6, 7, 21]) {
    const pool = lightPool('#ffb779', 10, .85);
    pool.position.set(0, .35, z);
    group.add(pool);
  }
  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: -6.5, y: .31, z: 17, yaw: 1.1, stride: .7, coat: '#715167', skin: '#bc9179' },
    { x: 5.8, y: .31, z: 11.5, yaw: -.7, stride: .6, coat: '#536f76', skin: '#946b59' },
    { x: 8.25, y: .31, z: -2, yaw: 1.65, coat: '#906b4f', skin: '#c79c83' },
    { x: -4.65, y: .31, z: -9.7, yaw: 2.9, stride: .9, coat: '#6c687c', skin: '#ab7c61' },
    { x: 2.4, y: .31, z: -16, yaw: .4, stride: .62, coat: '#876954', skin: '#976d55' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 28, 0), hub: new THREE.Vector3(0, 9, -4),
    update(time, { reduced } = {}) {
      if (!detail.parent.visible) return;
      lights.color.setScalar(reduced ? 1.08 : 1.08 + .18 * Math.sin(time * 1.3));
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
