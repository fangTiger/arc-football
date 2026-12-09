import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export function dressDock(scene) {
  const steel = surface('#435863', { metalness: .26 });
  const concrete = surface('#576068');
  const yellow = surface('#b59a5a');
  const rope = surface('#917755');
  const timber = surface('#657679', { emissive: '#263337', emissiveIntensity: .36 });
  const glass = lit('#b79b6c'), lamp = lit('#cdb188');
  const hull = surface('#263340', { emissive: '#171f2d', emissiveIntensity: .36 });
  const red = lit('#b55f52'), green = lit('#6eaa92');
  const set = dressing(scene, ({ box, cylinder, panel, graphic, label, ground }) => {
    const city = graphic(1536, 420, skyline('harbor'));
    city.fog = false;
    city.color.set('#aab8c7');
    panel(city, -7, 10.5, -66, 142, 24);

    const pool = graphic(128, 128, lightPool, { transparent: true });
    const reflection = graphic(256, 192, (ctx, w, h) => {
      for (let i = 0; i < 24; i++) {
        const y = (i + 1) * h / 25, x = w * .5 + Math.sin(i * 2.1) * w * .20;
        const width = w * (.09 + i * .022);
        const fade = ctx.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
        fade.addColorStop(0, '#c7a97900');
        fade.addColorStop(.5, i % 3 ? '#cfac7165' : '#a2c5b65d');
        fade.addColorStop(1, '#c7a97900');
        ctx.fillStyle = fade;
        ctx.fillRect(x - width / 2, y, width, 2 + i % 3);
      }
    }, { transparent: true });
    for (const [x, z, length] of [[-27, -29, 9], [-38, -48, 13], [-12, -47, 12]]) {
      box(hull, x, -.24, z, length, 1.02, 2.75);
      box(steel, x + length * .22, .67, z, length * .25, .91, 1.96);
      box(glass, x + length * .22, .79, z + 1.00, length * .17, .23, .038);
      box(red, x - length * .41, .36, z + .99, .14, .12, .078);
      box(green, x + length * .45, .36, z + .99, .14, .12, .078);
      ground(reflection, x, -.727, z + 6, length * 1.26, 10);
    }

    // 留出两处系缆开口与岸轨轮距，栏杆停在灯柱之外。
    for (const [start, end] of [[-23, -13], [-9.2, 7.8], [11.3, 23]]) {
      const span = end - start;
      for (const y of [.43, .84]) box(steel, -5.61, y, (start + end) / 2, .075, .069, span);
      const count = Math.ceil(span / 2.5);
      for (let i = 0; i <= count; i++) {
        const z = start + span * i / count;
        box(steel, -5.61, .43, z, .08, .86, .08);
        box(yellow, -5.61, .894, z, .113, .078, .115);
      }
    }
    for (const z of [-10.8, 10.65]) {
      cylinder(concrete, -5.77, .062, z, .53, .09, .56);
      cylinder(steel, -5.77, .27, z, .33, .42, .35);
      cylinder(yellow, -5.77, .48, z, .46, .115, .44);
      for (let i = 0; i < 3; i++) {
        box(rope, -5.5 + i * .05, .105, z + .42 + i * .15, .58 - i * .12, .046, .09)
          .rotation.y = -.36 + i * .27;
      }
    }

    // 值班小屋在后侧堆场边，行车道与吊具落点均留空。
    const x = 20.4, z = -13.6;
    box(concrete, x, .14, z, 4.42, .28, 3.35);
    box(timber, x, 1.40, z, 4.04, 2.48, 2.96);
    box(steel, x, 2.66, z, 4.31, .18, 3.22);
    box(yellow, x, 2.47, z + 1.58, 4.27, .09, .16);
    box(steel, x + 1.18, 1.19, z + 1.49, .85, 1.84, .08);
    box(yellow, x + 1.42, 1.17, z + 1.55, .08, .09, .06);
    box(steel, x - .52, 1.56, z + 1.52, 2.14, .87, .11);
    box(glass, x - .52, 1.58, z + 1.584, 1.94, .68, .031);
    for (const offset of [-1.13, -.52, .09]) box(steel, x + offset, 1.58, z + 1.605, .065, .69, .052);
    box(steel, x - .52, 1.17, z + 1.60, 2.14, .1, .21);
    // 牌面向高机位抬起，檐下窗扇仍保持完整。
    for (const dx of [-1.4, 1.4]) box(steel, x + dx, 2.26, z + 1.62, .10, .10, .35);
    box(steel, x, 2.28, z + 1.80, 3.73, .78, .10).rotation.x = -.42;
    label(3.65, .72, x, 2.30, z + 1.86, '港务值班', 'PORT WATCH', '#293b41').rotation.x = -.42;
    ground(pool, x -.24, .022, z + 2.71, 5, 3.8);

    for (const [lx, lz] of [[-5.76, 15.53], [21.78, 1.98]]) {
      cylinder(steel, lx, 2.5, lz, .125, 5, .125);
      box(concrete, lx, .18, lz, .35, .34, .35);
      box(steel, lx + .21, 4.96, lz, .65, .13, .24);
      box(lamp, lx + .39, 4.87, lz, .30, .075, .19);
      ground(pool, lx + .39, .023, lz, 5.4, 5.8);
    }

    // 边线与斜纹均贴地，保持堆区原有标牌的阅读空间。
    for (const [mx, mz] of [[-4.08, 12], [20.35, -6.2], [20.35, 3.1]]) {
      for (let i = 0; i < 6; i++) {
        box(yellow, mx, .047, mz + (i - 2.5) * .41, .63, .018, .077).rotation.y = -.65;
      }
    }
  });
  set.name = 'dock-dressing';
}
