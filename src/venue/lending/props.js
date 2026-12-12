import * as THREE from 'three';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export function dressLendingHall(scene, { bronze, stone, dark }, windows) {
  dressing(scene, ({ box, cylinder, sphere, panel, graphic, label, ground }) => {
    const gilt = surface('#ba9862', { metalness: .38, roughness: .43 });
    const walnut = surface('#634b3b', { roughness: .52 });
    const cream = surface('#a7987e');
    const green = surface('#39524b');
    const reeded = surface('#2e433e');
    const light = lit('#eac391');
    const glass = new THREE.MeshBasicMaterial({ color: '#bad4c9', transparent: true, opacity: .10, depthWrite: false });
    const night = graphic(1440, 320, skyline('finance'));
    const pool = graphic(128, 128, lightPool, { transparent: true });

    for (const [i, x] of windows.entries()) {
      // 玻璃窗退进柱列后方，市场招牌和水箱保持在窗前。
      box(walnut, x, 3.72, -7.24, 7.10, 4.42, .20);
      panel(night, x, 3.78, -7.126, 6.78, 4.01, [i / 3, (i + 1) / 3]);
      for (const dx of [-3.42, -1.72, 0, 1.72, 3.42]) {
        box(walnut, x + dx, 3.77, -7.04, .102, 4.13, .19);
        box(gilt, x + dx, 3.77, -6.929, .027, 4.02, .035);
      }
      for (const y of [1.70, 3.08, 5.83]) box(walnut, x, y, -7.03, 7.0, .13, .22);
      box(stone, x, 1.63, -6.98, 7.19, .15, .47);
      box(reeded, x, .96, -7.10, 7.05, 1.23, .30);
      for (let i = 0; i < 6; i++) {
        const dx = -2.90 + i * 1.16;
        box(walnut, x + dx, .95, -6.93, 1.02, 1.03, .085);
        box(green, x + dx, .95, -6.88, .88, .89, .048);
      }

      // 窗后是装饰玻璃，柜台两侧的小隔断避开交接位置。
      box(gilt, x, 1.18, -1.256, 5.50, .037, .045);
      box(walnut, x, .17, -1.321, 5.3, .15, .105);
      for (const dx of [-2.46, 2.46]) {
        box(gilt, x + dx, 1.62, -2.08, .043, .73, .041);
        box(gilt, x + dx, 1.965, -2.42, .043, .039, .69);
        box(gilt, x + dx, 1.624, -2.76, .043, .70, .041);
        const divider = panel(glass, x + dx, 1.63, -2.42, .68, .64);
        divider.rotation.y = Math.PI / 2;
        divider.material.side = THREE.DoubleSide;
      }
      for (const i of [-1, 0, 1]) {
        box(gilt, x + i * 1.48, .52, -1.29, 1.31, .034, .041);
        box(gilt, x + i * 1.48, .32, -1.29, 1.31, .027, .039);
        box(gilt, x + i * 1.48, .71, -1.29, 1.31, .027, .039);
      }
    }
    for (const x of [-15.4, -12, -4, 4, 12, 15.4]) {
      for (const [y, size] of [[.32, .68], [.49, .55], [7.43, .57], [7.59, .74], [7.81, .86]]) {
        box(y === 7.59 ? gilt : cream, x, y, -6.86, size, .115, size + .23);
      }
      for (const dx of [-.104, 0, .104]) box(cream, x + dx, 3.92, -6.59, .035, 6.73, .053);
    }
    for (const side of [-1, 1]) for (const z of [-5.1, -3.30, -1.5, .3, 2.1]) {
      box(walnut, side * 15.48, 1.65, z, .09, 2.68, 1.55);
      box(green, side * 15.42, 1.65, z, .065, 2.36, 1.29);
      for (const y of [.48, 2.83]) box(gilt, side * 15.37, y, z, .04, .04, 1.36);
    }

    // 两层内收的藻井框提供间接暖光，吊灯使用低面数切面玻璃。
    for (const z of [-3.2, 4.4, 11.5]) for (const x of [-8, 0, 8]) {
      box(reeded, x, 8.69, z, 7.5, .12, 6.6);
      for (const side of [-1, 1]) {
        box(walnut, x + side * 3.57, 8.51, z, .32, .26, 6.42);
        box(walnut, x, 8.51, z + side * 3.04, 7.42, .26, .32);
        box(gilt, x + side * 3.38, 8.54, z, .060, .039, 5.74);
        box(gilt, x, 8.54, z + side * 2.86, 6.75, .039, .06);
      }
    }
    for (const x of [-10.8, -2.2, 6.25]) {
      const z = 2.7, y = 7.11;
      cylinder(bronze, x, 7.88, z, .082, 1.14, .082);
      cylinder(gilt, x, 7.27, z, 1.00, .12, 1.00);
      cylinder(bronze, x, y, z, 1.66, .13, 1.66);
      cylinder(light, x, y - .078, z, 1.46, .056, 1.46);
      sphere(light, x, y - .19, z, .46, .40, .46);
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6, dx = Math.cos(angle) * .71, dz = Math.sin(angle) * .71;
        const length = i % 2 ? .32 : .44;
        box(gilt, x + dx, y + .16, z + dz, .045, .30, .045);
        sphere(light, x + dx, y - length * .5, z + dz, .12, length, .12);
      }
      ground(pool, x, .013, z, 7.1, 9.1);
    }

    for (const [x, z, signX] of [[-13.75, 6.80, -13.75], [10.8, 7.10, 10.72]]) {
      for (const dx of [-1.27, 1.27]) box(dark, x + dx, .16, z, .20, .32, .64);
      box(walnut, x, .43, z, 3.23, .21, .77);
      box(green, x, .55, z - .03, 2.99, .12, .65);
      for (const dx of [-1.44, 1.44]) {
        box(bronze, x + dx, .55, z, .08, .65, .09);
        box(walnut, x + dx, .85, z, .13, .074, .77);
      }
      box(walnut, x, .82, z - .34, 3.15, .45, .12);
      box(gilt, x, 1.055, z - .34, 3.15, .042, .13);
      box(dark, signX, .05, 5.91, .62, .08, .52);
      box(gilt, signX, .59, 5.91, .078, 1.16, .079);
      box(walnut, signX, 1.24, 5.90, 1.14, .62, .091);
      label(1.06, .49, signX, 1.24, 5.953, '等候区', 'WAITING', '#354640');
    }

    // 档案柜沿右墙翻向大厅，前端留出座椅与柜台之间的通路。
    const archiveX = 14.75, archiveZ = 3.28;
    box(reeded, 15.9, 4.30, 7.72, .46, 8.6, 9.43);
    box(walnut, 15.57, .27, 7.72, .27, .54, 9.43);
    for (const z of [4.65, 7.70, 10.75]) {
      box(walnut, 15.61, 2.07, z, .18, 3.31, 2.84);
      box(green, 15.49, 2.08, z, .082, 3.07, 2.59);
      box(gilt, 15.41, 3.65, z, .055, .056, 2.77);
      box(gilt, 15.41, .51, z, .055, .056, 2.77);
      for (const dz of [-1.34, 1.34]) box(gilt, 15.41, 2.08, z + dz, .055, 3.18, .048);
      box(walnut, 15.48, 5.33, z, .28, 2.05, 2.39);
      panel(night, 15.319, 5.33, z, 2.19, 1.83).rotation.y = -Math.PI / 2;
      box(gilt, 15.30, 5.33, z, .14, 1.86, .048);
      box(cream, 15.27, 4.35, z, .31, .13, 2.47);
    }
    box(walnut, archiveX, 2.20, archiveZ, 1.00, 4.38, 6.35);
    box(reeded, archiveX - .515, 2.40, archiveZ, .06, 3.57, 5.88);
    for (const dz of [-3, -1, 1, 3]) box(gilt, archiveX - .58, 2.18, archiveZ + dz, .13, 4.25, .08);
    for (const [i, y] of [1.03, 1.86, 2.69, 3.52].entries()) {
      box(walnut, archiveX - .63, y - .31, archiveZ, .41, .115, 5.87);
      for (let j = 0; j < 18; j++) {
        const z = archiveZ - 2.71 + j * .32;
        const h = .31 + (i * 7 + j * 5) % 7 * .04;
        box([dark, cream, green, bronze][(i + j) % 4], archiveX - .67, y - .24 + h / 2, z, .37, h, .22);
        box(gilt, archiveX - .863, y - .088, z, .019, .05, .15);
      }
    }
    box(gilt, archiveX - .53, 4.38, archiveZ, .19, .08, 6.37);
    label(2.85, .44, archiveX - .68, 4.09, archiveZ, '市场档案', 'MARKET ARCHIVE', '#354640').rotation.y = -Math.PI / 2;
    for (const z of [archiveZ - 2.18, archiveZ + 2.18]) {
      box(reeded, 13.4, 1.10, z + 2.9, .88, .22, 1.58);
      for (const dz of [-.62, .62]) box(walnut, 13.4, .49, z + 2.9 + dz, .74, .97, .12);
      box(cream, 13.33, 1.225, z + 2.9, .67, .025, .84).rotation.y = -.12;
    }
    ground(pool, 13.6, .016, 5.2, 3.55, 7.1);
    const waitingMat = graphic(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#485b50'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#a49871';
      for (const inset of [13, 21]) ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
      ctx.fillStyle = '#9f9b731e';
      for (let x = 6; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
    }, { floor: true });
    ground(waitingMat, 11.2, .016, 7.42, 4.1, 4.48);
  });
}
