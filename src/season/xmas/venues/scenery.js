import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const evergreen = '#214a3d', pine = '#3a6250', gold = '#b99a62', glow = '#ffc47d';
const red = '#8f303a', linen = '#e4d5a8', snow = '#c6d9e0', wood = '#553126';
const foliage = [evergreen, pine, '#294d40'];
const ribbons = [red, '#315b54', '#997142'];

function sculpt() {
  const opaque = [], lights = [];
  const transform = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3();
  const rotation = new THREE.Quaternion(), angle = new THREE.Euler();
  const shapes = {
    box: new THREE.BoxGeometry(1, 1, 1),
    bead: new THREE.IcosahedronGeometry(.5, 1),
    cone: new THREE.ConeGeometry(.5, 1, 9),
    cylinder: new THREE.CylinderGeometry(.5, .5, 1, 12),
    ring: new THREE.TorusGeometry(.5, .095, 6, 20),
  };
  const color = new THREE.Color();
  function part(shape, x, y, z, w, h, d, tint, rx = 0, ry = 0, rz = 0, lit = false) {
    const original = shapes[shape];
    const geometry = original.index ? original.toNonIndexed() : original.clone();
    rotation.setFromEuler(angle.set(rx, ry, rz));
    transform.compose(position.set(x, y, z), rotation, scale.set(w, h, d));
    geometry.applyMatrix4(transform);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    color.set(tint);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (lit ? lights : opaque).push(geometry);
  }
  const box = (...args) => part('box', ...args);
  const bead = (...args) => part('bead', ...args);
  function finish() {
    const group = new THREE.Group();
    const merge = (parts, material) => {
      if (parts.length) group.add(new THREE.Mesh(mergeGeometries(parts), material));
      else material.dispose();
      parts.forEach(geometry => geometry.dispose());
    };
    merge(opaque, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, emissive: '#b39172', emissiveIntensity: .13 }));
    merge(lights, new THREE.MeshBasicMaterial({ vertexColors: true }));
    Object.values(shapes).forEach(geometry => geometry.dispose());
    return group;
  }
  return { box, bead, part, finish };
}

function garland({ bead, part }, width, y, z, swag = .5) {
  const n = Math.max(12, Math.ceil(width * 6));
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = (t - .5) * width, at = y - swag * Math.sin(t * Math.PI);
    for (const side of [-1, 1]) {
      part('cone', x, at + side * .055, z, .30, .38, .31, foliage[(i + side + 3) % 3], .22, 0, side * .82);
    }
    if (i % 2 === 0) bead(x, at - .115, z + .15, .092, .12, .092, glow, 0, 0, 0, true);
    if (i % 5 === 0) bead(x, at + .025, z + .17, .14, .14, .14, red);
  }
}

function bow({ bead }, x, y, z, size) {
  for (const side of [-1, 1]) bead(x + side * size * .34, y, z, size * .78, size * .44, size * .24, red, 0, 0, side * .27);
  bead(x, y, z + .06, size * .31, size * .38, size * .27, '#ae5257');
}

function wreath(s, x, y, z, d = 1) {
  for (let i = 0; i < 27; i++) {
    const a = i * 2 * Math.PI / 27, xx = x + Math.cos(a) * .44 * d, yy = y + Math.sin(a) * .44 * d;
    s.bead(xx, yy, z, .22 * d, .20 * d, .17 * d, foliage[i % 3]);
    s.part('cone', xx, yy + .02, z + .04, .22 * d, .28 * d, .21 * d, foliage[(i + 1) % 3], 0, 0, a - .86);
    if (i % 4 === 0) s.bead(xx, yy, z + .12 * d, .075 * d, .078 * d, .075 * d, i % 8 ? red : glow, 0, 0, 0, i % 8 === 0);
  }
  bow(s, x, y - .40 * d, z + .11 * d, .35 * d);
}

function gift(s, x, y, z, w, h, d, tint = red) {
  s.box(x, y + h * .5, z, w, h, d, tint);
  s.box(x, y + h * .95, z, w * 1.055, h * .13, d * 1.055, tint);
  s.box(x, y + h * .5, z, w * .16, h + .024, d * 1.075, gold);
  s.box(x, y + h * .5, z, w * 1.075, h + .023, d * .15, gold);
  bow(s, x, y + h * 1.08, z, w * .47);
}

