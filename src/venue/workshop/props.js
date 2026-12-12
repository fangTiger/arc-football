import { lang } from '../../world/i18n-city.js';
import * as THREE from 'three';
import { rng } from '../../render/textures.js';
import { createAmbient } from '../ambient.js';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { surface } from '../market-scene.js';
import { canvasTexture } from '../scene-kit.js';

export function addDeveloperDesks(scene, { steel, frame, dark, teal, rust, brass }) {
  const desks = [-5.83, -3.96, -2.09, -.22];
  const chairZ = -4.86;
  const outfits = [
    { clothing: '#477e94', hairStyle: 1, collar: '#355969' },
    { clothing: '#b68465', hairStyle: 2, collar: '#d2a486', collaredShirt: true },
    { clothing: '#686191', hairStyle: 3, hoodie: true },
    { clothing: '#759969', hairStyle: 1, hairColor: '#30241c', headphones: true, collar: '#4c6951' },
  ];
  const { texture } = canvasTexture(128, 64, (ctx, w, h) => {
    const random = rng(104);
    const colors = ['#80b9c5', '#d5a682', '#9db88a'];
    ctx.fillStyle = '#182828';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) {
      let x = 12 + row % 3 * 8;
      for (let col = 0; col < 3 + row % 2; col++) {
        const width = 9 + Math.floor(random() * 16);
        ctx.fillStyle = colors[(row + col) % colors.length];
        ctx.fillRect(x, row * 8 + 2, width, 3);
        x += width + 5;
      }
    }
  });
  texture.wrapT = THREE.RepeatWrapping;
  const idleColor = new THREE.Color('#bcc6c2');
  const screen = new THREE.MeshBasicMaterial({ color: idleColor, map: texture });
  const launchScreen = screen.clone();
  const desktop = surface('#535e58');
  const upholstery = surface('#3d5656');
  const leaf = surface('#607d54');
  const lampshade = surface('#ac9970');
  const paper = surface('#b6a77a');
  const furniture = dressing(scene, ({ box, cylinder, sphere, panel, graphic }) => {
    for (const [index, x] of desks.entries()) {
      box(desktop, x, 1.18, chairZ - 1.06, 1.86, .12, 1.12);
      for (const dx of [-.81, .81]) {
        box(frame, x + dx, .56, chairZ - 1.06, .10, 1.12, .90);
      }
      box(frame, x, .99, chairZ - 1.52, 1.6, .14, .09);
      for (const dx of [-.43, .43]) {
        box(dark, x + dx, 1.91, chairZ - 1.30, .71, .48, .10);
        box(steel, x + dx, 1.48, chairZ - 1.31, .085, .45, .10);
        box(frame, x + dx, 1.26, chairZ - 1.28, .27, .04, .26);
        // 共享滚动纹理，最靠近上线架的一块屏有独立的亮度。
        panel(index === desks.length - 1 && dx > 0 ? launchScreen : screen,
          x + dx, 1.91, chairZ - 1.244, .648, .412);
      }
      box(dark, x, 1.27, chairZ - .68, .67, .06, .20);
      for (const row of [-1, 1]) for (let key = 0; key < 8; key++) {
        box(steel, x - .258 + key * .074, 1.305, chairZ - .68 + row * .047, .052, .014, .035);
      }
      box(paper, x + .55, 1.253, chairZ - .77, .18, .024, .16).rotation.y = .19;
      cylinder(rust, x - .54, 1.31, chairZ - .79, .11, .14, .11);
      box(rust, x - .61, 1.32, chairZ - .79, .065, .05, .035);
      cylinder(frame, x + .78, 1.266, chairZ - .94, .20, .05, .20);
      box(brass, x + .78, 1.49, chairZ - .94, .039, .43, .038);
      cylinder(lampshade, x + .78, 1.71, chairZ - .94, .19, .11, .19);
      if (index % 2 === 0) {
        cylinder(teal, x - .74, 1.32, chairZ - 1.35, .17, .16, .17);
        for (const side of [-1, 1]) {
          sphere(leaf, x - .74 + side * .054, 1.51, chairZ - 1.35, .078, .25, .081).rotation.z = -.45 * side;
        }
      }
      box(upholstery, x, .565, chairZ - .035, .70, .11, .76);
      box(upholstery, x, .92, chairZ + .36, .68, .45, .10);
      for (const side of [-1, 1]) {
        box(dark, x + side * .28, .265, chairZ - .34, .055, .53, .055);
        box(dark, x + side * .28, .43, chairZ + .32, .055, .86, .055);
      }
    }
    const board = graphic(512, 112, (ctx, w, h) => {
      ctx.fillStyle = '#283b3c';
      ctx.fillRect(0, 0, w, h);
      ctx.font = '600 32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const columns = lang() === 'zh' ? ['待办', '进行中', '已上线'] : ['TO DO', 'IN PROGRESS', 'LIVE'];
      for (const [index, column] of columns.entries()) {
        const x = (index + .5) * w / 3;
        ctx.fillStyle = '#a0aca1';
        ctx.fillText(column, x, 47, w / 3 - 18);
        ctx.fillStyle = ['#7e7757', '#547275', '#60715a'][index];
        ctx.fillRect(x - 37, 62, 74, 28);
      }
    }, { localized: true });
    box(frame, -4.65, 3.05, -6.79, 3.55, .88, .14);
    panel(board, -4.65, 3.05, -6.708, 3.39, .75);
  });
  furniture.name = 'workshop-dev-desks';
  furniture.children.find(object => object.material === launchScreen).name = 'workshop-launch-screen';

  const people = createAmbient({ scene, seed: 519, minimum: desks.length,
    actors: desks.map((x, index) => ({
      scale: 1.24, seat: true,
      appearance: { ...outfits[index], hairBack: true },
      loop: [{ at: [x, 0, chairZ], yaw: Math.PI / 2, action: 'type' }],
    })),
  });
  people.group.name = 'workshop-desk-workers';
  return {
    update(dt, clock, launchAge = 0) {
      people.update(dt, clock * 1000);
      texture.offset.y = (clock * .13) % 1;
      const glow = THREE.MathUtils.smoothstep(launchAge, 3.22, 3.45) *
        (1 - THREE.MathUtils.smoothstep(launchAge, 3.68, 4.08));
      launchScreen.color.copy(idleColor).multiplyScalar(1 + .38 * glow);
    },
    reset() { launchScreen.color.copy(idleColor); },
    dispose: people.dispose,
  };
}

