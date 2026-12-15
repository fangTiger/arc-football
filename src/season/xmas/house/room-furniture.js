import * as THREE from 'three';
import { CatmullRomCurve3 } from 'three/src/extras/curves/CatmullRomCurve3.js';
import { ExtrudeGeometry } from 'three/src/geometries/ExtrudeGeometry.js';
import { Shape } from 'three/src/extras/core/Shape.js';
import { candle } from './room-hearth.js';
import { mulberry32 } from './room-materials.js';

const wood = 0x6a4636, lightWood = 0xa8784c, trim = 0x4a2e22, brass = 0xd3ac83, paper = 0xffedce;
const fabric = 0xcbbb9c, leather = 0xa36943, cranberry = 0x9e3b32, ink = 0x2f3d55;

export function table(put, w, d, h) {
  put('rounded', lightWood, 0, h - .025, 0, w + .024, .067, d + .024, 0, 0, 0, 'wood');
  put('box', trim, 0, h - .094, 0, w - .104, .083, d - .078, 0, 0, 0, 'wood');
  for (const s of [-1, 1]) for (const r of [-1, 1]) {
    const x = s * (w / 2 - .096), z = r * (d / 2 - .093);
    put('lathe', wood, x, (h - .022) / 2, z, .126, h - .022, .126, 0, 0, 0, 'wood');
  }
}

export function sideTable(put, radius, height) {
  put('cylinder', lightWood, 0, height - .025, 0, radius * 2, .05, radius * 2, 0, 0, 0, 'wood');
  put('cylinder', wood, 0, height - .062, 0, radius * 1.88, .044, radius * 1.88, 0, 0, 0, 'wood');
  put('lathe', wood, 0, height * .5, 0, .235, height - .07, .235, 0, 0, 0, 'wood');
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3;
    put('rounded', trim, Math.sin(a) * .155, .027, Math.cos(a) * .155, .104, .052, .34, 0, 0, a, 'wood');
  }
}

function lamp(solids, put, x, z, y, h, size) {
  put('lathe', brass, x, y + .038, z, size * .74, .076, size * .74, 0, 0, 0, 'brass');
  put('lathe', wood, x, y + h * .5, z, .073, h, .073, 0, 0, 0, 'wood');
  put('lathe', brass, x, y + .77 * h, z, size * .18, .24, size * .18, 0, 0, 0, 'brass');
  put('ball', 0xffd3a0, x, y + h - .077, z, .067, .088, .067, 0, 0, 0, true);
  const height = size * .63;
  const profile = [[.47, -.48], [.50, -.45], [.495, -.38], [.39, .22], [.335, .45], [.325, .5]];
  const geometry = new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius * size, y * height)), 112);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const px = points.getX(i), pz = points.getZ(i);
    const fold = 1 + .022 * Math.sin(Math.atan2(px, pz) * 28);
    points.setX(i, px * fold);
    points.setZ(i, pz * fold);
  }
  geometry.computeVertexNormals();
  const matrix = put.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, y + h, z));
  const material = solids.shared?.get('shade');
  if (material) {
    const shade = new THREE.Mesh(geometry.applyMatrix4(matrix), material);
    shade.name = 'house-lamp-shade';
    solids.root.add(shade);
  } else solids.custom(geometry, 'shade', matrix);
  put('cylinder', brass, x, y + h + size * .31, z, size * .64, .016, size * .64, 0, 0, 0, 'brass');
  put('ball', brass, x, y + h + size * .36, z, .042, .059, .042, 0, 0, 0, 'brass');
}

