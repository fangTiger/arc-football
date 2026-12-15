import { candle } from './room-hearth.js';

const wood = 0x7a432b, lightWood = 0xac7145, trim = 0x51291f, brass = 0xd9a45c, paper = 0xffedce;
const fabric = 0x426258, leather = 0x93432d, cranberry = 0x9f3441, ink = 0x263445;

export function table(put, w, d, h) {
  put('box', wood, 0, h - .04, 0, w, .08, d);
  put('box', lightWood, 0, h, 0, w + .024, .024, d + .024);
  put('box', trim, 0, h - .124, 0, w - .14, .095, d - .106);
  for (const s of [-1, 1]) for (const r of [-1, 1]) {
    const x = s * (w / 2 - .109), z = r * (d / 2 - .112);
    put('box', wood, x, h / 2, z, .087, h - .042, .087);
    put('ball', lightWood, x, h - .209, z, .121, .113, .121);
    put('box', trim, x, .049, z, .111, .096, .111);
  }
}

function lamp(put, x, z, y, h, size, shade) {
  put('cylinder', brass, x, y + .024, z, size * .74, .044, size * .74);
  put('cylinder', trim, x, y + h * .5, z, .039, h, .039);
  put('ball', brass, x, y + .68 * h, z, size * .21, .14, size * .21);
  put('shade', shade, x, y + h, z, size, size * .63, size, 0, 0, 0, 2);
  put('cylinder', brass, x, y + h + size * .31, z, size * .62, .022, size * .62);
  put('ball', brass, x, y + h + size * .37, z, .052, .063, .052);
}

function writingDesk(put) {
  table(put, 1.42, .75, .79);
  for (const s of [-1, 1]) {
    put('box', wood, s * .29, .657, .336, .55, .128, .06);
    put('ball', brass, s * .29, .651, .378, .047, .047, .047);
  }
  lamp(put, .462, -.135, .802, .44, .365, 0xffc568);
  put('box', 0x245044, -.043, .809, .077, .735, .012, .461);
  put('box', paper, -.094, .821, .068, .292, .006, .38, 0, 0, -.087);
  put('box', 0xd7c09b, .167, .818, -.03, .205, .005, .121, 0, 0, .25);
  put('cylinder', cranberry, .167, .823, -.03, .033, .011, .033);
  put('cylinder', ink, -.474, .859, -.077, .122, .11, .122);
  put('cylinder', brass, -.474, .922, -.077, .079, .036, .079);
  put('cylinder', 0x19253c, .163, .831, .149, .018, .207, .018, 0, Math.PI / 2, -.46);
  put('cone', brass, .112, .831, .25, .018, .023, .018, 0, Math.PI / 2, -.46);
}

function crafts(put) {
  table(put, 1.42, .95, .753);
  for (let i = 0; i < 5; i++) {
    put('box', [0xc44f46, 0x6aa389, paper, brass, 0x8dbacc][i], -.239, .772 + .005 * i,
      .056, .401, .005, .539, 0, 0, .222 - i * .147);
  }
  // 铰在一起的两片剪刀和两个椭圆指环。
  for (const s of [-1, 1]) {
    put('box', 0xc1cad3, .249 + s * .013, .777, .038, .019, .009, .218, 0, 0, s * .28);
    put('ring', cranberry, .249 + s * .046, .78, .201, .092, .128, .073, 0, Math.PI / 2);
  }
  put('cylinder', brass, .249, .785, .082, .023, .015, .023);
  put('ring', paper, -.455, .8, -.251, .162, .162, .442, 0, Math.PI / 2);
  put('cylinder', ink, .452, .866, -.196, .161, .2, .161);
  for (let i = 0; i < 6; i++) {
    put('cylinder', [cranberry, brass, paper, fabric, ink, 0xd45d44][i], .402 + i * .02, .995, -.197 + .026 * (i % 2),
      .019, .29 + .043 * (i % 3), .019, .43 - i * .155);
  }
}