export function dressWorkshop(scene, { steel, frame, warm, dark }) {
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
    for (const [x, y, z] of [[-3.52, 1.58, .42], [11.0, 2.67, -5.9], [12.26, 2.67, -5.9]]) {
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

    // 右墙的检测柜和工具车贴边放置，装配台至货架的转运动线保留。
    box(frame, 13.53, 2.94, 3.15, .27, 5.89, 7.4);
    for (const z of [.85, 3.15, 5.45]) {
      box(steel, 13.34, 2.81, z, .18, 5.40, 2.12);
      box(dark, 13.23, 2.66, z, .08, 4.68, 1.85);
      box(paint, 13.17, 4.97, z, .061, .073, 1.94);
      panel(drawing, 13.168, 3.80, z, 1.42, 1.02).rotation.y = -Math.PI / 2;
      for (const y of [.62, 1.22, 1.82, 2.42]) {
        box(frame, 13.12, y, z, .24, .51, 1.65);
        box(edge, 12.98, y + .09, z, .06, .07, .62);
      }
    }
    for (const z of [4.68, 6.54]) {
      box(frame, 11.93, .58, z, 1.13, .78, 1.35);
      box(copper, 11.93, 1.01, z, 1.22, .115, 1.42);
      box(rubber, 11.93, 1.083, z, 1.11, .034, 1.29);
      for (const dz of [-.50, .50]) for (const x of [11.52, 12.34]) {
        cylinder(dark, x, .15, z + dz, .28, .13, .28).rotation.z = Math.PI / 2;
      }
      for (const dz of [-.35, 0, .35]) box(edge, 11.73, 1.135, z + dz, .51, .071, .12);
    }
    for (const x of [1.43, 10.8]) {
      box(paint, x, .013, 5.85, .067, .017, 5.7);
      for (let i = 0; i < 6; i++) {
        box(paint, x + .18, .019, 3.5 + i * .85, .34, .014, .066).rotation.y = -.62;
      }
    }
  });
}
