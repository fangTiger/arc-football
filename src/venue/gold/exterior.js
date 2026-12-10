import * as THREE from 'three';
import { t } from '../../world/i18n-city-common.js';
import { box, cyl, glowBillboards, glowTex, lightPool, neon, panel, prism, signTex } from '../../world/kit.js';
import { archFace, entranceSteps, facadeMaterial, frontagePeople } from '../../world/landmark-frontage.js';

function jewelleryWindow(group, x, stone, brass, shade) {
  group.add(archFace(x, 3.5, 10.42, 9.8, 15, 10.3, stone, .5),
    archFace(x, 3.74, 10.94, 8.78, 14.35, 9.9, brass),
    archFace(x, 3.99, 11.13, 8.24, 13.74, 9.7, neon('#bd8658', .70)),
    archFace(x, 5.65, 11.3, 7.75, 11.8, 7.96, neon('#edb675', 1.24)),
    box(8.7, .69, 1.04, stone, x, 3.34, 11),
    box(8.33, .22, .96, brass, x, 4.12, 11.1),
    box(8.15, .35, .23, brass, x, 12.43, 11.5),
    box(7.67, .18, .24, neon('#ffe0a5', 1.48), x, 12.17, 11.53),
    box(.16, 4.86, .24, brass, x, 12.59, 11.5));
  for (const side of [-1, 1]) {
    group.add(box(2.78, .18, .46, shade, x + side * 1.78, 5.05, 11.52),
      box(2.55, .18, .36, neon('#e3bc80', .77), x + side * 1.78, 5.22, 11.52));
  }
  // 每扇窗内陈列一个项链胸像和一组错落的戒托与金条。
  const bust = [[-.93, 0], [.93, 0], [.9, 1.2], [.44, 2.42], [-.44, 2.42], [-.9, 1.2]];
  const figure = new THREE.Mesh(prism(bust, .18), shade);
  figure.position.set(x - 1.73, 5.42, 11.45);
  group.add(figure);
  const necklace = neon('#f4d198', .88);
  for (const side of [-1, 1]) {
    const chain = box(.11, .93, .12, necklace, x - 1.73 + side * .28, 6.56, 11.75);
    chain.rotation.z = side * -.57;
    group.add(chain);
  }
  const pendant = box(.32, .36, .15, necklace, x - 1.73, 6.28, 11.76);
  pendant.rotation.z = Math.PI / 4;
  group.add(pendant, box(1.08, 1.35, .2, shade, x + 2.18, 5.36, 11.52));
  for (let i = 0; i < 3; i++) {
    group.add(box(.85, .24, .28, i === 2 ? necklace : brass, x + .85 + i * .56, 5.49 + i * .61, 11.74));
  }
}

