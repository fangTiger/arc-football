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
    const ceilingLight = lit('#c3a181');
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
    box(walnut, -14.48, .78, -2.9, .12, 1.56, 9.35);
    box(brass, -14.39, 1.56, -2.9, .071, .074, 9.35);
    for (let i = 0; i < 6; i++) {
      box(darkWood, -14.40, .79, -6.6 + i * 1.52, .11, 1.12, 1.39);
      box(walnut, -14.325, .79, -6.6 + i * 1.52, .08, .94, 1.23);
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
    for (const z of [-6.2, -1.7, 2.8, 7.3, 11.8, 16.3, 20.8, 25.3]) {
      box(darkWood, 0, 8.13, z, 29.75, .22, .26);
      box(walnut, 0, 8.01, z, 29.6, .13, .37);
      box(ceilingLight, 0, 7.932, z, 28.40, .03, .061);
    }
    for (const x of [-13.6, -7, -.4, 6.2, 12.8]) {
      box(walnut, x, 8.03, 9.03, .26, .19, 32.42);
      box(brass, x, 7.92, 9.03, .063, .027, 32.42);
    }
    // 从近端看得到浅色凹格、双道木边和回风格栅。
    const ceilingPanels = [
      surface('#6e6050', { emissive: '#342719', emissiveIntensity: .54 }),
      surface('#655a51', { emissive: '#302522', emissiveIntensity: .51 }),
    ];
    for (const [row, z] of [.55, 5.05, 9.55, 14.05, 18.55, 23.05].entries()) {
      for (const [column, x] of [-10.30, -3.70, 2.90, 9.50].entries()) {
        box(ceilingPanels[(row + column) % ceilingPanels.length], x, 8.093, z, 5.97, .088, 3.99);
        for (const side of [-1, 1]) {
          box(walnut, x, 8.025, z + side * 1.89, 5.96, .096, .11);
          box(walnut, x + side * 2.932, 8.025, z, .10, .096, 3.78);
          box(brass, x, 8.045, z + side * 1.76, 5.67, .034, .044);
          box(brass, x + side * 2.815, 8.045, z, .044, .034, 3.52);
        }
        if (column !== 2) continue;
        box(darkWood, x, 8.009, z, 1.58, .079, .47);
        for (let slat = 0; slat < 9; slat++) {
          box(brass, x - .68 + slat * .17, 7.967, z, .060, .027, .33);
        }
      }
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

export function dressServiceWing(scene, wallX) {
  const wing = dressing(scene, ({ box, cylinder, sphere, panel, graphic, label, pendant, ground }) => {
    const plaster = surface('#6c6054'), dark = surface('#343533');
    const walnut = surface('#665241'), bronze = surface('#a1845c', { metalness: .38, roughness: .43 });
    const cushioned = surface('#6d5449'), enamel = surface('#82968d', { roughness: .37, metalness: .22 });
    const warm = lit('#e5b881'), status = lit('#a0c6b5');
    const night = graphic(1280, 352, skyline('civic'));
    const pool = graphic(192, 192, lightPool, { transparent: true });

    // 侧墙护墙板沿右侧新大厅连续，窗格之间用立柱和线脚收口。
    box(walnut, wallX - .24, .80, 8.92, .15, 1.6, 32.92);
    box(bronze, wallX - .33, 1.56, 8.92, .10, .067, 32.92);
    box(dark, wallX - .29, .15, 8.92, .16, .29, 32.92);
    for (let i = 0; i < 20; i++) box(plaster, wallX - .34, .78, -6.54 + i * 1.58, .075, .95, 1.42);
    for (const [center, start] of [[.25, 0], [7.45, .33], [14.65, .66]]) {
      box(walnut, wallX - .235, 4.61, center, .21, 4.31, 6.74);
      panel(night, wallX - .352, 4.61, center, 6.42, 3.98, [start, start + .34]).rotation.y = -Math.PI / 2;
      for (const z of [-3.27, -1.1, 1.1, 3.27]) box(walnut, wallX - .40, 4.61, center + z, .23, 4.15, .13);
      for (const y of [2.58, 5.53, 6.66]) box(walnut, wallX - .45, y, center, .33, .13, 6.75);
      box(bronze, wallX - .63, 2.57, center, .061, .063, 6.7);
      box(plaster, wallX - .28, 4.08, center + 3.58, .38, 8.16, .32);
    }
    for (const z of [10.9, 18.1, 23.2]) {
      box(walnut, wallX - .50, 5.06, z, .26, 1.06, .31);
      box(warm, wallX - .66, 5.06, z, .11, .86, .23);
    }
    for (const z of [-6.2, -1.7, 2.8, 7.3, 11.8, 16.3, 20.8, 25.3]) {
      box(walnut, 17.81, 8.03, z, 6.27, .29, .38);
      box(warm, 17.78, 7.86, z, 5.66, .046, .082);
    }
    box(walnut, 18.61, 8.04, 8.92, .25, .28, 32.2);
    for (const [x, z, y] of [[16.8, -3.1, 5.81], [15.5, 6.7, 5.81], [15.0, 13.0, 5.81]]) {
      pendant(bronze, warm, x, y, z, 8.02, 1.34);
      ground(pool, x, .013, z, 8.9, 9.4);
    }

    // 名录墙只列服务类别，实时评价仍由现有第三窗口显示。
    box(walnut, 17.08, 3.82, -6.93, 5.62, 4.89, .48);
    box(dark, 17.08, 3.83, -6.654, 5.23, 4.61, .12);
    label(4.82, .63, 17.08, 5.51, -6.574, '代理名录', 'AGENT DIRECTORY', '#293a37');
    const services = [
      ['身份登记', 'IDENTITY REGISTRATION'],
      ['资料更新', 'PROFILE UPDATES'],
      ['信誉反馈', 'REPUTATION FEEDBACK'],
    ];
    for (const [i, [zh, en]] of services.entries()) {
      const y = 4.60 - i * 1.01;
      box(walnut, 17.08, y - .34, -6.524, 4.79, .060, .15);
      cylinder(bronze, 15.14, y + .015, -6.538, .31, .078, .31).rotation.x = Math.PI / 2;
      cylinder(warm, 15.14, y + .015, -6.490, .13, .035, .13).rotation.x = Math.PI / 2;
      label(3.43, .48, 17.49, y, -6.576, zh, en, '#493b30');
    }

    // 两组充电位分别处于值守和待用状态，设备属于布景。
    box(dark, 18.02, .23, -2.28, 4.26, .45, 2.26);
    box(bronze, 18.02, .43, -1.124, 4.10, .060, .08);
    for (const x of [17.09, 18.95]) {
      box(walnut, x, 1.66, -3.21, 1.62, 3.26, .48);
      box(dark, x, 1.77, -2.94, 1.40, 2.76, .12);
      for (const dx of [-.58, .58]) box(x < 18 ? status : warm, x + dx, 1.74, -2.85, .057, 2.64, .097);
      box(bronze, x, 3.29, -2.99, 1.54, .15, .52);
      box(enamel, x, .45, -2.24, 1.19, .18, 1.06);
      for (let k = 0; k < 5; k++) box(dark, x - .34 + k * .17, .549, -2.24, .057, .021, .70);
    }
    const robotX = 17.09, robotZ = -2.22;
    sphere(enamel, robotX, 1.31, robotZ, .86, 1.22, .72);
    box(enamel, robotX, 2.03, robotZ, .94, .55, .62);
    box(dark, robotX, 2.07, robotZ + .33, .77, .31, .062);
    for (const dx of [-.17, .17]) {
      sphere(status, robotX + dx, 2.09, robotZ + .373, .10, .074, .047);
      box(dark, robotX + dx, .65, robotZ, .22, .24, .54);
      sphere(enamel, robotX + dx * 2.97, 1.32, robotZ, .23, .47, .23);
    }
    label(3.50, .49, 18.02, 3.68, -2.97, '充电与维护', 'CHARGING & SERVICE', '#283935');

    // 候客区右侧加入查询台和茶几，长凳朝向窗口。
    const kioskX = 13.68, kioskZ = 2.10;
    box(dark, kioskX, .27, kioskZ, 1.19, .54, .83);
    box(bronze, kioskX, 1.06, kioskZ, .88, 1.35, .57);
    box(walnut, kioskX, 1.97, kioskZ, 1.24, 1.02, .45);
    const display = label(1.02, .63, kioskX, 2.08, kioskZ + .254, '办事指引', 'SERVICE GUIDE', '#334947');
    display.rotation.x = -.11;
    box(status, kioskX, 1.62, kioskZ + .249, .61, .051, .042);
    for (const x of [13.96, 15.26, 16.56]) {
      box(walnut, x, .28, 9.94, 1.28, .56, 1.10);
      box(cushioned, x, .65, 9.94, 1.25, .22, 1.09);
      box(cushioned, x, 1.07, 10.43, 1.25, .65, .21).rotation.x = -.10;
      box(bronze, x + .64, .87, 9.94, .066, .069, 1.01);
    }
    cylinder(walnut, 14.73, .32, 8.68, .78, .64, .78);
    cylinder(bronze, 14.73, .67, 8.68, 1.40, .093, 1.40);
    box(enamel, 14.90, .74, 8.83, .41, .051, .30).rotation.y = .26;
    for (const [x, z] of [[17.96, 9.77], [11.06, 11.45]]) {
      cylinder(walnut, x, .32, z, .78, .63, .78);
      cylinder(bronze, x, .60, z, .88, .098, .88);
      for (let i = 0; i < 8; i++) {
        const a = i * 2.399, r = .19 + i % 4 * .11;
        const dx = Math.cos(a) * r, dz = Math.sin(a) * r, y = .91 + i % 4 * .19;
        sphere(i % 3 ? enamel : plaster, x + dx, y, z + dz, .53, .17, .26).rotation.y = -a;
        const stem = cylinder(enamel, x + dx / 2, (y + .57) / 2, z + dz / 2, .033, y - .52, .033);
        stem.rotation.z = -Math.atan2(dx, y - .57);
        stem.rotation.x = Math.atan2(dz, y - .57);
      }
    }
    for (const x of [8.98, 10.16]) box(bronze, x, .012, 12.08, .047, .019, 9.08);
    for (let i = 0; i < 5; i++) {
      box(bronze, 9.57, .012, 8.12 + i * 1.85, .31, .016, .31).rotation.y = Math.PI / 4;
    }
  });
  wing.name = '右侧公共服务区';
}
