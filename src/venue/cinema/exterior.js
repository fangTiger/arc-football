import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, lightPool, neon, signTex } from '../../world/kit.js';

export function buildCinema() {
  const group = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: '#344f49', emissive: '#243e38', emissiveIntensity: .7 });
  const trim = new THREE.MeshStandardMaterial({ color: '#44313b', emissive: '#38222e', emissiveIntensity: .7 });
  const amber = neon('#f9bc79', .8);
  const rose = neon('#ff72b0', .85);
  const mint = neon('#7de9d4', .75);
  group.add(
    box(48, .8, 40, trim, 0, 0, 1), box(43, 18, 31, wall, 0, .8, -2),
    box(45, 1.3, 33, trim, 0, 18.8, -2), box(45, .25, .25, mint, 0, 19.6, 14.55),
    box(28, 1.1, 8, trim, 0, 8.9, 15.8), box(28, .24, .22, rose, 0, 9.72, 19.9),
    box(12, 8.3, .4, trim, 0, .8, 13.8), box(9, 7.4, .4, amber, 0, .9, 14.05),
    box(.42, 7.4, .6, trim, 0, .9, 14.3), box(13, .4, 7, wall, 0, .4, 17),
    lightPool('#ffb57f', 20, .35).translateZ(16),
  );
  // 售票窗、雨棚灯泡与两块海报灯箱。
  group.add(box(8, 5.2, .7, trim, -14.3, 2.4, 13.8),
    box(6.9, 3.9, .2, amber, -14.3, 3, 14.2),
    box(7.9, .45, 1.1, trim, -14.3, 2.65, 14.45));
  for (let x = -12; x <= 12; x += 3) group.add(box(.3, .16, .3, amber, x, 8.84, 18.8));
  for (const x of [12.5, 18]) {
    group.add(box(4.6, 6.4, .45, amber, x, 2.5, 13.66), box(4.2, 6, .45, wall, x, 2.7, 13.8),
      box(2.7, .2, .18, rose, x, 7.4, 14.1), box(1.6, .16, .18, mint, x - .5, 6.8, 14.1),
      box(1.5, 1.5, .18, mint, x + .6, 3.3, 14.1));
  }
  const texture = signTex([{ text: () => t('cityPlace_cinema'), color: '#ffadd6', blur: 8 }],
    { w: 768, h: 192, font: '750 96px system-ui,sans-serif', bg: '#30212a', border: '#ee75ae', glow: 8 });
  const title = new THREE.Mesh(new THREE.PlaneGeometry(30, 7.5), new THREE.MeshBasicMaterial({ map: texture }));
  title.position.set(0, 14.45, 13.65);
  title.userData.sign = 1;
  title.userData.dynamic = true;
  group.add(title);
  return { group, anchor: new THREE.Vector3(0, 23, 0), hub: new THREE.Vector3(0, 4, 16) };
}