function goldCrown(group, masonry, shade, limestone, bronze, brass, gold) {
  // 把灯冠放进默认总览中两座金融塔楼之间的视线缝隙。
  const x = -6.6, z = -20.8;
  const crown = new THREE.Group();
  crown.name = '金冠';
  group.add(box(14, 48, 12.4, masonry, x, 1.68, z + 2),
    box(16.2, 1.38, 14.1, bronze, x - .1, 25.32, z + 2),
    box(16.6, .24, 14.3, gold, x - .1, 26.62, z + 2),
    box(14.2, 3.35, .44, shade, x, 34.65, z + 8.24),
    box(14.3, .23, .42, brass, x, 37.87, z + 8.39),
    box(16, .74, 14.9, bronze, x, 45.6, z + 1.5),
    box(16.5, 1.05, 15, limestone, x, 49.35, z + 1.5),
    box(16.7, .34, 15.3, gold, x, 50.42, z + 1.5),
    box(12.3, 7.25, 12, shade, x, 50.76, z),
    box(14.5, .49, 14.3, gold, x, 57.97, z),
    crown);
  for (const side of [-1, 1]) {
    const edge = x + side * 6.92;
    group.add(box(.25, 25.5, .24, brass, edge, 22.9, z + 8.26),
      box(.22, 18.7, .22, brass, edge, 29.7, z - 4.27),
      box(.35, 6.85, .3, gold, x + side * 5.3, 51.02, z + 6.08));
  }
  for (let i = -3; i <= 3; i++) {
    const inset = Math.abs(i) * 1.5;
    group.add(box(.22, 14.2 - inset, .25, brass, x + i * 1.65, 27.13 + inset, z + 8.43));
  }
  const lift = 4.7;
  group.add(box(14.2, lift, 13.7, bronze, x, 58.35, z),
    box(14.6, .29, .26, gold, x, 61.4, z + 6.93),
    box(.26, .29, 14.05, gold, x + 7.15, 61.4, z));
  const litMetal = neon('#e6ab67', 1.04);
  const pale = neon('#ffcf86', 1.38);
  const tiers = [
    [7.8, 7.9, 1.15, 58.46, bronze], [7.87, 7.87, .39, 59.61, pale],
    [7.12, 7.82, 2.42, 60, litMetal], [5.72, 7.12, 2.25, 62.42, litMetal],
    [3.25, 5.72, 2.48, 64.67, litMetal], [.85, 3.25, 1.92, 67.15, bronze],
    [.82, 1.16, .44, 68.95, pale], [.09, .84, 3.02, 69.39, gold],
  ];
  for (const [top, base, h, y, material] of tiers) {
    const tier = cyl(top, base, h, material, x, y + lift, z, 12);
    tier.rotation.y = Math.PI / 12;
    crown.add(tier);
  }
  // 每面灯鼓各三扇窄窗，穹顶瓦肋沿十二个折面收拢。
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    for (const offset of [-3.7, 0, 3.7]) {
      const window = box(2.7, 4.48, .13, gold,
        x + 6.18 * Math.sin(angle) + offset * Math.cos(angle), 52.21,
        z + 6.18 * Math.cos(angle) - offset * Math.sin(angle));
      window.rotation.y = angle;
      group.add(window);
    }
  }
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    for (const [rt, rb, height, y] of tiers.slice(2, 6)) {
      const r = (rt + rb) / 2;
      const rib = box(.22, Math.hypot(height, rb - rt), .22, pale, x + r * sin, y, z + r * cos);
      rib.position.y = y + lift + height / 2;
      rib.rotation.set(-Math.atan2(rb - rt, height), angle, 0, 'YXZ');
      crown.add(rib);
    }
  }
  const halo = glowBillboards([['#ffb563', 31, x, 70, z + 1, .32], ['#ffcc83', 11, x, 75.5, z, .34]]);
  halo.userData.bigGlow = true;
  halo.raycast = () => {};
  group.add(halo);
  const material = new THREE.MeshBasicMaterial({
    map: glowTex(), color: '#ffcb89', blending: THREE.AdditiveBlending, transparent: true,
    side: THREE.DoubleSide, opacity: .28, depthWrite: false,
  });
  const beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.8, 20), material, 2);
  const transform = new THREE.Matrix4();
  beam.setMatrixAt(0, transform.makeTranslation(x, 82, z));
  beam.setMatrixAt(1, transform.makeRotationY(Math.PI / 2).setPosition(x, 82, z));
  beam.userData.bigGlow = true;
  beam.raycast = () => {};
  group.add(beam);
}

