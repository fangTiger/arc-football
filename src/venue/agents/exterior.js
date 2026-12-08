import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, cyl, lightPool, neon, signTex } from '../../world/kit.js';

export function buildAgents() {
  const stone = new THREE.MeshStandardMaterial({
    color: '#776958', roughness: .78, emissive: '#594736', emissiveIntensity: .62,
  });
  const frame = new THREE.MeshStandardMaterial({
    color: '#39494b', roughness: .62, emissive: '#344343', emissiveIntensity: .40,
  });
  const warm = neon('#f2bf85', .64), cold = neon('#d1e9e7', .70);
  const group = new THREE.Group();
  group.add(box(52, 1.5, 34, stone, 0, 0, -1),
    box(46, 10.3, 27, frame, 0, 1.5, -1),
    box(48, .7, 30, stone, 0, 11.15, -1),
    box(45, 10.1, 26, stone, 0, 11.85, -.5),
    box(49, 1.25, 30, frame, 0, 21.95, -.5),
    box(45, .5, 26, stone, 0, 23.2, -.5));

  // 窗光退到窗框后，窗台、横梁与冷白顶灯从斜视角也看得见。
  function windows(panes, x, z, angle = 0) {
    const wall = new THREE.Group();
    wall.position.set(x, 0, z);
    wall.rotation.y = angle;
    for (const [center, scale] of panes) {
      const pane = new THREE.Group();
      pane.position.x = center;
      pane.scale.x = scale;
      pane.add(box(8.8, 7.5, .65, stone, 0, 2.3),
        box(8.05, 6.65, .12, warm, 0, 2.72, .39),
        box(.25, 6.65, .48, frame, 0, 2.72, .5),
        box(8.05, .55, .48, frame, 0, 7.65, .5),
        box(6.7, .21, .17, cold, 0, 8.57, .49));
      wall.add(pane);
    }
    group.add(wall);
  }
  windows([[-17.3, 1], [-9.7, .68], [9.7, .68], [17.3, 1]], 0, 12.5);
  windows([[-15, 1], [-5, 1], [5, 1], [15, 1]], 0, -14.5, Math.PI);
  const flank = [[-9, .6], [-3, .6], [3, .6], [9, .6]];
  for (const side of [-1, 1]) windows(flank, side * 23, -1, side * Math.PI / 2);

  // 正中门厅留出进深，台阶接平台，雨棚下藏一根顶灯。
  group.add(box(14, .45, 5, stone, 0, 0, 17.5),
    box(12.8, .5, 4, frame, 0, .45, 17),
    box(11.8, .55, 3, stone, 0, .95, 16.5),
    box(10.6, 8.2, .55, stone, 0, 1.5, 12.55),
    box(13.6, .8, 6.7, frame, 0, 10.1, 14.65),
    box(12.7, .26, 6.6, stone, 0, 10.9, 14.65),
    box(9.4, .12, .27, cold, 0, 10.02, 16.75));
  for (const side of [-1, 1]) {
    group.add(box(3.95, 7.25, .16, warm, side * 2.17, 1.65, 12.92),
      box(3.95, .63, .24, frame, side * 2.17, 1.65, 13.06),
      box(.21, 1.25, .36, stone, side * .83, 4.7, 13.14),
      box(.72, 8.6, .85, frame, side * 5.7, 1.5, 13.75));
  }

  // 二层档案墙以四行六列呼应室内；少量格子亮起，未点亮的格子仍有轮廓。
  group.add(box(18, 4.9, .55, frame, 0, 16.28, 12.58));
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const x = (col - 2.5) * 2.78, y = 16.65 + row * 1.1;
      group.add(box(2.53, .88, .36, stone, x, y, 12.91));
      const lit = (row * 5 + col * 3) % 11;
      if (lit < 5) group.add(box(2.03, .46, .16, lit < 2 ? cold : warm, x, y + .21, 13.13));
    }
  }

  // 小型屋顶天线收在标注高度之下。
  group.add(box(3, .55, 3, frame, 13, 23.7, -5),
    cyl(.15, .28, 3.1, stone, 13, 24.25, -5, 8),
    box(3.8, .22, .24, stone, 13, 26.35, -5),
    box(.32, .33, .32, cold, 13, 27.35, -5),
    lightPool('#ffce9b', 22, .28).translateZ(17));

  const texture = signTex([{ text: () => t('cityPlace_agents'), color: '#d8f2e8', blur: 0 }],
    { w: 512, h: 112, font: '700 70px system-ui,sans-serif', bg: '#172a2d', border: '#719995', glow: 0 });
  const title = new THREE.Mesh(new THREE.PlaneGeometry(21, 4.6), new THREE.MeshBasicMaterial({ map: texture }));
  title.userData.sign = 1;
  title.userData.dynamic = true;
  title.position.set(0, 13.95, 12.55);
  group.add(title);
  return { group, anchor: new THREE.Vector3(0, 28, 3), hub: new THREE.Vector3(0, 7, 18) };
}
