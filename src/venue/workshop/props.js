import { rng } from '../../render/textures.js';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export function dressWorkshop(scene, { steel, frame, brass, warm, dark, teal, rust }) {
  dressing(scene, ({ box, cylinder, panel, graphic, label, pendant, ground }) => {
    const rubber = surface('#2b3b3d');
    const paint = surface('#aa864c');
    const edge = surface('#788b87', { metalness: .24 });
    const copper = surface('#aa7555');
    const pane = graphic(1280, 248, skyline('harbor'));
    const pool = graphic(128, 128, lightPool, { transparent: true });
    for (const [i, x] of [-9.67, -3.27, 3.13, 9.53].entries()) {
      panel(pane, x, 6.83, -6.88, 5.40, 1.56, [i * .25, (i + 1) * .25]);
      for (const dx of [-2.73, -.91, .91, 2.73]) box(frame, x + dx, 6.83, -6.78, .095, 1.72, .22);
      for (const y of [6.02, 7.65]) box(steel, x, y, -6.75, 5.56, .12, .24);
      box(edge, x, 6.04, -6.60, 5.52, .055, .21);
    }
    // 每跨一面玻璃、一面斜板，形成连续的锯齿形采光顶。
    for (const z of [-4.7, -1.65, 1.40]) {
      box(frame, 0, 7.83, z, 27.5, .12, 3.14).rotation.x = -.30;
      const skylight = panel(pane, 0, 8.29, z + 1.43, 27.5, .77);
      skylight.rotation.x = .17;
      for (const x of [-12.6, -6.2, .2, 6.6, 13]) {
        box(steel, x, 7.83, z, .16, .18, 3.14).rotation.x = -.30;
        box(frame, x, 8.29, z + 1.48, .11, .83, .14);
      }
      for (const y of [7.91, 8.67]) box(steel, 0, y, z + 1.5, 27.5, .12, .15);
    }
    for (const [x, z] of [[-6.0, -1.6], [-1.8, .15], [4.4, -2.0], [8.8, 3.75]]) {
      pendant(frame, warm, x, 5.27, z, 6.18, .93);
      ground(pool, x, .025, z, 5.8, 6.3);
    }

    const floor = graphic(768, 768, (ctx, w, h) => {
      const random = rng(345);
      ctx.fillStyle = '#354542'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9600; i++) {
        ctx.fillStyle = i % 2 ? '#bbc2af27' : '#15212435';
        ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1);
      }
      for (let y = 0; y < h; y += 100) {
        ctx.strokeStyle = '#1d2b2b55';
        ctx.strokeRect(0, y, w, 99);
      }
    }, { floor: true });
    ground(floor, 0, -.011, .2, 29.9, 25.9);
    const tread = graphic(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#374043'; ctx.fillRect(0, 0, w, h);
      for (let x = 12; x < w; x += 22) for (let y = 12; y < h; y += 21) {
        const side = (x + y) % 2 ? 1 : -1;
        ctx.strokeStyle = '#222b2b'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 8, y + side * 5); ctx.stroke();
        ctx.strokeStyle = '#697475'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x + 8, y + side * 5 - 2); ctx.stroke();
      }
    }, { floor: true });
    for (const [x, z, w, d] of [[-1.94, 3.0, 4.65, 1.3], [5.25, -2.40, 8.6, 1.22], [7.68, 6.42, 4.09, 2.8]]) {
      ground(tread, x, .017, z, w, d);
      for (const side of [-1, 1]) {
        box(paint, x + side * (w / 2 + .06), .01, z, .079, .016, d);
        box(paint, x, .01, z + side * d / 2, w + .10, .016, .078);
      }
    }
    for (const x of [1.05, 3.12, 5.19, 7.25, 9.31]) {
      box(edge, x, .024, 1.68, .07, .026, .42).rotation.y = .42;
      box(edge, x + .15, .024, 1.68, .07, .026, .42).rotation.y = -.42;
    }

    const monitor = graphic(384, 232, (ctx, w, h) => {
      ctx.fillStyle = '#112725'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#3b6259'; ctx.lineWidth = 2;
      for (let x = 18; x < w; x += 29) ctx.strokeRect(x, 18, 1, h - 36);
      for (let y = 18; y < h; y += 29) ctx.strokeRect(18, y, w - 36, 1);
      ctx.strokeStyle = '#98cfaf'; ctx.lineWidth = 5;
      ctx.beginPath();
      for (const [x, y] of [[18, 141], [71, 141], [89, 91], [124, 167], [159, 78], [198, 141], [268, 141], [285, 112], [324, 141], [367, 141]]) ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = '#83b6a1'; ctx.fillRect(25, 32, 71, 13); ctx.fillRect(115, 32, 36, 13);
    });
    for (const [x, y, z] of [[-3.52, 1.58, .42], [-4.18, 1.68, -5.92], [11.0, 2.67, -5.9], [12.26, 2.67, -5.9]]) {
      box(dark, x, y, z, 1.11, .69, .15);
      box(steel, x, y - .35, z, .22, .24, .19);
      panel(monitor, x, y + .015, z + .08, .99, .53);
      box(rubber, x, y - .40, z + .46, .89, .088, .33);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
        box(edge, x - .35 + i * .085, y - .35, z + .35 + row * .09, .065, .027, .06);
      }
    }
    box(dark, 5.2, 4.17, -4.70, 8.4, .19, .33);
    box(copper, 5.2, 4.13, -4.51, 8.34, .035, .049);
    for (let i = 0; i < 27; i++) box(steel, 1.28 + i * .30, 4.17, -4.513, .065, .16, .049);
    for (const x of [1.12, 3.16, 5.20, 7.24, 9.28]) {
      box(dark, x, 3.67, -4.64, .10, .94, .21);
      box(copper, x, 3.69, -4.52, .026, .89, .034);
    }

    // 零件架只加箱沿、分隔和标签，前方验货动线保持空开。
    for (let i = 0; i < 9; i++) {
      const x = -10.03 + i % 3 * .96, y = .73 + Math.floor(i / 3) * 1.03;
      box(edge, x, y + .225, -1.55, .76, .055, .081);
      box(dark, x, y + .11, -1.505, .29, .058, .045);
      for (let j = 0; j < 4; j++) cylinder(i % 2 ? copper : steel, x - .245 + j * .16, y + .25, -1.91, .12, .11, .14);
    }
    for (let i = 0; i < 11; i++) {
      const x = -8.09 + i * .43, y = 3.72 - i % 3 * .22;
      cylinder(brass, x, y, -6.59, .13, .08, .13);
      box(edge, x, y - .19, -6.52, .059, .38, .16).rotation.z = i % 2 ? .29 : -.29;
    }
    for (const [x, material] of [[-5.9, rust], [-5.02, teal], [-2.47, rust]]) {
      box(material, x, 1.35, -5.31, .73, .30, .49);
      box(edge, x, 1.51, -5.31, .77, .045, .53);
      box(dark, x, 1.37, -5.057, .24, .06, .035);
    }
    const drawing = graphic(384, 256, (ctx, w, h) => {
      ctx.fillStyle = '#314d5b'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#9ab7ba4d';
      for (let x = 16; x < w; x += 16) ctx.strokeRect(x, 16, 1, h - 32);
      for (let y = 16; y < h; y += 16) ctx.strokeRect(16, y, w - 32, 1);
      ctx.strokeStyle = '#b9d9d1'; ctx.lineWidth = 3;
      ctx.strokeRect(55, 53, 122, 135); ctx.strokeRect(221, 72, 100, 95);
      ctx.strokeRect(68, 69, 95, 102);
      for (const x of [115, 271]) {
        ctx.beginPath(); ctx.arc(x, 119, 27, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeRect(43, 205, 143, 12); ctx.strokeRect(216, 205, 117, 12);
    });
    for (const [x, z] of [[-1.9, -6.92], [11.4, -6.91]]) {
      box(frame, x, 3.36, z, 2.17, 1.93, .19);
      panel(drawing, x, 3.40, z + .103, 1.99, 1.19);
      if (x < 0) label(1.99, .40, x, 2.60, z + .11, '装配图纸', 'ASSEMBLY DRAWINGS', '#304955');
    }
  });
}
