import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, cyl, lightPool, neon, signTex } from '../../world/kit.js';

export function buildCouncil() {
  const group = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#6d625a', roughness: .78,
    emissive: '#69574c', emissiveIntensity: .54 });
  const frame = new THREE.MeshStandardMaterial({ color: '#433b3e', roughness: .55,
    emissive: '#534051', emissiveIntensity: .5 });
  const copper = new THREE.MeshStandardMaterial({ color: '#7d655e', metalness: .38, roughness: .55,
    emissive: '#664e45', emissiveIntensity: .63 });
  const seam = new THREE.MeshStandardMaterial({ color: '#9a7462', roughness: .62,
    emissive: '#8e624c', emissiveIntensity: .62 });
  const warm = neon('#ffbf73', .86), pale = neon('#ffe0a6', .74);
  group.add(cyl(28, 28.5, 1.1, frame, 0, 0, 0, 48),
    cyl(26, 27, 1.1, stone, 0, 1.1, 0, 48),
    cyl(21.6, 22.7, 14.1, frame, 0, 2.2, 0, 48),
    cyl(23.8, 23.8, 1.15, stone, 0, 16.3, 0, 48),
    cyl(23.4, 23.4, .28, warm, 0, 17.45, 0, 48),
    cyl(22.75, 23.75, .76, copper, 0, 17.73, 0, 48),
    cyl(18.93, 19.06, 4.1, frame, 0, 18.49, 0, 48),
    cyl(19.28, 19.28, .62, stone, 0, 22.59, 0, 48));

  // 鼓座窗和柱脚沿同一节奏排列，正前方留出门厅。
  for (let i = 0; i < 20; i++) {
    const angle = i * Math.PI / 10;
    const bay = new THREE.Group();
    bay.rotation.y = angle;
    const narrowWindow = box(2.38, 2.58, .32, i % 4 ? pale : warm, 0, 19.46, 19.05);
    bay.add(box(3.85, 3.35, .43, copper, 0, 19.08, 19.11), narrowWindow.translateZ(.31),
      box(.16, 2.58, .2, frame, 0, 19.46, 19.55));
    if (i !== 0) {
      bay.add(box(4.56, 8.45, .64, stone, 0, 4.22, 22.46),
        box(3.53, 7.35, .13, warm, 0, 4.7, 22.84),
        box(.27, 7.35, .3, frame, 0, 4.7, 22.97),
        box(3.53, .44, .32, frame, 0, 9.34, 22.97),
        box(4.93, .38, .75, copper, 0, 4.14, 22.72));
    }
    bay.rotateY(-Math.PI / 20);
    bay.add(cyl(1.05, 1.33, .63, copper, 0, 2.2, 24, 12),
      cyl(.62, .90, 12.95, stone, 0, 2.83, 24, 12),
      cyl(1.06, .72, .56, copper, 0, 15.78, 24, 12));
    group.add(bay);
  }

  // 铜穹顶下的暖色檐线截出圆屋体量，径向肋条沿穹顶弧面布置。
  const dome = new THREE.Mesh(new THREE.SphereGeometry(18.83, 48, 18, 0, Math.PI * 2, 0, Math.PI / 2), copper);
  dome.scale.y = .61;
  dome.position.y = 23.18;
  group.add(dome);
  const rib = new THREE.TorusGeometry(18.89, .11, 6, 20, Math.PI / 2);
  for (let i = 0; i < 16; i++) {
    const line = new THREE.Mesh(rib, seam);
    line.scale.y = .61;
    line.rotation.y = Math.PI * i / 8;
    line.position.y = 23.23;
    group.add(line);
  }
  group.add(cyl(2.35, 2.8, .65, frame, 0, 34.1),
    cyl(1.65, 1.65, 1.46, warm, 0, 34.75),
    cyl(.48, 2.22, .96, copper, 0, 36.21),
    cyl(.15, .23, 1.82, stone, 0, 37.16),
    lightPool('#ffca85', 26, .38).translateZ(28));

  for (let i = 0; i < 4; i++) {
    group.add(box(17.2 - i * .9, .44, 4.2, i % 2 ? stone : frame, 0, .44 * i, 29 - i * 1.26));
  }
  group.add(box(13.5, 9.5, .7, copper, 0, 2.14, 22.44),
    box(11.7, 8.67, .33, frame, 0, 2.14, 22.96),
    box(14.2, 1.19, 6.07, copper, 0, 11.37, 23.7),
    box(13, .16, 4.5, pale, 0, 11.22, 24.59));
  for (const side of [-1, 1]) {
    group.add(box(4.95, 7.91, .19, warm, side * 2.79, 2.31, 23.12),
      box(4.95, .65, .23, frame, side * 2.79, 2.6, 23.28),
      box(.18, 1.53, .36, stone, side * .66, 4.85, 23.4),
      cyl(.58, .78, 9.4, stone, side * 6.3, 2.01, 26.04, 12));
  }
  const texture = signTex([{ text: () => t('cityPlace_council'), color: '#ffe1ac', blur: 0 }],
    { w: 512, h: 112, font: '700 70px system-ui,sans-serif', bg: '#2d211d', border: '#b28555', glow: 0 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(15.7, 3.44), new THREE.MeshBasicMaterial({ map: texture }));
  group.add(box(16.25, 3.72, .54, frame, 0, 12.29, 25.3));
  sign.position.set(0, 14.15, 25.59);
  sign.userData = { sign: 1, dynamic: true };
  group.add(sign);
  return { group, anchor: new THREE.Vector3(0, 40, 1), hub: new THREE.Vector3(0, 7, 26) };
}
