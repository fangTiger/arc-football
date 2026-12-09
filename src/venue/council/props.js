import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export function dressCouncil(scene, seats) {
  const walnut = surface('#725041', { roughness: .72, emissive: '#36231c', emissiveIntensity: .32 });
  const bronze = surface('#b8925d', { metalness: .28, roughness: .57 });
  const dark = surface('#3b3033');
  const light = lit('#d7b385');
  const red = surface('#764044', { roughness: .94 });
  const set = dressing(scene, ({ box, cylinder, panel, graphic, pendant, ground }) => {
    const city = graphic(1280, 448, skyline('civic'));
    const flag = graphic(192, 272, (ctx, w, h) => {
      ctx.fillStyle = '#663c43';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c39a6f';
      ctx.lineWidth = 3;
      ctx.strokeRect(12, 10, w - 24, h - 23);
      ctx.translate(w / 2, h / 2 - 12);
      for (const y of [-34, 0, 34]) {
        ctx.save();
        ctx.translate(0, y);
        ctx.rotate(Math.PI / 4);
        ctx.strokeRect(-23, -23, 46, 46);
        ctx.restore();
      }
    });
    const pool = graphic(128, 128, lightPool, { transparent: true });

    // 只封后半圈的吊顶，前方保持开放，俯视时仍能看见整个会场。
    for (let i = 0; i < 14; i++) {
      const angle = (i - 6.5) * .166;
      const wall = (put, material, radius, y, ...size) => {
        const part = put(material, Math.sin(angle) * radius, y, -Math.cos(angle) * radius, ...size);
        part.rotation.y = -angle;
        return part;
      };
      const wallBox = (material, radius, y, ...size) => wall(box, material, radius, y, ...size);
      wallBox(walnut, 13.13, 5.94, 2.22, .38, .89);
      wallBox(bronze, 12.77, 5.69, 2.20, .09, .21);
      wallBox(dark, 12.38, 6.91, 2.27, .24, 2.54);
      wallBox(walnut, 12.2, 6.73, 1.77, .16, 2.04);
      wallBox(bronze, 11.14, 6.63, 1.87, .085, .085);
      wallBox(walnut, 13.37, 6.42, 2.15, .52, .22);
      if (i % 4 === 1 || i % 4 === 2) {
        wall(panel, city, 13.08, 3.7, 1.57, 1.91, [i / 14, (i + 1) / 14]);
        for (const y of [2.70, 4.69]) wallBox(walnut, 13.06, y, 1.76, .11, .17);
        wallBox(bronze, 13.04, 3.68, .078, 1.95, .09);
      } else {
        wall(panel, flag, 13.07, 3.76, .92, 1.64);
        wallBox(bronze, 13.02, 4.62, 1.16, .05, .083);
      }
      if (i % 2 === 0) {
        wallBox(bronze, 12.96, 3.19, .30, .49, .135);
        wallBox(light, 12.84, 3.30, .24, .18, .13);
      }
      if (i % 3 === 0) {
        const x = Math.sin(angle) * 11.95, z = -Math.cos(angle) * 11.95;
        pendant(bronze, light, x, 5.46, z, 6.69, .93);
        ground(pool, Math.sin(angle) * 8.7, .284, -Math.cos(angle) * 8.7, 5.1, 4.8);
      }
    }

    // 台口新线脚和讲台话筒避开正中的飞槌落点。
    cylinder(walnut, 0, .72, 0, 7.23, .12, 7.23);
    cylinder(walnut, 0, .79, 0, 7.37, .045, 7.37);
    box(red, 0, .315, 4.03, 1.84, .082, 1.58);
    box(bronze, 0, .362, 4.84, 1.96, .037, .059);
    for (const x of [-1.1, 1.1]) {
      box(walnut, x, 3.23, 1.34, .39, .07, .26);
      cylinder(dark, x, 3.47, 1.34, .055, .46, .055).rotation.x = -.24;
      box(dark, x, 3.69, 1.22, .111, .095, .23).rotation.x = -.24;
    }

    for (const { desk, face } of seats) {
      const { x, y, z } = desk.position;
      const { y: angle } = desk.rotation;
      const trim = (mat, dx, dy, dz, w, h, d) => {
        box(mat, x + dx * Math.cos(angle) + dz * Math.sin(angle), y + dy,
          z + dz * Math.cos(angle) - dx * Math.sin(angle), w, h, d).rotation.y = angle;
      };
      for (const side of [-1, 1]) trim(walnut, side * .97, .86, 0, .09, .16, 1.49);
      trim(walnut, 0, .83, .718, 1.96, .13, .087);
      trim(bronze, 0, .805, .768, 1.83, .032, .036);
      const { x: tx, z: tz } = face.position;
      box(walnut, tx, 1.30, tz, 1.42, .12, .34);
      box(walnut, tx, 1.55, tz - .10, .27, .49, .15);
      box(bronze, tx, 1.78, tz - .23, 1.91, .062, .11);
    }

    // 旁听席外侧分段栏杆，正中留出入口。
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const a = side * (.16 + i * .145);
        const x = 13.4 * Math.sin(a), z = 13.4 * Math.cos(a);
        box(walnut, x, .39, z, .076, .76, .076);
        if (i < 5) {
          const mid = a + side * .0725;
          box(bronze, 13.36 * Math.sin(mid), .76, 13.36 * Math.cos(mid), 1.97, .072, .10).rotation.y = mid;
        }
      }
    }
  });
  set.name = 'council-dressing';
}
