import { AdditiveBlending, Mesh, MeshStandardMaterial, IcosahedronGeometry } from 'three';
import { plane } from './room-parts.js';

const brass = 0xd9a65a, walnut = 0x552d20, iron = 0x352a2b, cream = 0xffe9bb;
const brick = [0xa84f38, 0xb65e42, 0x90402d, 0xbd6240, 0x9b4736];

export function candle(put, x, y, z, size = 1) {
  put('cylinder', brass, x, y + .012, z, .122, .024, .122);
  put('cylinder', cream, x, y + .102 * size, z, .066, .18 * size, .066);
  put('leaf', 0xffca63, x, y + .223 * size, z, .038, .078, .038, -.14, 0, 0, true);
  put('ball', 0xfff4b5, x, y + .207 * size, z, .021, .047, .021, 0, 0, 0, true);
}

export function hearth(root, solids, fireTexture, radial) {
  const put = solids.local(-.51, 0, -2.54);
  // 有深度的炉膛与错缝红砖。暗部边线是砖块间露出的灰浆。
  put('box', 0x291c20, 0, .68, -.32, 2.09, 1.33, .15);
  put('box', 0x42302c, 0, .094, .09, 2.38, .15, .98);
  put('box', 0x80604c, 0, .163, .09, 2.41, .044, 1);
  put('box', 0x744034, 0, 2.36, -.205, 2.06, 1.98, .47);
  for (let row = 0; row < 23; row++) {
    const y = .232 + .135 * row;
    const spans = row < 7 ? [[-1.03, -.684], [.684, 1.03]] : [[-1.03, 1.03]];
    for (const [left, right] of spans) {
      const depth = row < 9 ? .51 : .12;
      const z = row < 9 ? -.015 : -.024;
      for (let start = left - row % 2 * .172; start < right - .01; start += .344) {
        const a = Math.max(left, start), b = Math.min(right, start + .344);
        const tint = brick[(row * 7 + Math.round((start + 1.25) * 23)) % brick.length];
        put('box', tint, (a + b) / 2, y, z, b - a - .011, .126, depth);
      }
    }
  }
  for (let i = 0; i < 11; i++) {
    put('box', i % 3 ? 0xc87b55 : 0xce8b67, (i - 5) * .133, 1.177, .25, .126, .177, .088);
  }
  for (const s of [-1, 1]) {
    put('box', walnut, s * .997, .775, .232, .15, 1.19, .145);
    put('box', 0x81452c, s * .997, .775, .309, .082, 1.19, .025);
    put('box', walnut, s * .997, .246, .247, .198, .133, .189);
    put('box', walnut, s * .997, 1.272, .247, .212, .142, .193);
  }
  put('box', walnut, 0, 1.374, .07, 2.27, .152, .652);
  put('box', 0x985732, 0, 1.459, .07, 2.351, .053, .704);
  put('box', brass, 0, 1.43, .399, 2.25, .009, .015);

  // 炉内铁架、木柴和端面。
  for (let i = 0; i < 5; i++) put('box', iron, -.48 + i * .24, .232, .08, .031, .047, .398);
  for (let i = 0; i < 3; i++) {
    const z = .019 + i * .079;
    const t = [0, .18, -.112][i], y = [.27, .35, .347][i];
    put('cylinder', [0x6f3524, 0x5d3126, 0x432623][i], 0, y, z, .142, 1.01, .142, Math.PI / 2 + t);
    for (const s of [-1, 1]) put('cylinder', 0xd0834a, s * .505 * Math.cos(t), y + s * .505 * Math.sin(t),
      z, .122, .011, .122, Math.PI / 2 + t);
  }
  const fire = plane(root, fireTexture, -.51, .668, -2.26, 1.35, .9, { transparent: true, depthWrite: false });
  fire.name = 'hearth-flame';
  const glow = plane(root, radial, -.51, .598, -2.24, 2.2, 1.68, {
    color: 0xff671d, transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  for (const y of [.221, .342]) put('cylinder', brass, 0, y, .498, .019, 1.69, .019, Math.PI / 2);
  for (let i = -5; i <= 5; i++) {
    const end = Math.abs(i) === 5;
    put('cylinder', end ? brass : iron, i * .166, .282, .497, end ? .041 : .014, end ? .26 : .15, .02);
    if (end) put('ball', brass, i * .166, .425, .497, .067, .067, .067);
  }
  for (let i = 0; i < 3; i++) {
    const x = -1.39 + i * .079;
    put('cylinder', iron, x, .391, .21, .019, .683, .019, -.09);
    put('ring', brass, x + .031, .76, .21, .066, .09, .066);
    put(i ? 'cylinder' : 'box', iron, x - .028, .099, .21, i ? .053 : .103, .151, .06);
  }
  put('box', brass, -1.313, .632, .185, .307, .026, .024);
  put('cylinder', iron, -1.313, .342, .158, .034, .662, .034);
  put('cylinder', iron, -1.313, .03, .188, .329, .054, .233);

  // 松枝垂成三道弧，六只空钩留给后续的长袜。
  for (let i = 0; i <= 52; i++) {
    const x = -1.113 + i * 2.226 / 52, y = 1.48 - .08 * Math.abs(Math.sin(i / 52 * Math.PI * 3));
    for (const s of [-1, 1]) put('leaf', [0x215237, 0x30704c, 0x285535][(i + s + 1) % 3],
      x, y + s * .025, .438, .196, .083, .104, s * .53);
    if (!(i % 4)) {
      put('ball', 0xb22e39, x, y + .008, .496, .056, .056, .056);
      put('ball', 0xffd07a, x + .048, y - .019, .487, .029, .029, .029, 0, 0, 0, true);
    }
  }
  for (let i = 0; i < 6; i++) put('ring', brass, -.922 + i * .369, 1.308, .393, .055, .091, .065, 0, 0, .45);
  for (const s of [-1, 1]) {
    put('cylinder', brass, s * .905, 1.51, .216, .179, .043, .171);
    put('cylinder', brass, s * .905, 1.622, .216, .043, .201, .044);
    put('ball', brass, s * .905, 1.59, .216, .082, .1, .082);
    candle(put, s * .905, 1.71, .216);
  }
  put('box', walnut, 0, 1.561, .218, .508, .133, .202);
  put('box', walnut, 0, 1.651, .218, .368, .213, .202);
  put('cylinder', walnut, 0, 1.721, .218, .37, .203, .37, 0, Math.PI / 2);
  put('cylinder', brass, 0, 1.721, .325, .318, .019, .318, 0, Math.PI / 2);
  put('cylinder', cream, 0, 1.721, .342, .287, .02, .287, 0, Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    put('box', walnut, .12 * Math.sin(angle), 1.721 + .12 * Math.cos(angle), .358, .009, .02, .008, -angle);
  }
  put('box', walnut, -.032, 1.743, .364, .011, .087, .009, .95);
  put('box', walnut, .034, 1.761, .365, .01, .109, .01, -.71);
  put('box', brass, -.557, 1.628, .223, .229, .274, .045, -.08);
  put('box', cream, -.557, 1.628, .25, .204, .238, .014, -.08);
  put('box', 0x405774, -.557, 1.635, .266, .161, .183, .013, -.08);
  put('cone', 0xaed0c9, -.56, 1.605, .279, .14, .122, .023);
  put('ball', cream, -.525, 1.685, .278, .039, .039, .014);

  const pickle = new Mesh(new IcosahedronGeometry(.05, 1), new MeshStandardMaterial({ color: 0x68a556 }));
  pickle.scale.set(1.75, .65, .66);
  pickle.position.set(.045, 1.529, -2.27);
  pickle.visible = false;
  root.add(pickle);
  return (heat, onShelf) => {
    glow.material.opacity = .12 + heat * .21;
    pickle.visible = !!onShelf;
  };
}