function writingDesk(solids, put) {
  table(put, 1.42, .75, .79);
  for (const s of [-1, 1]) {
    put('rounded', wood, s * .29, .657, .336, .55, .128, .06, 0, 0, 0, 'wood');
    put('lathe', brass, s * .29, .651, .383, .055, .031, .055, 0, Math.PI / 2, 0, 'brass');
  }
  lamp(solids, put, .462, -.135, .802, .44, .365);
  put('rounded', 0x34433c, -.043, .809, .077, .735, .012, .461, 0, 0, 0, 'leather');
  put('book', paper, -.094, .821, .068, .292, .006, .38, 0, 0, -.087, 'paper');
  put('book', 0xd7c09b, .167, .818, -.03, .205, .005, .121, 0, 0, .25, 'paper');
  put('cylinder', cranberry, .167, .823, -.03, .033, .011, .033);
  put('cylinder', ink, -.474, .859, -.077, .122, .11, .122, 0, 0, 0, 'glass');
  put('cylinder', brass, -.474, .922, -.077, .079, .036, .079, 0, 0, 0, 'brass');
  put('cylinder', 0x19253c, .163, .831, .149, .018, .207, .018, 0, Math.PI / 2, -.46);
  put('cone', brass, .112, .831, .25, .018, .023, .018, 0, Math.PI / 2, -.46, 'brass');
}

function crafts(put) {
  table(put, 1.42, .95, .753);
  for (let i = 0; i < 5; i++) {
    put('book', [0x9e3b32, 0x658070, paper, 0xc3965e, 0x8a9da9][i], -.239, .773 + .005 * i,
      .056, .401, .005, .539, 0, 0, .222 - i * .147, 'paper');
  }
  for (const s of [-1, 1]) {
    put('rounded', 0xc1cad3, .249 + s * .013, .78, .038, .019, .009, .218, 0, 0, -.42 + s * .28, 'iron');
    put('ring', cranberry, .181 + s * .046, .782, .186, .092, .128, .073, 0, Math.PI / 2, -.42);
  }
  put('cylinder', brass, .225, .789, .082, .023, .015, .023, 0, 0, 0, 'brass');
  put('ring', paper, -.455, .806, -.251, .162, .162, .442, 0, Math.PI / 2);
  put('cylinder', trim, .452, .866, -.196, .161, .2, .161, 0, 0, 0, 'wood');
  for (let i = 0; i < 6; i++) {
    put('cylinder', [cranberry, brass, paper, 0x36584b, ink, 0xc18769][i], .402 + i * .02, .995, -.197 + .026 * (i % 2),
      .019, .29 + .043 * (i % 3), .019, .43 - i * .155);
  }
  for (let i = 0; i < 11; i++) {
    const onDesk = i < 8;
    put('leaf', [paper, cranberry, 0x7b8a84][i % 3], .56 * Math.sin(i * 7.2), onDesk ? .77 : .006,
      (onDesk ? .22 : .72) + .19 * Math.cos(i * 3.1), .07, .002, .059, 0, 0, i * .89, 'paper');
  }
}

function rolledArm(depth) {
  const roll = new Shape();
  roll.moveTo(-.105, 0);
  roll.lineTo(-.106, .334);
  roll.bezierCurveTo(-.154, .353, -.152, .44, -.085, .468);
  roll.bezierCurveTo(.035, .509, .148, .464, .145, .379);
  roll.bezierCurveTo(.143, .335, .113, .327, .100, .311);
  roll.lineTo(.104, 0);
  roll.closePath();
  return new ExtrudeGeometry(roll, { depth, bevelEnabled: true, bevelThickness: .022, bevelSize: .018, bevelSegments: 3, curveSegments: 8 });
}

function pipedPillow(solids, put, x, y, z, w, h, roll, pitch, color) {
  put('cushion', color, x, y, z, w, h, .144, roll, pitch, 0, 'linen');
  put('cushion', 0xa78363, x, y, z - .016, w + .012, h + .012, .095, roll, pitch, 0, 'linen');
}

