import * as THREE from 'three';
import { lang, t } from '../../world/i18n-city-common.js';
import { bake, box, cyl, lightPool, neon, signTex } from '../../world/kit.js';

export function buildCinema() {
  const group = new THREE.Group(), detail = new THREE.Group(), lobby = new THREE.Group();
  lobby.userData.dynamic = true;
  detail.add(lobby);
  group.add(detail);
  const material = (color, emissiveIntensity = .55) =>
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity });
  const shell = material('#273139'), zinc = material('#384950'), stone = material('#423a39');
  const brass = material('#76605a'), inside = material('#725344');
  const blue = neon('#7eafbd', .48), amber = neon('#ffbd80', .57);
  group.add(box(55, .66, 52, stone, 0, 0, 2), box(50, 27, 35, shell, 0, .65, -5),
    box(52, 1.1, 42, zinc, 0, 27.65, -2), box(41, 1.55, 26, shell, 0, 28.75, -8),
    box(52, 2.65, 12, shell, 0, 23.1, 17), box(49, .33, .25, blue, 0, 25.77, 23.03));
  lobby.add(box(49, .50, 13.5, inside, 0, 1.47, 15.2),
    box(49, .60, 12.4, inside, 0, 12.53, 16.78), box(47, .20, .28, amber, 0, 12.6, 23.03),
    box(45, 10.55, .30, material('#455b5e'), 0, 13.0, 12.71));
  for (let x = -24; x <= 24; x += 4) {
    const mullion = box(.30, 22, .48, zinc, x, 1.52, 22.28);
    mullion.rotation.x = -.065;
    lobby.add(mullion,
      box(2.7, .22, 5.5, inside, x, 13.27, 16.4));
    if (x < 24 && Math.abs(x + 2) > 5) lobby.add(box(2.18, 4.1, 1.15, inside, x + 2, 2.05, 14.8));
  }
  for (const y of [10.6, 17.8, 23.15]) lobby.add(box(48, .25, .43, zinc, 0, y, 23.1 - y * .065));
  for (const side of [-1, 1]) {
    lobby.add(box(.75, 22, 10.7, zinc, side * 24.9, 1.48, 17.3));
    for (const z of [-16.4, -11.5, -6.6, -1.7, 3.2, 8.1]) {
      lobby.add(box(.64, 24.9, .47, zinc, side * 25.1, 1.61, z));
    }
    lobby.add(box(2.8, 6.5, 1.45, inside, side * 7.5, 2, 15.8),
      box(2.6, .16, .21, amber, side * 7.5, 8.5, 16.58),
      box(.22, 5.5, .28, brass, side * 4.6, 1.89, 23.12));
  }

  const roof = material('#44343f');
  lobby.add(box(27, 1.27, 8.5, roof, 0, 9.76, 24.65),
    box(27, .22, .26, brass, 0, 9.81, 28.9), box(27, .21, .20, blue, 0, 11.00, 29.0));
  const stair = Array.from({ length: 3 }, (_, i) => [29 - i * 2, .64 + i * .42, 27.95 - i * 1.1]);
  for (const [width, y, end] of stair) {
    lobby.add(box(width, .43, end - 22.45, stone, 0, y, (end + 22.45) / 2));
  }

  // 排队人群和灯柱共用少量材质，随影院近景一起隐藏。
  const coats = ['#9b6e73', '#527884', '#667a59', '#9c795f'].map(color => material(color));
  const skin = material('#a77960'), shoes = material('#343044');
  const queue = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const x = 5.2 + i * 1.48, z = 26.4 + Math.sin(i * 1.8) * .66;
    const step = stair.findLast(([width, , end]) => x + .30 < width / 2 && z + .17 < end);
    const y = step ? step[1] + .43 : .66;
    queue.add(cyl(.39, .32, 1.22, coats[i % 4], x, y + .78, z, 6),
      cyl(.23, .27, .48, skin, x - .09, y + 1.98, z, 7),
      box(.23, .78, .29, shoes, x - .18, y, z), box(.23, .78, .29, shoes, x + .18, y, z));
  }
  bake(queue);
  queue.userData.dynamic = true;
  queue.children.forEach(person => { person.raycast = () => {}; });
  detail.add(queue);
  for (const x of [-19.4, 19.4]) {
    lobby.add(cyl(.13, .22, 5.2, zinc, x, .65, 26.3, 8), box(1.1, .21, .6, zinc, x, 5.67, 26.3),
      box(.78, .12, .44, amber, x, 5.58, 26.3));
    detail.add(lightPool('#ffb27c', 8.3, .31).translateX(x).translateY(.54).translateZ(24));
  }
  const glass = new THREE.MeshBasicMaterial({ color: '#89baca', transparent: true, opacity: .10, depthWrite: false });
  const glazing = box(48, 21.7, .12, glass, 0, 1.5, 22.38);
  glazing.rotation.x = -.065;
  detail.add(glazing);

  const bulbs = Array.from({ length: 4 }, () => new THREE.MeshBasicMaterial());
  for (let i = 0; i < 24; i++) lobby.add(box(.22, .21, .19, bulbs[i % bulbs.length], (i - 11.5) * 1.09, 10.23, 28.99));

  function sign(lines, options, w, h, x, y, z, strength) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: signTex(lines, options) }));
    face.position.set(x, y, z);
    face.userData.sign = strength;
    face.userData.dynamic = true;
    detail.add(face);
  }
  sign([{ text: () => t('cityPlace_cinema'), color: '#f2bea0', blur: 8 }],
    { w: 768, h: 136, font: '730 96px system-ui,sans-serif', bg: '#25202a', border: '', glow: 7 },
    35, 6.2, 0, 21.13, 23.14, .80);
  for (const side of [-1, 1]) {
    const x = side * 19.75;
    lobby.add(box(6.28, 14.55, .92, zinc, x, 3.35, 23.08), box(6.05, .21, .94, amber, x, 17.91, 23.10));
    sign([
      { text: () => lang() === 'zh' ? 'Arc 夜校' : 'ARC NIGHT SCHOOL', y: 101, color: '#acd6c9', font: '700 34px system-ui,sans-serif' },
      { text: '◉', y: 278, color: side < 0 ? '#e3a88f' : '#9ed4d9', font: '700 174px system-ui,sans-serif', blur: 15 },
      { text: () => lang() === 'zh' ? (side < 0 ? 'Arc 是什么' : '一笔链上交易') : (side < 0 ? 'What is Arc?' : 'Inside a Transaction'),
        y: 438, font: '750 38px system-ui,sans-serif', color: '#f5d8c1' },
      { text: () => lang() === 'zh' ? '非官方科普' : 'UNOFFICIAL EXPLAINER', y: 512, font: '600 24px system-ui,sans-serif' },
    ], { w: 280, h: 656, bg: '#253e41', border: '#b38a75', glow: 4 },
    5.86, 13.73, x, 10.64, 23.58, .82);
  }
  bake(lobby);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  return {
    group, anchor: new THREE.Vector3(0, 32, 0), hub: new THREE.Vector3(0, 4, 17),
    activity() {
      if (!detail.parent.visible) return;
      const phase = motion.matches ? 0 : performance.now() / 620;
      bulbs.forEach(({ color }, i) => color.set('#ffc18b').multiplyScalar(.42 + .25 * (.5 + .5 * Math.cos((phase - i) * Math.PI / 2))));
    },
  };
}
