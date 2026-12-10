import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, glowBillboards, lightPool, neon, panel, signTex, tex, torus } from '../../world/kit.js';
import { archFace, entranceSteps, facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

function lockDisplay(group, x, y, z, kind, metal, glint, shadow) {
  const ring = (radius, tube, atX, atY) => {
    const mesh = new THREE.Mesh(torus(radius, tube, 6, 16), metal);
    mesh.position.set(atX, atY, z);
    group.add(mesh);
  };
  if (kind === 0) {
    ring(.72, .15, x, y + 2.1);
    group.add(box(1.82, 1.28, .24, metal, x, y + .43, z),
      box(.19, .4, .08, shadow, x, y + .83, z + .14));
  } else if (kind === 1) {
    group.add(box(1.18, 2.2, .24, metal, x, y + .31, z),
      box(2.04, .19, .34, glint, x + .54, y + 1.49, z + .1),
      box(.21, .36, .08, shadow, x, y + .65, z + .14));
  } else {
    ring(.46, .09, x, y + 2.42);
    for (const side of [-1, 1]) {
      ring(.23, .08, x + side * .39, y + 1.93);
      group.add(box(.13, 1.03, .13, metal, x + side * .39, y + .69, z),
        box(.33, .14, .13, glint, x + side * .49, y + .71, z));
    }
  }
}

function keyGeometry(rim = 0, inset = 0) {
  // 描边同时沿外轮廓向外、沿钥匙孔向内扩展，正反两面都能读出轮廓。
  const inner = 3.15 - rim, outer = 5.7 + rim, front = .82 - inset;
  const profile = [[inner, inset], [outer, inset], [outer, front], [inner, front], [inner, inset]];
  const parts = [new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 48).rotateX(Math.PI / 2)];
  for (const [x, y, w, h] of [[11.45, 0, 12.1, 3.4], [10.1, -2.59, 2, 1.92], [14.1, -2.28, 2.2, 1.3]]) {
    parts.push(new THREE.BoxGeometry(w + 2 * rim, h + 2 * rim, front - inset).translate(x, y, .41));
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return geometry;
}

function roofKey(group, detail, copper, brass, gold) {
  const geometry = keyGeometry();
  const silhouette = new THREE.Mesh(geometry, neon('#d6a050', .96));
  silhouette.position.set(-6.3, 35.9, -2.3);
  silhouette.rotation.z = -.24;
  const outline = new THREE.Mesh(keyGeometry(.32, .14), neon('#ffe6b0', 1.24));
  outline.name = '钥匙暖金描边';
  outline.position.copy(silhouette.position);
  outline.rotation.copy(silhouette.rotation);
  group.add(silhouette, outline, box(17.2, .6, 3.4, copper, -.85, 22.7, -2.8),
    box(17.4, .18, 3.55, brass, -.85, 23.3, -2.8));
  for (const [x, height] of [[-7.5, 7.2], [5.8, 7.4]]) {
    group.add(box(2.38, .36, 2.4, brass, x, 23.48, -2.8),
      box(.78, height, 1.13, copper, x, 23.84, -2.58),
      box(1.34, .25, 1.44, brass, x, 23.84 + height, -2.58),
      box(1.18, .19, 1.27, gold, x, 24.09 + height, -2.58));
  }
  const glow = glowBillboards([
    ['#ffb965', 17, -6.3, 35.9, -2.8, .14],
    ['#ffb965', 14, 4.2, 33.2, -2.8, .10],
    ['#ffb965', 10, 10, 31.9, -2.8, .08],
  ]);
  glow.name = '钥匙柔光';
  glow.raycast = () => {};
  detail.add(glow);

  // 整把钥匙共用一条小贴图。沿钥匙长轴移动 UV，远景由静态挤出轮廓接替。
  const [surface, ink] = canvas(128, 4);
  for (let i = 0; i < 128; i++) {
    const intensity = .55 + .8 * Math.exp(-((i - 64) ** 2) / 110);
    const channel = Math.round(255 * intensity / 1.35);
    ink.fillStyle = `rgb(${channel},${channel},${channel})`;
    ink.fillRect(i, 0, 1, 4);
  }
  const map = tex(surface, false);
  map.wrapS = THREE.RepeatWrapping;
  const face = geometry.clone();
  const { position, uv } = face.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) + 5.7) / 23.2, .5);
  const material = new THREE.MeshBasicMaterial({ map });
  const scan = new THREE.Mesh(face, material);
  scan.name = '钥匙流光';
  scan.userData.dynamic = true;
  scan.position.copy(silhouette.position);
  scan.position.z += .024;
  scan.rotation.copy(silhouette.rotation);
  scan.raycast = () => {};
  detail.add(scan);
  const color = new THREE.Color('#ffd08b');
  function activity(level) { material.color.copy(color).multiplyScalar(level * 1.35); }
  activity(1);
  return { map, activity };
}