function throwBlanket(solids, put) {
  const sheet = new THREE.PlaneGeometry(.72, 1.6, 24, 36);
  const curve = new CatmullRomCurve3([
    new THREE.Vector3(-.37, 1.163, -.401), new THREE.Vector3(-.39, 1.184, -.27),
    new THREE.Vector3(-.40, .795, -.07), new THREE.Vector3(-.42, .583, -.021),
    new THREE.Vector3(-.43, .561, .364), new THREE.Vector3(-.44, .51, .491),
    new THREE.Vector3(-.425, .236, .511),
  ]);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const q = curve.getPointAt(THREE.MathUtils.clamp((.8 - p.getY(i)) / 1.6, 0, 1));
    const x = p.getX(i), fold = .012 * Math.sin(x * 51 + q.y * 5) + .008 * Math.sin(x * 87);
    p.setXYZ(i, q.x + x, q.y + fold, q.z + fold * .84);
  }
  sheet.computeVertexNormals();
  solids.custom(sheet, 'knit', put.matrix);
  for (let i = 0; i < 22; i++) {
    const x = -.777 + .032 * i;
    put('cylinder', 0xd1b798, x, .206 + .006 * Math.sin(i * 5), .514, .006, .063, .006,
      Math.sin(i * 13) * .22, .25 * Math.sin(i * 5), 0, 'linen');
  }
}

function seat(solids, put, count, cloth) {
  const w = count * .725, kind = count === 1 ? 'leather' : 'linen';
  for (const s of [-1, 1]) {
    for (const r of [-1, 1]) put('lathe', trim, s * w / 2, .091, r * .33, .105, .181, .105, 0, 0, 0, 'wood');
    const matrix = put.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(s * (w / 2 + .112), .245, -.46));
    solids.custom(rolledArm(.892), kind, matrix, cloth);
  }
  put('cushion', cloth, 0, .275, 0, w + .41, .252, .908, 0, 0, 0, kind);
  put('cushion', cloth, 0, count === 1 ? .83 : .752, -.381, w + .284, count === 1 ? 1.15 : .77, .244, 0, -.126, 0, kind);
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * .725;
    put('cushion', cloth, x, .469, .098, .707, .176, .731, 0, 0, 0, kind);
    put('cushion', cloth, x, count === 1 ? .842 : .799, -.208, .708, count === 1 ? .875 : .675, .227, 0, -.16, 0, kind);
    if (count === 1) for (const s of [-1, 1]) put('ball', 0x9b6948, x + s * .145, .896, -.09, .033, .033, .022, 0, 0, 0, kind);
  }
  if (count === 1) {
    pipedPillow(solids, put, .075, .68, .073, .38, .39, .19, -.36, 0xb29265);
    return;
  }
  pipedPillow(solids, put, .817, .728, .016, .455, .414, -.251, -.359, 0x435068);
  pipedPillow(solids, put, -.756, .771, .036, .413, .453, .281, -.314, 0xb67c63);
  throwBlanket(solids, put);
}

function basket(solids, put, radius, height) {
  const profile = [[0, .006], [.66, .006], [.74, .021], [.82, height * .28], [.96, height * .81],
    [1, height], [.92, height], [.85, height * .8], [.69, height * .25], [0, .03]];
  solids.custom(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x * radius, y)), 28), 'rattan', put.matrix);
  for (let i = 0; i < 7; i++) {
    const y = .027 + height * i / 7, diameter = radius * (1.57 + i * .068);
    put('ring', 0xa27d57, 0, y, 0, diameter, diameter, .081, 0, Math.PI / 2, 0, 'wood');
  }
}

function cornerChair(put) {
  for (const x of [-.187, .187]) {
    put('lathe', wood, x, .24, -.161, .091, .49, .091, 0, 0, 0, 'wood');
    put('lathe', wood, x, .452, .184, .084, .9, .084, 0, 0, 0, 'wood');
  }
  put('rounded', lightWood, 0, .491, 0, .47, .064, .454, 0, 0, 0, 'wood');
  for (const y of [.69, .844]) put('rounded', wood, 0, y, .191, .432, .092, .052, 0, 0, 0, 'wood');
}

