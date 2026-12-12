import { rng } from '../../render/textures.js';
import { dressing, lightPool, skyline } from '../interior-dressing.js';
import { lit, surface } from '../market-scene.js';
import { createGlow } from '../scene-kit.js';

export function dressNewsstand(scene) {
  const set = dressing(scene, ({ box, cylinder, panel, graphic, label, pendant, ground }) => {
    const iron = surface('#344a46', { metalness: .28, roughness: .44 });
    const green = surface('#315d54');
    const red = surface('#a45843');
    const brass = surface('#a78b62', { metalness: .31 });
    const wood = surface('#947653');
    const cream = surface('#c2ad87');
    const paper = surface('#e2cba2');
    const light = lit('#f6d19c');
    const pool = graphic(128, 128, lightPool, { transparent: true });

    const awning = graphic(768, 96, (ctx, w, h) => {
      const random = rng(114);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = i % 2 ? '#b4755c' : '#e0be8e';
        ctx.fillRect(i * 32, 0, 32, h);
        ctx.fillStyle = '#43303738';
        ctx.fillRect(i * 32, 0, 2, h);
      }
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = i % 2 ? '#35282e2b' : '#f6dfb123';
        ctx.fillRect(random() * w, random() * h, 3, 1);
      }
      ctx.fillStyle = '#573a36';
      ctx.fillRect(0, h - 9, w, 4);
    });
    // 雨棚位于滚动字幕下方，前沿压条与帆布下摆留出阴影。
    box(iron, 0, 3.374, 2.36, 8.04, .071, .69).rotation.x = .16;
    panel(awning, 0, 3.417, 2.36, 8.00, .66).rotation.x = -1.41;
    panel(awning, 0, 3.343, 2.714, 8.02, .155);
    box(red, 0, 3.42, 2.712, 8.04, .041, .073);
    box(iron, 0, 3.258, 2.706, 8.04, .037, .071);
    for (const x of [-3.79, -.02, 3.79]) {
      box(brass, x, 3.33, 2.30, .05, .063, .73);
    }

    // 灯箱正面的文字和字幕各有独立留白，顶部和侧面补金属压条。
    for (const y of [3.735, 4.545]) box(brass, 0, y, 1.528, 7.59, .033, .065);
    for (const x of [-3.75, 3.75]) {
      box(brass, x, 4.12, 1.523, .045, .83, .075);
      box(iron, x, 4.11, 1.377, .092, .69, .263);
      box(red, x, 4.10, 1.535, .074, .49, .060);
    }
    box(iron, 0, 4.653, 1.374, 7.76, .12, .34);
    box(brass, 0, 4.721, 1.374, 7.81, .032, .36);
    for (const x of [-3.61, 3.61]) {
      cylinder(brass, x, 4.785, 1.37, .13, .115, .13);
      for (const z of [-2.15, -.30, 1.51]) {
        box(iron, x, .66, z, .14, 1.07, .16);
        box(brass, x, .24, z, .18, .045, .181);
      }
    }
    for (const y of [.25, .97, 3.19]) box(brass, 3.677, y, -.37, .055, .043, 3.75);

    // 两条挂绳沿右侧报架布置，夹子随实际摆上架的号外出现。
    for (const y of [2.945, 2.175]) {
      box(wood, 2.56, y, 1.832, 1.69, .018, .018);
      for (const x of [1.695, 3.425]) box(brass, x, y, 1.806, .105, .070, .105);
    }
    for (const x of [-2.88, -2.20, 2.89]) {
      box(iron, x, .39, 1.682, .65, .20, .39);
      for (let i = 0; i < 6; i++) {
        box(i % 3 ? paper : cream, x + (i % 3 - 1) * .027, .49 + i * .026,
          1.71 + i * .012, .55, .023, .36).rotation.y = (i % 3 - 1) * .036;
      }
      box(red, x, .57, 1.79, .059, .185, .23);
    }
    box(iron, -.24, 1.388, 1.42, .54, .19, .47);
    box(green, -.24, 1.519, 1.35, .49, .14, .28).rotation.x = .22;
    for (let i = 0; i < 9; i++) {
      box(i % 3 ? cream : red, -.375 + i % 3 * .13, 1.595, 1.322 + Math.floor(i / 3) * .07,
        .069, .022, .045);
    }
    cylinder(iron, -1.32, 1.325, 1.54, .32, .093, .28);
    cylinder(brass, -1.32, 1.612, 1.54, .042, .48, .042);
    pendant(iron, light, -1.32, 1.887, 1.54, 1.96, .38);

    // 临街自助架、邮筒与长椅留在读报和通行路线两边。
    const cardX = 4.27, cardZ = 1.76;
    cylinder(iron, cardX, .055, cardZ, .67, .11, .67);
    cylinder(brass, cardX, .89, cardZ, .07, 1.68, .07);
    const cards = ['#dbc5a1', '#a1bab5', '#c48872'].map(color => surface(color));
    const illustrations = graphic(384, 128, (ctx, w, h) => {
      const tile = w / 3;
      for (const [i, sky] of ['#bd916e', '#7eada8', '#ad7376'].entries()) {
        const x = i * tile;
        ctx.fillStyle = '#e9d5af';
        ctx.fillRect(x, 0, tile, h);
        ctx.fillStyle = sky;
        ctx.fillRect(x + 8, 8, tile - 16, h * .63);
        ctx.fillStyle = '#f8db9e';
        ctx.beginPath();
        ctx.arc(x + 81, 35 + i * 5, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ['#555f58', '#395f67', '#634e5a'][i];
        for (let j = 0; j < 6; j++) ctx.fillRect(x + 10 + j * 18, 58 + (j * 13) % 19, 16, 29 - (j * 13) % 19);
        ctx.fillStyle = '#756354';
        ctx.fillRect(x + 14, 100, 71, 4);
        ctx.fillRect(x + 14, 110, 52, 3);
      }
    });
    for (const y of [.58, .98, 1.38]) {
      cylinder(iron, cardX, y, cardZ, .68, .050, .68);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + .24;
        const x = cardX + .269 * Math.sin(a), z = cardZ + .269 * Math.cos(a);
        const graphicIndex = i % cards.length;
        const dx = Math.sin(a), dz = Math.cos(a);
        box(cards[graphicIndex], x, y + .13, z, .239, .244, .038).rotation.y = a;
        panel(illustrations, x + .020 * dx, y + .13, z + .020 * dz, .226, .227,
          [graphicIndex / 3, (graphicIndex + 1) / 3]).rotation.y = a;
        box(brass, x + .024 * dx, y + .043, z + .024 * dz,
          .251, .032, .025).rotation.y = a;
      }
    }
    label(.72, .28, cardX, 1.77, cardZ + .115, '明信片', 'POSTCARDS', '#383735');

    const mailX = -4.53, mailZ = 2.13;
    box(iron, mailX, .07, mailZ, .75, .14, .63);
    box(red, mailX, .61, mailZ, .65, 1.05, .54);
    box(red, mailX, 1.15, mailZ, .73, .16, .60);
    box(brass, mailX, 1.232, mailZ, .68, .039, .56);
    box(iron, mailX, .97, mailZ + .284, .47, .082, .050);
    label(.48, .25, mailX, .741, mailZ + .292, '邮筒', 'POST', '#7b4439');

    const seatX = 4.83, seatZ = -.58;
    for (const dx of [-.85, .85]) {
      box(iron, seatX + dx, .23, seatZ, .09, .46, .50);
      box(iron, seatX + dx, .64, seatZ - .24, .09, .70, .09);
    }
    for (const dz of [-.18, 0, .18]) box(wood, seatX, .49, seatZ + dz, 2.04, .085, .16);
    for (const y of [.72, .90]) box(wood, seatX, y, seatZ - .235, 2.04, .139, .085);

    // 送货车停在灯柱旁，压实的报捆留出前方的人行横道。
    const cartX = 5.55, cartZ = 2.33;
    box(iron, cartX, .38, cartZ, 1.03, .15, .67);
    box(green, cartX, .48, cartZ, .96, .07, .63);
    for (const dx of [-.35, .35]) {
      for (const dz of [-.30, .30]) {
        cylinder(iron, cartX + dx, .20, cartZ + dz, .30, .092, .30).rotation.x = Math.PI / 2;
        cylinder(brass, cartX + dx, .20, cartZ + dz * 1.15, .117, .028, .117).rotation.x = Math.PI / 2;
      }
      box(brass, cartX + dx, .83, cartZ - .29, .045, .79, .045);
      for (let i = 0; i < 7; i++) {
        box(i % 3 ? paper : cream, cartX + dx * .67, .53 + i * .036, cartZ, .42, .035, .52).rotation.y = (i % 3 - 1) * .046;
      }
      box(red, cartX + dx * .67, .66, cartZ + .267, .045, .31, .027);
      box(red, cartX + dx * .67, .781, cartZ, .046, .017, .53);
    }
    box(brass, cartX, 1.19, cartZ - .29, .77, .052, .049);

    for (const [x, z] of [[-5.18, .55], [5.34, .84], [-12.4, -4.8]]) {
      cylinder(iron, x, .16, z, .37, .32, .37);
      cylinder(iron, x, 2.34, z, .109, 4.30, .109);
      for (const y of [.35, .54, 3.87]) cylinder(brass, x, y, z, .19, .072, .19);
      box(iron, x + .26, 4.40, z, .63, .068, .075);
      box(brass, x + .52, 4.31, z, .46, .182, .32);
      box(light, x + .52, 4.203, z, .38, .038, .253);
      ground(pool, x + .52, .033, z + .2, 4.95, 5.7);
    }

    const far = graphic(1536, 448, skyline('market'));
    panel(far, 0, 11.7, -33.1, 92, 26);
  });
  set.name = 'newsstand-dressing';
  for (const [x, z] of [[-5.18, .55], [5.34, .84], [-12.4, -4.8]]) {
    const glow = createGlow('#edaa6e', { size: .9, opacity: .49 });
    glow.position.set(x + .52, 4.2, z);
    glow.raycast = () => {};
    set.add(glow);
  }
}