function seat(put, count, cloth) {
  const w = count * .725;
  for (const s of [-1, 1]) {
    for (const r of [-1, 1]) put('box', trim, s * w / 2, .108, r * .305, .11, .212, .11);
    put('box', cloth, s * (w / 2 + .109), .479, .02, .217, .443, .913);
    put('cylinder', cloth, s * (w / 2 + .109), .681, .023, .255, .962, .255, 0, Math.PI / 2);
    if (count === 1) put('ball', cloth, s * .418, .942, -.259, .203, .741, .437);
  }
  put('box', cloth, 0, .282, 0, w + .41, .267, .914);
  put('box', cloth, 0, .795, -.381, w + .284, count === 1 ? 1.074 : .735, .24, 0, -.136);
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * .725;
    put('box', cloth, x, .468, .102, .707, .178, .727);
    put('box', cloth, x, .813, -.216, .708, count === 1 ? .863 : .657, .22, 0, -.159);
    for (const s of [-1, 1]) put('ball', trim, x + s * .16, .853, -.107, .036, .036, .019);
  }
  if (count === 1) {
    put('box', 0xc9a564, 0, .755, .041, .514, .468, .151, .186, -.329);
    return;
  }
  put('box', cranberry, .761, .781, .024, .458, .465, .173, -.238, -.35);
  put('box', 0xe1b978, -.777, .769, .035, .482, .461, .172, .29, -.28);
  // 毛毯从靠背搭到坐垫、再垂到地板，条纹连续。
  for (let i = 0; i < 21; i++) {
    const x = (i - 10) * .03 - .174, color = i % 5 === 0 ? 0x7e392f : i % 5 === 1 ? 0xc88449 : 0xeac89a;
    put('box', color, x, .901, -.101, .03, .673, .053, 0, -.175);
    put('box', color, x, .571, .225, .03, .039, .508);
    put('box', color, x, .377, .484, .03, .408 + .023 * (i % 2), .035);
  }
}

export function furniture(solids) {
  const floor = solids.local();
  for (let i = 0; i < 31; i++) {
    floor('box', [0x906345, 0x815538, 0x895737, 0x7b4f36, 0x956749][i % 5],
      -3.99 + i * .266, -.035, .3, .264, .067, 7.1);
    for (let j = 0; j < 3; j++) floor('box', trim, -3.99 + i * .266, -.002, -2.84 + i * .883 % 2.23 + j * 2.23, .264, .004, .005);
  }
  const rug = solids.local(-.226, .001, -.164);
  const colors = [0x996744, 0xe5bf83, 0x6d2b2d, 0xac4d40, 0xe5bf83, 0x36554d, 0xb47d4c, 0x773139, 0x903935];
  for (let i = 0; i < colors.length; i++) {
    const diameter = 3.307 - [.0, .072, .119, .32, .387, .424, .608, .651, .783][i];
    rug('cylinder', colors[i], 0, .005 + i * .002, 0, diameter, .012, diameter);
  }
  for (let i = 0; i < 56; i++) {
    const a = i / 56 * Math.PI * 2;
    rug('box', i % 2 ? 0xe7b978 : 0xac5946, 1.462 * Math.sin(a), .018, 1.462 * Math.cos(a),
      .082, .006, .082, 0, 0, a + .785);
    rug('box', 0xc18d61, 1.66 * Math.sin(a), .009, 1.66 * Math.cos(a), .036, .01, .091, 0, 0, a);
  }
  seat(solids.local(-2.93, 0, .23, 1.186), 3, fabric);
  seat(solids.local(3.076, 0, .316, -1.915), 1, leather);
  const coffee = solids.local(-1.571, .025, .156, 1.208);
  table(coffee, 1.354, .673, .454);
  coffee('box', cranberry, -.27, .51, .052, .327, .075, .413, 0, 0, -.16);
  coffee('box', paper, -.265, .51, .061, .321, .051, .409, 0, 0, -.16);
  coffee('box', brass, -.27, .549, .052, .202, .007, .127, 0, 0, -.16);
  coffee('cylinder', paper, .299, .48, .063, .27, .018, .27);
  coffee('cylinder', 0xc04239, .299, .565, .063, .158, .154, .158);
  coffee('cylinder', 0x522c1b, .299, .643, .063, .137, .003, .137);
  coffee('ring', 0xc04239, .393, .569, .064, .108, .111, .157);
  candle(coffee, .001, .466, -.139, .65);
  lamp(floor, -1.953, -1.403, 0, 1.73, .617, 0xffd389);
  writingDesk(solids.local(2.937, 0, -2.254));
  crafts(solids.local(-2.899, 0, -2.039));
}
