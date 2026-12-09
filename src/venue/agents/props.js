import { rng } from '../../render/textures.js';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';

export function dressAgency(scene, windows, { drawerX, drawerY, drawerLimit }) {
  dressing(scene, ({ box, cylinder, sphere, panel, graphic, label, pendant, ground }) => {
    const walnut = surface('#684c3a', { roughness: .54 });
    const darkWood = surface('#413128');
    const cream = surface('#a78c70');
    const brass = surface('#aa8a5b', { metalness: .34, roughness: .45 });
    const dark = surface('#363633');
    const green = surface('#415a50');
    const cushion = surface('#846256');
    const lamp = lit('#eccca0');
    const pool = graphic(128, 128, lightPool, { transparent: true });
    const night = graphic(1152, 216, skyline('civic'));

    for (const [i, x] of windows.entries()) {
      panel(night, x, 3.06, -5.251, 3.83, 1.43, [i / 3, (i + 1) / 3]);
      for (const dx of [-1.98, -.68, .68, 1.98]) box(walnut, x + dx, 3.06, -5.19, .072, 1.50, .11);
      for (const y of [2.29, 3.83]) box(walnut, x, y, -5.16, 4.11, .13, .16);
      box(brass, x, 2.37, -5.09, 3.98, .036, .043);
      box(walnut, x, .52, -2.842, 4.16, .62, .083);
      for (const dx of [-1.37, 0, 1.37]) {
        box(darkWood, x + dx, .52, -2.79, 1.24, .48, .06);
        box(green, x + dx, .52, -2.749, 1.08, .36, .037);
      }
      box(brass, x, .22, -2.746, 4.21, .041, .05);
      box(walnut, x, 4.53, -5.37, 3.86, .69, .080);
    }
    for (const side of [-1, 1]) {
      box(walnut, 14.48 * side, .78, -2.15, .12, 1.56, 10.63);
      box(brass, 14.39 * side, 1.56, -2.15, .071, .074, 10.63);
      for (let i = 0; i < 6; i++) {
        box(darkWood, 14.40 * side, .79, -6.39 + i * 1.67, .11, 1.12, 1.48);
        box(walnut, 14.325 * side, .79, -6.39 + i * 1.67, .08, .94, 1.30);
      }
    }
    for (const x of [-12.75, -4.5]) box(walnut, x, 3.48, -6.69, .19, 4.48, .40);
    for (const y of [1.43, 5.75]) box(walnut, -8.62, y, -6.69, 8.46, .14, .39);
    for (let i = 0; i < drawerLimit; i++) {
      const x = drawerX(i), y = drawerY(i);
      // 合批线脚退在交互抽屉前板之后。
      box(brass, x, y + .216, -6.625, .62, .029, .028);
      box(walnut, x + .312, y, -6.630, .037, .409, .039);
      box(dark, x, y, -6.678, .577, .39, .051);
    }
    for (let i = 0; i < 11; i++) {
      box(cream, -12.04 + i * .67, 1.59, -6.45, .32, .22, .28);
      box(brass, -12.04 + i * .67, 1.60, -6.30, .13, .054, .027);
    }

    for (const [x, z] of [[-8.8, -1.3], [-1.8, 2.25], [3.1, .05], [9.55, .15]]) {
      pendant(brass, lamp, x, x === -1.8 ? 6.70 : 6.30, z, 7.99, 1.1);
      ground(pool, x, .013, z, 7.3, 8.4);
    }
    for (const z of [-6.2, -1.7, 2.8, 7.3, 11.8]) {
      box(darkWood, 0, 8.13, z, 29.75, .22, .26);
      box(walnut, 0, 8.01, z, 29.6, .13, .37);
      box(lamp, 0, 7.932, z, 28.40, .03, .07);
    }
    for (const x of [-13.6, -7, -.4, 6.2, 12.8]) {
      box(walnut, x, 8.03, 2.3, .26, .19, 18.8);
      box(brass, x, 7.92, 2.3, .063, .027, 18.8);
    }

    const carpet = graphic(512, 768, (ctx, w, h) => {
      const random = rng(691);
      ctx.fillStyle = '#58403b'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 21000; i++) {
        ctx.fillStyle = i % 3 ? '#cf9b6b23' : '#241b1b45';
        ctx.fillRect(random() * w, random() * h, 1, 4);
      }
      for (const inset of [14, 30, 37]) {
        ctx.strokeStyle = inset === 30 ? '#af875b' : '#927463';
        ctx.lineWidth = inset === 14 ? 5 : 2;
        ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
      }
      for (let y = 82; y < h - 64; y += 67) for (const x of [54, w - 54]) {
        ctx.fillStyle = '#c1a37c';
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
        ctx.fillRect(-5, -5, 10, 10); ctx.restore();
      }
    }, { floor: true });
    ground(carpet, 2.11, .005, 5.63, 6.2, 11.8);
    ground(carpet, -5.27, .004, 2.80, 2.93, 5.81);
    for (let i = 0; i < 5; i++) {
      for (const side of [-1, 1]) box(brass, 2.10 + side * .15, .008, 2.70 + i * 1.35, .38, .011, .046)
        .rotation.y = side * .47;
    }

    for (const [x, z] of [[-10.5, 7.87], [11.20, 7.12]]) {
      for (const dx of [-1.46, 0, 1.46]) {
        box(darkWood, x + dx, .27, z, 1.28, .49, .81);
        box(cushion, x + dx, .53, z, 1.29, .19, .86);
        box(cushion, x + dx, .86, z + .40, 1.28, .55, .145).rotation.x = -.10;
        for (const side of [-1, 1]) box(walnut, x + dx + side * .62, .67, z + .03, .088, .076, .80);
      }
      const potX = x + (x < 0 ? -2.75 : 2.39), potZ = z - .13;
      cylinder(walnut, potX, .26, potZ, .73, .51, .73);
      cylinder(brass, potX, .50, potZ, .76, .068, .76);
      cylinder(dark, potX, .542, potZ, .63, .023, .63);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.399, radius = .18 + i % 4 * .072;
        const dx = Math.cos(a), dz = Math.sin(a), y = .92 + i % 5 * .14;
        const stalk = cylinder(green, potX + dx * radius / 2, (y + .52) / 2, potZ + dz * radius / 2, .034, y - .47, .034);
        stalk.rotation.z = -dx * .28;
        stalk.rotation.x = dz * .28;
        const leaf = sphere(i % 3 ? green : cream, potX + dx * radius, y, potZ + dz * radius, .45, .19, .20);
        leaf.rotation.y = -a; leaf.rotation.z = .35 + i % 3 * .18;
      }
    }

    const artwork = graphic(420, 300, (ctx, w, h) => {
      ctx.fillStyle = '#bfab89'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#667468'; ctx.fillRect(19, 20, w - 38, h - 40);
      ctx.fillStyle = '#d4af75'; ctx.beginPath(); ctx.arc(294, 114, 43, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = ['#a19477', '#88917b', '#6b8179', '#526b63', '#405950'][i];
        ctx.beginPath(); ctx.moveTo(20, 151 + i * 23); ctx.lineTo(94 + i * 30, 63 + i * 25);
        ctx.lineTo(236 + i * 20, 183 + i * 12); ctx.lineTo(400, 131 + i * 33);
        ctx.lineTo(400, 280); ctx.lineTo(20, 280); ctx.fill();
      }
    });
    box(walnut, -12.28, 7.16, -6.31, 2.42, 1.45, .20);
    panel(artwork, -12.28, 7.16, -6.20, 2.22, 1.25);
    box(walnut, -8.53, 7.04, -6.31, 2.75, 1.0, .18);
    panel(artwork, -8.53, 7.04, -6.209, 2.55, .81);
    const clock = graphic(256, 256, (ctx, w, h) => {
      const x = w / 2, y = h / 2;
      ctx.fillStyle = '#543b2b'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d4bc92'; ctx.beginPath(); ctx.arc(x, y, 111, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 30px system-ui';
      ctx.fillStyle = '#4b392c';
      for (let i = 1; i <= 12; i++) ctx.fillText(i, x + Math.sin(i * Math.PI / 6) * 84, y - Math.cos(i * Math.PI / 6) * 84);
      ctx.strokeStyle = '#4b392c'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(93, 104); ctx.lineTo(x, y); ctx.lineTo(159, 83); ctx.stroke();
    });
    box(brass, -3.25, 6.24, -6.56, 1.06, 1.06, .20);
    panel(clock, -3.25, 6.24, -6.45, .94, .94);
    label(2.06, .33, 11.20, 1.29, 7.56, '候客区', 'WAITING AREA', '#45352d');
  });
}
