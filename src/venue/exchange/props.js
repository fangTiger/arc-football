import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export function dressExchange(scene, desks) {
  const bronze = surface('#aa8055', { metalness: .35, roughness: .52, emissive: '#332116', emissiveIntensity: .65 });
  const enamel = surface('#304a53');
  const timber = surface('#846050', { roughness: .67 });
  const ink = surface('#25363c');
  const paper = surface('#c4b69b');
  const amber = lit('#d7aa75');

  const set = dressing(scene, ({ box, panel, graphic, label, ground }) => {
    const city = graphic(1536, 512, skyline('finance'));
    for (const side of [-1, 1]) {
      panel(city, side * 25, 8.4, -15, 100, 29).rotation.y = -side * Math.PI / 2;
    }

    // 侧屏下沿留出贯通的低层回廊，屏幕上方由完整环灯接替吊灯。
    const pool = graphic(128, 128, lightPool, { transparent: true });
    for (const side of [-1, 1]) {
      const x = side * 17.4;
      box(enamel, x, 3.73, -.8, .55, .21, 26.4);
      box(bronze, x - .31 * side, 3.8, -.8, .05, .06, 26.4);
      for (const z of [-12, -6.6, -1.2, 4.2, 9.6, 15]) {
        box(enamel, x, 1.83, z, .62, 3.66, .64);
        box(bronze, x, .23, z, .8, .42, .81);
        box(amber, x - .32 * side, 2.2, z, .061, .88, .13);
        ground(pool, x - .88 * side, .018, z, 4.6, 6.8);
      }
    }
    ground(pool, 0, .018, -.2, 9.5, 8);
    label(3.1, .63, -8, 3.4, -16.35, '交易席 · 西', 'WEST DESKS', '#233036');
    label(3.1, .63, 8, 3.4, -16.35, '交易席 · 东', 'EAST DESKS', '#233036');

    desks.forEach(({ point, turn }, i) => {
      const item = (mat, dx, y, dz, w, h, d) => {
        const [x, z] = point(dx, dz);
        box(mat, x, y, z, w, h, d).rotation.y = turn;
      };
      item(timber, 0, 1.146, .747, 2.27, .084, .057);
      for (const x of [-.57, .57]) item(ink, x, 1.245, -.18, .28, .11, .23);
      item(ink, -.10, 1.209, .425, .75, .034, .245);
      for (const z of [.37, .425, .48]) item(enamel, -.10, 1.231, z, .64, .01, .023);
      item(ink, -.91, 1.235, .41, .27, .09, .32);
      item(timber, -.93, 1.302, .41, .084, .06, .3);
      item(paper, .91, 1.212, .39, .39, .031, .44);
      item(i % 3 ? enamel : bronze, .91, 1.234, .42, .29, .014, .31);
    });
  });
  set.name = 'exchange-dressing';
}