function tree(s, x, y, z, size) {
  s.part('cylinder', x, y + size * .12, z, size * .22, size * .24, size * .22, wood);
  s.part('cylinder', x, y + size * .06, z, size * .61, size * .12, size * .61, '#937755');
  for (let i = 0; i < 5; i++) {
    const height = size * (.30 + i * .15), width = size * (.71 - i * .12);
    for (let j = 0; j < 9; j++) {
      const a = j * 2 * Math.PI / 9 + i * .55;
      s.part('cone', x + Math.cos(a) * width * .16, y + height, z + Math.sin(a) * width * .16,
        width * .74, size * .44, width * .74, foliage[(i + j) % 3], 0, a, .19);
      if (j % 2 === i % 2) s.bead(x + Math.cos(a) * width * .40, y + height - size * .09, z + Math.sin(a) * width * .4,
        size * .047, size * .047, size * .047, j % 3 ? glow : red, 0, 0, 0, j % 3 !== 0);
    }
  }
  s.bead(x, y + size * 1.10, z, size * .12, size * .17, size * .12, glow, 0, 0, 0, true);
}

function candle(s, x, y, z, height = .55, flame = true, tint = glow) {
  s.part('cylinder', x, y + .05, z, .34, .10, .34, gold);
  s.part('cylinder', x, y + height / 2 + .09, z, .16, height, .16, linen);
  if (flame) s.bead(x, y + height + .18, z, .11, .21, .10, tint, 0, 0, 0, true);
}

export function dressRoom(style) {
  const s = sculpt();
  const { width = 4.8, arrangement = 'mantel', accent = red } = style;
  garland(s, width, 1.92, -.3, .42);
  for (const side of [-1, 1]) bow(s, side * width * .49, 1.91, -.15, .38);
  if (arrangement === 'trees') {
    tree(s, -width * .46, 0, .04, 2.25);
    tree(s, width * .46, 0, -.66, 1.85);
    gift(s, -width * .29, 0, .44, .68, .35, .54, accent);
    gift(s, width * .37, 0, .01, .46, .55, .44, ribbons[1]);
  } else if (arrangement === 'window') {
    s.box(0, .89, -.49, width, .18, .54, wood);
    for (let i = 0; i < 17; i++) {
      const x = (i / 16 - .5) * width;
      s.bead(x, 1.02, -.40 + (i % 4) * .035, .5, .10 + (i % 3) * .045, .40, snow);
    }
    for (const x of [-1.2, 0, 1.2]) candle(s, x, 1.04, -.29, .32 + .15 * (1 - Math.abs(x) / 1.2));
  } else if (arrangement === 'wreath') {
    wreath(s, 0, 1, -.17, 1.75);
    for (const side of [-1, 1]) candle(s, side * width * .41, .05, -.1, .65);
  } else {
    for (const side of [-1, 1]) {
      s.box(side * (width * .5 - .3), .40, 0, .56, .80, .52, wood);
      candle(s, side * (width * .5 - .3), .80, .02);
      gift(s, side * (width * .32), .01, .26, .51, .42, .38, side > 0 ? ribbons[1] : accent);
    }
    wreath(s, 0, 1.08, -.29, .81);
  }
  return s.finish();
}

function card(s, color, variant) {
  s.box(0, .32, 0, .99, .66, .065, linen);
  s.box(-.22, .31, .039, .42, .47, .013, color);
  const stamp = variant === 'SGD' ? 'cone' : variant === 'GBP' ? 'bead' : 'box';
  s.part(stamp, .33, .49, .046, .19, .18, .015, color, 0, 0, .09);
  if (variant === 'settled') s.part('ring', .25, .33, .06, .28, .28, .03, red);
  for (let i = 0; i < 3; i++) s.box(.23, .28 - .07 * i, .041, .24, .018, .012, gold);
  wreath(s, -.23, .32, .064, .27);
}

function sleigh(s) {
  s.box(0, .35, 0, .98, .13, .58, red);
  for (const side of [-1, 1]) {
    s.box(0, .10, side * .30, 1.25, .05, .055, gold);
    s.box(.60, .17, side * .30, .21, .046, .05, gold, 0, 0, .71);
    s.box(-.14, .32, side * .30, .06, .41, .05, gold);
    s.box(.10, .46, side * .28, .75, .18, .055, red);
  }
  s.bead(-.22, .64, 0, .5, .53, .52, '#aa8057');
  s.bead(.25, .62, 0, .48, .49, .51, '#8b694d');
}