export function buildKeys(quality) {
  const group = new THREE.Group(), detail = new THREE.Group();
  group.add(detail);
  const wood = facadeMaterial('#30242a', '#342321');
  const plinth = facadeMaterial('#50423d', '#40312c');
  const copper = facadeMaterial('#976044', '#865236', .64);
  const brass = neon('#c28c57', .76), gold = neon('#ffca84', 1.15);
  const shadow = neon('#34232a', .87), glass = neon('#b47c47', .58);
  const glint = neon('#ffe2ab', 1.30);
  const eaves = box(24.8, .65, 16.8, copper, 0, 21.6, -2.6);
  eaves.name = '工坊屋檐';
  group.add(box(25.8, .32, 21.8, plinth, 0, 0, -.1),
    box(23.8, 1.36, 15.9, plinth, 0, .32, -2.6),
    box(23.0, 20.2, 15.2, wood, 0, 1.35, -2.6),
    box(24.05, .64, 15.9, copper, 0, 10.45, -2.6),
    box(24.45, .21, .27, gold, 0, 10.78, 5.48),
    eaves, box(25.0, .16, .24, brass, 0, 21.88, 5.82),
    box(21.3, .45, 14.9, wood, 0, 22.25, -2.65),
    box(11.0, .56, 4.82, copper, 0, 8.62, 6.83),
    box(11.25, .17, .23, gold, 0, 8.69, 9.27),
    box(10.4, .13, 3.8, brass, 0, 8.5, 6.94));
  for (const side of [-1, 1]) {
    const z = -2.65 + side * 7.12;
    const x = side * 10.4;
    group.add(box(21.15, .92, .42, wood, 0, 22.7, z),
      box(21.45, .18, .65, brass, 0, 23.62, z),
      box(21.25, .09, .11, gold, 0, 23.49, z + side * .25),
      box(.42, .92, 14.25, wood, x, 22.7, -2.65),
      box(.65, .18, 14.04, brass, x, 23.62, -2.65),
      box(.11, .09, 14.12, gold, x + side * .25, 23.49, -2.65));
  }
  const sign = panel(signTex([{ text: () => t('citySignKeys'), color: '#ffe5b0' }],
    { w: 576, h: 112, bg: '#2e1f21', border: '#9a6746', font: '750 70px system-ui,sans-serif', glow: 0 }),
  10.1, 1.96, 1.10);
  sign.position.set(0, 9.66, 5.36);
  group.add(sign);

  for (const [y, row] of [[2.15, [-7.61, 7.61]], [12.05, [-7.52, 0, 7.52]]]) {
    for (const [i, x] of row.entries()) {
      group.add(archFace(x, y, 5.01, 5.68, 7.13, 4.65, copper, .29),
        archFace(x, y + .28, 5.31, 5.05, 6.50, 4.19, brass),
        archFace(x, y + .43, 5.49, 4.65, 6.08, 4, shadow),
        archFace(x, y + .61, 5.66, 4.22, 5.63, 3.77, glass, .08),
        box(5.8, .31, .83, copper, x, y - .11, 5.39),
        box(4.1, .13, .22, gold, x, y + 1.07, 5.83));
      lockDisplay(group, x, y + 1.02, 5.93, (i + (y < 3 ? 1 : 0)) % 3, gold, glint, shadow);
    }
  }

  group.add(archFace(0, 1.66, 5.02, 5.6, 6.57, 4.66, copper, .31),
    archFace(0, 1.68, 5.35, 4.74, 6.04, 4.18, shadow),
    archFace(0, 1.79, 5.54, 4.16, 5.7, 3.94, glass),
    box(.23, 5.37, .24, copper, 0, 1.69, 5.78));
  entranceSteps(group, plinth, brass, 9.2, 10.48, 4.88);
  for (const side of [-1, 1]) {
    const x = side * 4.38;
    group.add(box(.9, .19, 1.55, copper, x, 7.53, 5.69),
      cyl(.23, .59, .53, copper, x, 6.97, 6.32, 8),
      cyl(.47, .47, 1.18, gold, x, 5.79, 6.32, 8),
      cyl(.52, .28, .34, copper, x, 5.45, 6.32, 8),
      box(.64, 19.85, .44, copper, side * 11.27, 1.68, 5.07));
    for (const z of [-7.8, -1.95, 3.1]) {
      group.add(box(.26, 4.25, 2.8, glass, side * 11.57, 12.67, z),
        box(.36, .18, 3.12, brass, side * 11.63, 12.57, z));
    }
  }
  const pool = lightPool('#ffba77', 6.2, 1);
  pool.position.set(0, .37, 7.77);
  group.add(pool);

  const { map, activity } = roofKey(group, detail, copper, brass, gold);
  const crowd = quality !== 'low' && frontagePeople(group, [
    { x: -6.2, y: .32, z: 9.5, yaw: .45, stride: .35, coat: '#765260', skin: '#ad8471' },
    { x: 6.9, y: .32, z: 8.8, yaw: -.7, stride: .32, coat: '#4c636b', skin: '#c69b80' },
    { x: 3.1, y: 1.68, z: 6.52, yaw: 2.7, coat: '#926e51', skin: '#866253' },
  ]);
  return {
    group, anchor: new THREE.Vector3(0, 30, 0), hub: new THREE.Vector3(0, 10, 0), activity,
    update(time, { reduced } = {}) {
      if (!detail.parent.visible) return;
      map.offset.x = reduced ? 0 : -(time * .19 % 1);
      if (crowd) crowd.update(reduced ? 0 : time);
    },
  };
}