export function buildGold(quality) {
  const group = new THREE.Group(), frontage = new THREE.Group();
  // 西移立面与铺装，给原地块东侧的金融裙房留出间隔。
  frontage.position.x = -13;
  group.add(frontage);
  const masonry = facadeMaterial('#5b524e', '#493e36');
  const limestone = facadeMaterial('#907e68', '#745b45', .74);
  const shade = facadeMaterial('#352b2b', '#36251e');
  const paving = facadeMaterial('#4b403c', '#372d29');
  const bronze = facadeMaterial('#977052', '#735139', .62);
  const brass = neon('#d4a36b', .72), gold = neon('#ffca81', 1.19);
  const carpet = facadeMaterial('#852f3c', '#74313a', .8);
  frontage.add(box(39.5, .31, 39, paving, 0, 0, 3.5),
    box(35.5, 21.8, 25, masonry, 0, 1.68, -2.1),
    box(36.25, 1.06, 25.55, limestone, 0, 19.95, -2.13),
    box(37.4, 1.0, 26.4, shade, 0, 22.66, -2.1),
    box(36.3, .46, 25.7, limestone, 0, 23.66, -2.22),
    box(30.2, 1.3, 19, masonry, 0, 24.12, -4.1));

  for (const [y, light] of [[2.33, brass], [19.88, gold], [22.9, gold], [24.12, brass]]) {
    for (const side of [-1, 1]) {
      frontage.add(box(36.9, .21, .27, light, 0, y, -2.11 + side * 13.06),
        box(.26, .21, 26.12, light, side * 18.42, y, -2.11));
    }
  }
  for (let x = -16.5; x <= 16.5; x += 1.5) {
    frontage.add(box(.69, .34, .35, limestone, x, 22.36, 10.88));
  }
  for (const side of [-1, 1]) {
    jewelleryWindow(frontage, side * 10.8, limestone, bronze, shade);
    for (const x of [side * 5.65, side * 17]) {
      frontage.add(box(1.62, .75, 2.18, limestone, x, 1.65, 12.63),
        cyl(.56, .66, 16.28, limestone, x, 2.35, 12.63, 12),
        cyl(.88, .7, .42, bronze, x, 18.6, 12.63, 12),
        box(1.64, .48, 1.72, limestone, x, 19.02, 12.63),
        box(.19, 12.8, .24, brass, x - side * .28, 4.25, 13.18));
    }
    // 拱形侧窗维持转角的光层，明暗梯度从基座向楼冠收敛。
    for (const z of [-10, -2.5, 5]) {
      const frame = archFace(0, 4, 0, 5.85, 13.5, 10.6, bronze);
      const glass = archFace(0, 4.27, .19, 5.13, 12.94, 10.2, neon('#c7986a', .48));
      for (const mesh of [frame, glass]) {
        mesh.rotation.y = side * Math.PI / 2;
        mesh.position.set(side * (17.82 + mesh.position.z), mesh.position.y, z);
        frontage.add(mesh);
      }
      frontage.add(box(.22, 14.8, .5, limestone, side * 17.99, 3.75, z + 3.3));
    }
  }
  const wash = new THREE.MeshBasicMaterial({
    color: '#e4ab73', map: glowTex(), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: .25,
  });
  for (const x of [-16.9, -5.7, 5.7, 16.9]) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 15), wash);
    beam.position.set(x, 8.35, 13.31);
    beam.raycast = () => {};
    frontage.add(beam);
    frontage.add(box(.66, .22, .85, shade, x, 1.69, 13.7));
  }
  frontage.add(archFace(0, 1.65, 10.48, 10.6, 16.9, 11.1, shade, .88),
    archFace(0, 1.7, 11.39, 8.9, 15.8, 10.7, bronze),
    archFace(0, 1.72, 11.58, 8.1, 14.95, 10.1, neon('#c3936b', .63)),
    box(.22, 12.2, .25, shade, 0, 1.67, 11.81),
    box(11.8, .85, 7.65, bronze, 0, 8.72, 13.75),
    box(12.25, .17, .22, gold, 0, 9.24, 17.65),
    box(10.7, .12, 7.1, brass, 0, 8.61, 13.75));
  for (const x of [-4.6, 4.6]) {
    frontage.add(box(.19, 6.67, .28, bronze, x, 1.91, 17.16),
      cyl(.33, .4, .34, bronze, x, 1.65, 17.16, 8));
  }
  const sign = panel(signTex([{ text: () => t('citySignGold'), color: '#ffe3a8', blur: 0 }],
    { w: 840, h: 160, bg: '#37241d', border: '#94613f', font: '750 102px system-ui,sans-serif', glow: 0 }), 17.6, 3.35, 1.38);
  sign.position.set(0, 20.98, 11.14);
  frontage.add(sign);

  const front = 22.85, back = 10.5;
  entranceSteps(frontage, limestone, brass, 22, front, back);
  for (let i = 0; i < 4; i++) {
    const nose = front - i * 1.06;
    frontage.add(box(4.46, .046, nose - back + .09, carpet, 0, .66 + i * .34, (nose + back) / 2),
      box(4.48, .337, .035, carpet, 0, .33 + i * .34, nose + .09));
    for (const x of [-2.06, 2.06]) {
      frontage.add(box(.09, .02, nose - back + .1, brass, x, .70 + i * .34, (nose + back) / 2));
    }
  }
  for (const x of [-12.85, 12.85]) {
    frontage.add(box(1.3, .57, 1.35, bronze, x, .31, 19.35),
      cyl(.37, .54, 3.29, shade, x, .88, 19.35, 8),
      cyl(.44, .52, 2.57, gold, x, 1.37, 19.35, 8),
      cyl(.58, .51, .24, bronze, x, 3.94, 19.35, 8));
    const pool = lightPool('#ffc481', 4.5, .69);
    pool.position.set(frontage.position.x + x, .36, 19.35);
    group.add(pool);
  }
  if (quality !== 'low') {
    frontagePeople(frontage, [
      { x: -3.5, y: 1.68, z: 16.6, yaw: -.32, coat: '#823e46', skin: '#a98165' },
      { x: 5.6, y: 1.34, z: 20.35, yaw: 2.62, coat: '#696876', skin: '#bd9276' },
    ]);
  }
  const pool = lightPool('#ffbc77', 23, 1.08);
  pool.position.set(frontage.position.x, .37, 18.4);
  group.add(pool);
  goldCrown(group, masonry, shade, limestone, bronze, brass, gold);

  return { group, anchor: new THREE.Vector3(0, 20, 0), hub: new THREE.Vector3(0, 5, 9), frontage: 23 };
}
