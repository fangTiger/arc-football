import { rng } from '../../render/textures.js';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export const shopLamps = [[-7.35, 4.85, -.1], [-2.25, 6.15, 2.10], [7.25, 5.15, 2.2], [4.0, 6.18, 6.05]];

export function addShopWings(scene, bench) {
  dressing(scene, ({ box, cylinder, sphere, panel, graphic, label, pendant, ground }) => {
    const walnut = surface('#584033'), oak = surface('#896649'), black = surface('#2c3531');
    const brass = surface('#b7935e', { metalness: .42, roughness: .43 });
    const brassLight = lit('#ecc493'), steel = surface('#646c66', { metalness: .40, roughness: .49 });
    const teal = surface('#475c50'), fabric = surface('#87634e');
    const pool = graphic(192, 192, lightPool, { transparent: true });
    for (const [x, y, z] of shopLamps) {
      pendant(brass, brassLight, x, y, z, 7.63, 1.08);
      ground(pool, x, .013, z, 7.6, 7.1);
    }

    // 护墙上的两面橱窗分别朝向街口和沿街骑楼。
    const night = graphic(1280, 360, skyline('market'));
    box(walnut, 9.17, 4.66, -4.39, 4.91, 3.62, .28);
    panel(night, 9.17, 4.65, -4.23, 4.62, 3.33, [.03, .50]);
    for (const x of [6.79, 8.37, 9.95, 11.53]) box(walnut, x, 4.65, -4.17, .13, 3.58, .14);
    for (const y of [2.92, 5.54, 6.42]) box(oak, 9.17, y, -4.13, 4.92, .14, .24);
    box(brass, 9.17, 2.89, -4.035, 4.81, .044, .115);
    box(walnut, 11.98, 4.19, 1.81, .29, 4.15, 8.7);
    panel(night, 11.815, 4.19, 1.81, 8.38, 3.84, [.42, .99]).rotation.y = -Math.PI / 2;
    for (const z of [-2.48, -.34, 1.81, 3.96, 6.10]) box(walnut, 11.72, 4.19, z, .21, 4.07, .14);
    for (const y of [2.21, 5.33, 6.18]) box(oak, 11.66, y, 1.81, .33, .15, 8.73);
    box(brass, 11.58, 2.23, 1.81, .10, .055, 8.62);

    // 修配工作台保留活动砂轮和火花的位置，台面下增加抽屉与工具格。
    const [x, , z] = bench;
    box(walnut, x - .24, 1.67, z + .25, 4.25, .23, 1.67);
    box(oak, x - .24, 1.78, z + .25, 4.36, .067, 1.72);
    for (const side of [-1, 1]) {
      box(black, x + side * 1.64 - .24, .73, z + .24, .78, 1.44, 1.45);
      for (let i = 0; i < 3; i++) {
        const y = .44 + i * .36;
        box(steel, x + side * 1.64 - .24, y, z + .985, .71, .28, .08);
        box(brass, x + side * 1.64 - .24, y + .030, z + 1.042, .25, .040, .036);
      }
    }
    box(brass, x - .24, 1.535, z + 1.10, 4.23, .036, .076);
    box(walnut, -8.62, 3.38, -4.19, 4.38, 2.58, .61);
    box(black, -8.62, 3.38, -3.87, 4.21, 2.36, .041);
    for (const y of [2.42, 3.19, 4.01]) {
      box(oak, -8.62, y, -3.69, 4.05, .071, .46);
      for (let j = 0; j < 7; j++) {
        const px = -10.30 + .53 * j, height = .23 + .10 * (j % 3);
        box(j % 3 ? steel : teal, px, y + .051 + height / 2, -3.64, .38, height, .28);
        box(brass, px, y + .13, -3.49, .18, .043, .017);
      }
    }
    label(3.32, .52, -8.63, 5.08, -4.15, '磨钥匙工坊', 'KEY CUTTING', '#334237');

    // 右侧陈列厚钢保险箱，售后等候区朝向玻璃前柜。
    for (const [safeX, h] of [[7.76, 1.57], [9.16, 1.20]]) {
      const safeZ = -.65;
      box(walnut, safeX, .105, safeZ, 1.31, .21, 1.17);
      box(black, safeX, .22 + h / 2, safeZ, 1.24, h, 1.09);
      box(steel, safeX, .24 + h / 2, safeZ + .555, 1.10, h - .11, .083);
      box(brass, safeX + .37, .21 + h / 2, safeZ + .615, .064, .28, .074);
      cylinder(brass, safeX - .19, .28 + h / 2, safeZ + .628, .33, .092, .33).rotation.x = Math.PI / 2;
      cylinder(black, safeX - .19, .28 + h / 2, safeZ + .678, .26, .075, .26).rotation.x = Math.PI / 2;
      for (const y of [.43, h - .04]) box(brass, safeX + .47, y, safeZ + .629, .17, .11, .091);
    }
    label(2.57, .39, 8.44, 2.18, -.80, '锁具与保险箱', 'LOCKS & SAFES', '#334237');
    for (const x of [5.9, 7.21, 8.52]) {
      box(walnut, x, .25, 5.16, 1.24, .49, .96);
      box(fabric, x, .61, 5.16, 1.25, .24, 1.01);
      box(fabric, x, 1.01, 5.62, 1.22, .66, .18);
      box(oak, x + .62, .81, 5.21, .09, .088, .90);
    }
    cylinder(walnut, 9.71, .36, 4.77, 1.01, .71, 1.01);
    cylinder(oak, 9.71, .74, 4.77, 1.16, .105, 1.16);
    cylinder(walnut, 10.12, .32, 2.00, .80, .64, .80);
    cylinder(brass, 10.12, .61, 2.00, .87, .096, .87);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.399, r = .18 + i % 5 * .075, y = .88 + i % 6 * .13;
      const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
      const stem = cylinder(teal, 10.12 + dx / 2, (y + .62) / 2, 2 + dz / 2, .035, y - .61, .035);
      stem.rotation.z = -Math.atan2(dx, y - .62);
      stem.rotation.x = Math.atan2(dz, y - .62);
      sphere(teal, 10.12 + dx, y, 2 + dz, .48, .17, .22).rotation.y = a;
    }

    const rug = graphic(512, 448, (ctx, w, h) => {
      const random = rng(452);
      ctx.fillStyle = '#4d4a3a'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 8500; i++) {
        ctx.fillStyle = i % 2 ? '#d5a76d3a' : '#1d251c6a'; ctx.fillRect(random() * w, random() * h, 1, 3);
      }
      for (const margin of [10, 16, 31]) {
        ctx.strokeStyle = margin === 16 ? '#bd9464' : '#9e8060';
        ctx.lineWidth = margin === 16 ? 4 : 1; ctx.strokeRect(margin, margin, w - 2 * margin, h - 2 * margin);
      }
      ctx.strokeStyle = '#b7966888'; ctx.lineWidth = 2;
      for (let x = 68; x < w - 50; x += 75) for (let y = 68; y < h - 45; y += 76) {
        ctx.beginPath(); ctx.moveTo(x, y - 15); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 15);
        ctx.lineTo(x - 9, y); ctx.closePath(); ctx.stroke();
      }
    }, { floor: true });
    ground(rug, 2.02, .007, 5.87, 5.46, 5.43);
    ground(rug, 7.4, .007, 4.97, 4.94, 3.74);
  });
}