function toy(s, variant, color) {
  const body = color ?? ['#864b41', '#335a53', '#927043', '#8e4c58', '#99704b', '#465f6a', '#a24c45', '#526b54'][variant];
  if (variant === 0) {
    s.bead(0, .38, 0, .84, .36, .43, body);
    s.box(.33, .54, 0, .22, .42, .23, body, 0, 0, -.47);
    s.bead(.42, .70, 0, .35, .25, .26, body);
    for (const side of [-1, 1]) s.box(0, .11, side * .20, 1, .08, .10, gold);
  } else if (variant === 1) {
    s.box(0, .22, 0, .91, .25, .47, body);
    s.box(-.19, .44, 0, .29, .37, .44, body);
    s.part('cylinder', .25, .39, 0, .33, .49, .36, gold, 0, 0, Math.PI / 2);
    for (const side of [-1, 1]) for (const x of [-.29, .28]) s.bead(x, .17, side * .22, .24, .24, .13, wood);
  } else if (variant === 2) {
    s.box(0, .33, 0, .32, .61, .30, body);
    s.bead(0, .75, 0, .27, .28, .28, linen);
    s.part('cylinder', 0, .92, 0, .28, .23, .28, wood);
    s.box(0, .46, .17, .33, .09, .045, gold);
  } else if (variant === 3) {
    s.part('cone', 0, .31, 0, .64, .50, .64, body, 0, 0, Math.PI);
    s.part('cylinder', 0, .62, 0, .13, .33, .13, gold);
  } else if (variant === 4) {
    s.bead(0, .20, 0, .92, .28, .47, wood);
    s.box(.05, .54, 0, .042, .62, .05, wood);
    s.part('cone', -.10, .54, 0, .39, .49, .095, linen, 0, 0, -.12);
  } else if (variant === 5) {
    s.part('cylinder', 0, .34, 0, .58, .60, .58, body);
    for (const y of [.08, .61]) s.part('cylinder', 0, y, 0, .63, .08, .63, gold);
    for (const x of [-.09, .09]) s.box(x, .68, 0, .07, .06, .74, wood, 0, .30, .1);
  } else if (variant === 6) {
    s.part('cylinder', 0, .40, 0, .11, .79, .11, wood);
    for (let i = 0; i < 5; i++) s.part('cylinder', 0, .09 + i * .13, 0, .56 - i * .091, .13, .56 - i * .091,
      [body, linen, red, pine, gold][i]);
  } else {
    s.box(0, .20, 0, .80, .11, .45, body);
    for (const side of [-1, 1]) {
      s.box(0, .065, side * .2, .91, .061, .082, gold);
      s.box(.43, .13, side * .20, .21, .053, .074, gold, 0, 0, .78);
    }
  }
}

function coinDisplay(count) {
  const geometry = new THREE.CylinderGeometry(.16, .16, .06, 12);
  const material = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .29, metalness: .42,
    emissive: '#d79144', emissiveIntensity: .16 });
  const mesh = new THREE.InstancedMesh(geometry, material, 20);
  const group = new THREE.Group(), coin = new THREE.Object3D(), color = new THREE.Color();
  mesh.frustumCulled = false;
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4, radius = .11 * Math.sqrt(i);
    coin.position.set(Math.cos(a) * radius, .055 + (i % 5) * .082, Math.sin(a) * radius);
    coin.rotation.set(.14, 0, .18);
    coin.updateMatrix();
    mesh.setMatrixAt(i, coin.matrix);
    mesh.setColorAt(i, color.set(i % 3 ? gold : '#e6bd71'));
  }
  mesh.count = count;
  group.add(mesh);
  return group;
}

