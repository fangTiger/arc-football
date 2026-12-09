import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export function dressExchange(scene, desks) {
  const bronze = surface('#aa8055', { metalness: .35, roughness: .52, emissive: '#332116', emissiveIntensity: .65 });
  const enamel = surface('#304a53');
  const timber = surface('#846050', { roughness: .67 });
  const ink = surface('#25363c');
  const paper = surface('#c4b69b');
  const amber = lit('#d7aa75');

  const set = dressing(scene, ({ box, panel, graphic, label, pendant, ground }) => {
    const city = graphic(1536, 512, skyline('finance'));
    for (const side of [-1, 1]) {
      panel(city, side * 25, 8.4, -15, 100, 29).rotation.y = -side * Math.PI / 2;
    }

    // 幕墙内的二层回廊，压低亮度以保留行情屏的对比。
    for (const side of [-1, 1]) {
      const x = side * 15.75;
      box(enamel, side * 16.65, 6.1, .5, 1.82, .30, 28);
      box(timber, x, 6.22, .5, .16, .32, 28);
      box(bronze, x, 7.19, .5, .081, .076, 28);
      box(enamel, x, 6.55, .5, .061, .065, 28);
      for (let z = -12.5; z <= 14; z += 1.5) box(bronze, x, 6.76, z, .052, .91, .055);
      for (const z of [-12.8, -3.5, 5.8, 15]) {
        box(enamel, side * 16.92, 7.55, z, .6, 15.1, .54);
        for (const y of [.42, 6.05, 14.36]) box(bronze, side * 16.92, y, z, .82, .25, .78);
      }
    }

    // 将灯槽挂在座区上方，中央通道的光池错开翻牌立柱。
    const pool = graphic(128, 128, lightPool, { transparent: true });
    for (const z of [-5, 2.5, 10]) {
      ground(pool, 0, .018, z, 7.8, 7.9);
      for (const x of [-9.3, 9.3]) {
        box(timber, x, 15.68, z, 5.4, .17, 1.35);
        box(amber, x, 15.57, z, 4.83, .044, .086);
        pendant(bronze, amber, x, z < 0 ? 15.02 : 14.38, z, 15.58, 1.16);
        ground(pool, x, .018, z, 7, 6.4);
      }
    }

    for (const x of [-13.1, -9, 9, 13.1]) {
      const z = -14 + 3.2 * (x / 15.5) ** 2 - .24;
      box(enamel, x, 2.27, z, .43, 4.31, .54);
      box(bronze, x, 4.08, z, .73, .16, .74);
      box(timber, x, 2.14, z + .28, .23, 3.3, .07);
    }
    label(3.1, .63, -7.4, 3.22, -12.94, '交易席 · 西', 'WEST DESKS', '#233036');
    label(3.1, .63, 7.4, 3.22, -12.94, '交易席 · 东', 'EAST DESKS', '#233036');

    desks.forEach(({ point, turn }, i) => {
      const item = (mat, dx, y, dz, w, h, d) => {
        const [x, z] = point(dx, dz);
        box(mat, x, y, z, w, h, d).rotation.y = turn;
      };
      item(timber, 0, 1.146, .747, 2.67, .084, .057);
      for (const x of [-.57, .57]) item(ink, x, 1.245, -.18, .28, .11, .23);
      item(ink, -.10, 1.209, .425, .75, .034, .245);
      for (const z of [.37, .425, .48]) item(enamel, -.10, 1.231, z, .64, .01, .023);
      item(ink, -1.05, 1.235, .41, .27, .09, .32);
      item(timber, -1.10, 1.302, .41, .084, .06, .3);
      item(paper, .95, 1.212, .39, .39, .031, .44);
      item(i % 3 ? enamel : bronze, .95, 1.234, .42, .29, .014, .31);
    });
  });
  set.name = 'exchange-dressing';
}