const cafeSofa = [-3.02, 0, .27, 1.36];
export const cafeTable = [-1.589, .025, .124, 1.346];

export function furniture(solids) {
  const floor = solids.local(), rng = mulberry32(631);
  floor('box', 0x1b130f, 0, -.061, .38, 8.15, .087, 7.0, 0, 0, 0, 'matte');
  for (let i = 0; i < 46; i++) {
    const x = -4.04 + i * .18;
    const breaks = [-3.073, -2.134 + i * .829 % 1.27, -.215 + i * .701 % 1.09, 1.61 + i * .317 % 1.12, 3.92];
    for (let j = 1; j < breaks.length; j++) {
      const tone = new THREE.Color(i % 4 ? 0x926d4f : 0xa97a52).multiplyScalar(.91 + rng() * .18);
      floor('box', tone, x, -.018, (breaks[j] + breaks[j - 1]) * .5, .178, .036, breaks[j] - breaks[j - 1] - .002, 0, 0, 0, 'floor');
    }
  }
  const rug = new THREE.CircleGeometry(1.645, 96).rotateX(-Math.PI / 2).rotateY(.08)
    .translate(-.226, .023, -.164);
  solids.custom(rug, 'rug');
  const rim = solids.local(-.226, .009, -.164);
  rim('cylinder', 0x56454a, 0, .003, 0, 3.29, .019, 3.29);
  seat(solids, solids.local(...cafeSofa), 3, fabric);
  seat(solids, solids.local(2.55, 0, .35, -2.24), 1, leather);
  const coffee = solids.local(...cafeTable);
  table(coffee, 1.354, .673, .454);
  coffee('book', ink, -.265, .488, .051, .333, .035, .416, 0, 0, -.24, 'book');
  coffee('book', paper, -.258, .489, .059, .317, .026, .411, 0, 0, -.24, 'paper');
  coffee('cylinder', paper, .273, .477, .132, .259, .018, .259);
  coffee('cylinder', 0x6f7b70, .273, .55, .132, .158, .154, .158);
  coffee('cylinder', 0x522c1b, .273, .628, .132, .137, .003, .137);
  coffee('ring', 0x6f7b70, .36, .557, .132, .108, .111, .157);
  candle(coffee, -.117, .467, -.167, .65);
  lamp(solids, floor, -1.953, -1.403, 0, 1.62, .617);
  const footstool = solids.local(1.97, 0, .012, -.59);
  sideTable(footstool, .245, .254);
  footstool('cylinder', 0x91705e, 0, .278, 0, .475, .057, .475, 0, 0, 0, 'leather');
  const yarn = solids.local(2.39, .02, -.46);
  basket(solids, yarn, .179, .22);
  for (let i = 0; i < 4; i++) {
    yarn('ball', [0x495568, 0xb69d79, 0x9e554e, 0x617d71][i], Math.sin(i * 3.7) * .078, .181 + i * .008,
      Math.cos(i * 3.7) * .083, .14, .125, .143, 0, i * .8, 0, 'felt');
  }
  for (const s of [-1, 1]) yarn('cylinder', lightWood, s * .04, .273, 0, .016, .33, .016, s * .62, .31, 0, 'wood');
  const logs = solids.local(.85, 0, -2.441);
  basket(solids, logs, .255, .285);
  for (let i = 0; i < 5; i++) logs('cylinder', trim, .16 * Math.sin(i * 2.4), .27 + i * .013, .165 * Math.cos(i * 2.4),
    .096, .43 + i * .022, .096, .36 * Math.sin(i * 3.7), .2 * Math.cos(i * 3.7), 0, 'bark');
  writingDesk(solids, solids.local(2.937, 0, -2.254));
  cornerChair(solids.local(3.38, 0, -1.404, .39));
  crafts(solids.local(-2.899, 0, -2.039));
  sideTable(solids.local(-3.41, 0, -1.39, -.11), .258, .406);
}