export function prop(shape, { color = red, variant, count = 20 } = {}) {
  if (shape === 'coin') return coinDisplay(count);
  const s = sculpt();
  switch (shape) {
    case 'log':
      s.part('cylinder', 0, .21, 0, .39, 1.19, .38, '#694031', 0, 0, 1.48);
      s.part('cylinder', -.59, .27, .01, .32, .022, .31, '#a97850', 0, 0, 1.48);
      for (let i = 0; i < 6; i++) s.bead((i - 2.5) * .12, .32, .18, .14, .10, .12, glow, 0, 0, 0, true);
      break;
    case 'flame':
      for (let i = 0; i < 5; i++) s.part('cone', (i - 2) * .13, .23 + i % 2 * .12, 0, .24, .53 + i % 2 * .17, .28, i % 2 ? '#ffab50' : '#e56735', 0, 0, .24 - i * .11, true);
      break;
    case 'roofTree':
      for (let i = 0; i < 5; i++) {
        s.part('cone', 0, .72, -.55 + i * .22, .70 - i * .082, .85, .72 - i * .078, foliage[i % 3], Math.PI / 2);
      }
      for (const z of [-.5, .12]) s.box(0, .63, z, .75, .09, .08, '#976048');
      break;
    case 'treeCar':
    case 'luggageCar':
      s.box(0, .19, 0, 1.26, .29, .55, '#4a6264');
      s.box(.04, .39, 0, .66, .19, .47, '#9baeb1');
      for (const x of [-.38, .40]) for (const z of [-.26, .26]) s.bead(x, .13, z, .25, .25, .15, '#2a2424');
      if (shape === 'treeCar') for (let i = 0; i < 4; i++) {
        s.part('cone', -.31 + i * .19, .55, 0, .34 - i * .048, .48, .35 - i * .048, foliage[i % 3], 0, 0, -Math.PI / 2);
      }
      else s.box(.02, .53, 0, .55, .16, .33, wood);
      break;
    case 'cargo': gift(s, 0, 0, 0, 1.65, .75, .72, '#874c4f'); break;
    case 'gift': gift(s, 0, 0, 0, .72, .56, .62, color); break;
    case 'card': card(s, color, variant); break;
    case 'sleigh': sleigh(s); break;
    case 'sack':
      s.bead(0, .31, 0, .78, .66, .66, '#9c7758');
      s.bead(0, .65, 0, .31, .23, .27, '#a98761');
      bow(s, 0, .57, .14, .35);
      break;
    case 'lantern':
      s.box(0, .07, 0, .31, .12, .31, gold);
      s.box(0, .28, 0, .21, .33, .21, glow, 0, 0, 0, true);
      s.part('cone', 0, .50, 0, .36, .18, .36, wood);
      s.part('ring', 0, .63, 0, .11, .13, .08, gold);
      break;
    case 'cocoa':
      s.part('cylinder', 0, .23, 0, .48, .45, .47, '#b48673');
      s.part('cylinder', 0, .46, 0, .45, .025, .45, '#4c312a');
      s.part('ring', .26, .27, 0, .26, .31, .21, '#b48673');
      for (let i = 0; i < 3; i++) s.box((i - 1) * .10, .49, .065 * (i % 2), .08, .045, .078, linen);
      break;
    case 'cracker':
      s.part('cylinder', 0, .31, 0, .37, .81, .37, red, 0, 0, Math.PI / 2);
      for (const side of [-1, 1]) {
        s.part('cone', side * .45, .31, 0, .44, .32, .44, gold, 0, 0, side * Math.PI / 2);
        s.bead(side * .33, .32, 0, .12, .43, .43, '#c98965');
      }
      break;
    case 'crown':
      s.part('ring', 0, .16, 0, .65, .65, .52, gold, Math.PI / 2);
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7;
        s.part('cone', .31 * Math.cos(a), .29, .31 * Math.sin(a), .22, .30, .19, gold);
      }
      break;
    case 'key':
      s.part('ring', -.29, .46, 0, .25, .24, .12, color === red ? gold : color);
      s.box(.10, .46, 0, .64, .085, .085, color === red ? gold : color);
      for (const x of [.24, .35]) s.box(x, .35, 0, .08, .19, .075, gold);
      break;
    case 'star':
      for (let i = 0; i < 5; i++) {
        const a = i * 2 * Math.PI / 5;
        s.part('cone', -.14 * Math.sin(a), .4 + .14 * Math.cos(a), 0, .29, .38, .14, glow, 0, 0, a);
      }
      break;
    case 'bell':
      s.part('cone', 0, .30, 0, .56, .49, .56, gold);
      s.part('cylinder', 0, .10, 0, .60, .095, .60, '#d0a45f');
      s.box(0, .66, 0, .095, .29, .095, wood);
      s.bead(0, .056, 0, .14, .14, .14, wood);
      break;
    case 'gold':
      for (const x of [-.2, .2]) gift(s, x, 0, 0, .39, .20, .62, '#a2814f');
      break;
    case 'candle':
    case 'candleOut': candle(s, 0, 0, 0, .62, shape === 'candle', color === red ? glow : color); break;
    case 'toy': toy(s, variant, color === red ? undefined : color); break;
    case 'tag':
      s.box(0, .32, 0, .43, .57, .055, linen, 0, 0, .28);
      s.part('ring', -.07, .66, 0, .21, .25, .10, gold);
      for (let i = 0; i < 3; i++) s.box(.04, .25 + i * .08, .04, .23, .018, .023, wood, 0, 0, .28);
      break;
    case 'passbook':
      s.box(0, .32, 0, .79, .57, .13, '#315d51');
      s.box(0, .32, .074, .67, .46, .017, gold);
      s.box(0, .32, .087, .64, .42, .014, '#315d51');
      wreath(s, 0, .32, .12, .26);
      break;
    case 'ice':
      s.bead(0, .43, 0, .63, .84, .51, '#9cc4d8');
      s.bead(.23, .24, .10, .42, .51, .38, '#c4dbe2');
      s.bead(-.22, .20, .03, .36, .39, .35, '#579ab1');
      break;
    case 'paperRing': s.part('ring', 0, .32, 0, .44, .48, .31, color); break;
    case 'cargoRibbon': {
      const [w, h, d] = variant;
      s.box(0, 0, 0, w + .022, h + .023, .18, gold);
      s.box(0, 0, 0, .19, h + .021, d + .024, gold);
      bow(s, 0, h / 2 + .07, 0, .54);
      break;
    }
    case 'stocking':
      s.box(0, .55, 0, .23, .32, .12, linen, 0, 0, -.11);
      s.bead(.02, .32, 0, .29, .51, .17, color);
      s.bead(.12, .16, .02, .38, .20, .19, color);
      break;
    case 'tree': tree(s, 0, 0, 0, variant ?? 1.8); break;
    case 'pineSwag': garland(s, variant ?? 4.4, 0, 0, .39); break;
    case 'fireplace': {
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        const x = side * (.88 + i % 2 * .04);
        s.box(x, .12 + i * .236, 0, .33, .219, .48, ['#7a6860', '#9e8471', '#65514b'][i % 3]);
      }
      s.box(0, 1.27, 0, 2.38, .17, .65, wood);
      s.box(0, .06, .15, 2.1, .12, .65, '#745a4b');
      for (let i = 0; i <= 8; i++) {
        const a = i * Math.PI / 8;
        s.box(Math.cos(a) * .78, .71 + .44 * Math.sin(a), .16, .28, .21, .29, '#9b806b', 0, 0, a - Math.PI / 2);
      }
      break;
    }
    case 'gingerbread':
      s.box(0, .25, 0, .66, .5, .53, '#a36645');
      s.box(.16, .54, 0, .48, .11, .64, linen, 0, 0, -.64);
      s.box(-.16, .54, 0, .48, .11, .64, linen, 0, 0, .64);
      s.box(-.19, .45, -.14, .12, .41, .13, '#8b5440');
      s.box(0, .16, .28, .11, .26, .05, '#56392e');
      s.bead(.20, .32, .28, .10, .10, .062, color === red ? glow : color, 0, 0, 0, true);
      break;
    case 'wreath': wreath(s, 0, .55, 0, .71); break;
    case 'caroler':
      s.part('cone', 0, .33, 0, .39, .61, .34, ['#8e4b52', '#3c605b', '#776755'][variant ?? 0]);
      s.bead(0, .72, .01, .24, .28, .22, ['#c49479', '#9a6655', '#c6aa95'][variant ?? 0]);
      s.part('cone', 0, .90, 0, .28, .24, .27, '#544147', 0, 0, .19);
      s.box(0, .59, .05, .27, .09, .21, linen);
      s.box(-.13, .48, .22, .22, .16, .052, '#647d68', -.25, .12, .07);
      break;
    case 'snowGlobe':
      s.part('cylinder', 0, .12, 0, .95, .23, .95, wood);
      s.part('cylinder', 0, .25, 0, .84, .064, .84, gold);
      s.bead(0, .51, 0, .76, .64, .76, '#85a4b6');
      for (let i = 0; i < 9; i++) s.bead((i % 3 - 1) * .19, .33 + i * .055, .31, .043, .043, .043, snow, 0, 0, 0, true);
      break;
  }
  return s.finish();
}

export function disposeScenery(group) {
  group.removeFromParent();
  group.traverse(object => {
    object.geometry?.dispose();
    object.material?.map?.dispose();
    object.material?.dispose();
  });
}
