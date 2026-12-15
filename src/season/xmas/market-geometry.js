import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { batch, instance, mesh, sign, surface } from '../../venue/market-scene.js';
import { lang } from '../../world/i18n-city.js';
import { LAYOUT } from '../../world/catalog.js';
import { christmasBulb, cranberry, dressLights, dressSolids, evergreen, litPine, pine, timber, wreath } from './dress-geometry.js';

export const christmasMarketName = () => lang() === 'zh' ? '圣诞市集' : 'Christmas Market';

// 木屋正面朝 +Z。结构、叠雪、常青枝和柜上器物共用带顶点色的几何。
function cabinGeometry(ornaments) {
  const parts = [];
  function piece(source, x, y, z, tint, tilt = 0) {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry.rotateZ(tilt).translate(x, y, z);
    const color = new THREE.Color(tint), normals = geometry.attributes.normal, data = [];
    for (let i = 0; i < geometry.attributes.position.count; i++) {
      const shade = .64 + .29 * Math.max(0, normals.getY(i)) + .07 * Math.max(0, normals.getZ(i));
      data.push(color.r * shade, color.g * shade, color.b * shade);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(data, 3));
    parts.push(geometry);
  }
  const box = (x, y, z, w, h, d, color, tilt) => piece(new THREE.BoxGeometry(w, h, d), x, y, z, color, tilt);
  const pot = (x, y, z, r, h, tint) => piece(new THREE.CylinderGeometry(r * .98, r * .76, h, 8), x, y, z, tint);
  const ball = (x, y, z, r, tint) => piece(new THREE.IcosahedronGeometry(r, 0), x, y, z, tint);

  box(0, .08, 0, 2.82, .16, 2.45, '#40312f');
  for (let slat = 0; slat < 12; slat++) {
    const timber = slat % 3 === 1 ? '#714632' : '#624031';
    box((slat - 5.5) * .226, 1.42, -.99, .225, 2.63, .13, timber);
    box((slat - 5.5) * .226, .51, .94, .226, .82, .11, timber);
    for (const side of [-1, 1]) box(side * 1.32, .98, (slat - 5.5) * .175, .1, 1.8, .17, timber);
  }
  for (const x of [-1.33, 1.33]) for (const z of [-1.03, 1.01]) {
    box(x, 1.48, z, .14, 2.83, .14, '#41302a');
  }
  box(0, 1.01, .84, 2.8, .13, .72, '#a27453');
  box(0, 2.76, 1.07, 2.86, .18, .17, '#563628');
  for (const side of [-1, 1]) {
    const tilt = -side * .54;
    box(side * .8, 3.13, 0, 1.9, .16, 2.65, '#664048', tilt);
    box(side * .78, 3.245, 0, 1.95, .16, 2.68, '#dae5f2', tilt);
    box(side * 1.54, 2.84, 0, .19, .14, 2.65, '#bccddf');
  }
  for (let i = 0; i < 17; i++) {
    const x = (i - 8) * .169, y = 2.74 - .12 * Math.sin(Math.PI * i / 16);
    ball(x, y, 1.22, .145 + .018 * (i % 3), i % 2 ? '#254a3a' : '#305440');
    if (i % 4 === 0) ball(x + .04, y, 1.31, .056, '#963d49');
  }
  if (ornaments) {
    for (let i = 0; i < 9; i++) {
      const x = (i % 3 - 1) * .58, y = 1.46 + Math.floor(i / 3) * .36;
      box(x, y + .15, -.26, .013, .28, .013, '#b69369');
      ball(x, y, -.26, .12, ['#986b43', '#983b47', '#7c9ca4'][i % 3]);
    }
  } else {
    pot(-.4, 1.28, .58, .32, .43, '#874733');
    pot(-.4, 1.50, .58, .31, .055, '#be8d64');
    pot(-.4, 1.57, .58, .048, .12, '#ddb284');
    for (let i = 0; i < 4; i++) pot(.32 + .20 * i, 1.16, .83, .074, .15, '#c29e82');
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return geometry;
}

export function buildMarketCabins(root, capacity, outside = false) {
  const wood = outside ? new THREE.MeshBasicMaterial({ color: '#b7b4c0', vertexColors: true })
    : surface('#fff', { vertexColors: true, emissive: '#36241d', emissiveIntensity: .55 });
  const vendors = [false, true].map(ornaments => batch(root, cabinGeometry(ornaments), wood, capacity));
  const bulbs = batch(root, new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#fff' }), capacity * 9);
  const amber = new THREE.Color('#ffc27c');
  return {
    clear() { for (const object of [...vendors, bulbs]) object.count = 0; },
    put(x, y, z, scale, angle, type, count, eve = false, pulse = 0) {
      const cabin = vendors[type % 2];
      instance(cabin, cabin.count, x, y, z, scale, scale, scale, undefined, angle);
      const color = amber.clone().multiplyScalar(.53 + pulse * 1.8 + Math.min(1.4, Math.log2(count + 1) * (eve ? .53 : .38)));
      const sine = Math.sin(angle), cosine = Math.cos(angle);
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * .325 * scale, b = 1.34 * scale;
        const py = y + (2.63 - .13 * Math.sin(Math.PI * i / 8)) * scale;
        instance(bulbs, bulbs.count, x + a * cosine + b * sine, py,
          z - a * sine + b * cosine, .08 * scale, .105 * scale, .08 * scale, color);
      }
    },
  };
}

function createCutout() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -.20, -.55, 0, .2, -.55, 0, .34, .23, 0,
    -.20, -.55, 0, .34, .23, 0, -.31, .23, 0,
  ], 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildMarketPyramid(root, x, z) {
  const tower = new THREE.Group();
  tower.position.set(x, .44, z);
  root.add(tower);
  const oak = surface('#93633e', { emissive: '#906443', emissiveIntensity: .75 });
  const darkOak = surface('#513326', { emissive: '#71513b', emissiveIntensity: .60 });
  const brass = surface('#bb8852', { emissive: '#b58a58', emissiveIntensity: .63, metalness: .32, roughness: .62 });
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd49b').multiplyScalar(1.4) });
  const drum = new THREE.CylinderGeometry(1, 1, 1, 8), block = new THREE.BoxGeometry();
  const cone = new THREE.ConeGeometry(1, 1, 8), people = createCutout();
  people.translate(0, .56, 0);
  const ball = new THREE.SphereGeometry(1, 8, 6);
  mesh(tower, drum, darkOak, 0, .36, 0, 5.1, .72, 5.1);
  mesh(tower, drum, brass, 0, .76, 0, 4.8, .13, 4.8);
  mesh(tower, drum, oak, 0, 7.02, 0, .22, 13, .22);
  const tiers = [];
  const buildings = [LAYOUT[0], ...LAYOUT.slice(1), { id: 'bridge' }].reverse();
  for (let i = 0; i < 4; i++) {
    const r = 4.15 - i * .88, y = 1.18 + i * 2.8;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      const strut = mesh(tower, block, oak, Math.cos(a) * (r + .10), y + 1.31, Math.sin(a) * (r + .10), .17, 2.6, .17);
      strut.rotation.y = -a;
    }
    mesh(tower, cone, darkOak, 0, y + 2.58, 0, r + .38, .87, r + .38);
    const carousel = new THREE.Group();
    carousel.position.y = y;
    tower.add(carousel);
    tiers.push(carousel);
    mesh(carousel, drum, oak, 0, 0, 0, r, .25, r);
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      const px = Math.cos(a) * r * .71, pz = Math.sin(a) * r * .71;
      const place = buildings[i * 6 + k];
      const height = place?.id === 'stadium' ? .64 : .52 + (k * 3 % 5) * .18;
      const carving = mesh(carousel, place?.id === 'stadium' ? drum : place?.id === 'bridge' ? people : block,
        k % 2 ? oak : brass, px, .21 + height / 2, pz, .82, height, .65);
      carving.rotation.y = Math.PI / 2 - a;
      if (place?.id === 'stadium') mesh(carousel, drum, darkOak, px, height + .21, pz, .63, .05, .47);
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, x = Math.cos(a) * 4.57, z = Math.sin(a) * 4.57;
    mesh(tower, drum, brass, x, 1.16, z, .115, .74, .115);
    mesh(tower, ball, warm, x, 1.61, z, .11, .18, .11);
  }
  const fan = new THREE.Group();
  fan.position.y = 13.9;
  tower.add(fan);
  mesh(fan, drum, brass, 0, 0, 0, .45, .45, .45);
  for (let i = 0; i < 10; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = i * Math.PI / 5;
    fan.add(arm);
    mesh(arm, block, oak, 0, 0, 2.1, .145, .115, 4.2);
    const vane = mesh(arm, block, oak, 0, 0, 2.92, .82, .12, 2.42);
    vane.rotation.z = .36;
    mesh(arm, block, brass, 0, .014, 3.86, .86, .105, .08).rotation.z = .36;
  }
  return angle => {
    fan.rotation.y = angle;
    for (let i = 0; i < tiers.length; i++) tiers[i].rotation.y = angle * (i % 2 ? -.58 : .58);
  };
}

export function marketSign(root, x, y, z, w, h, title, size = 77) {
  const board = sign(root, w, h, x, y, z, { fill: '#392a24', ink: '#ffdfad', border: '#b08759', size });
  board.paint(title);
  return board;
}

// 窄进深的人字木门头。屋檐沿入口布置，保留广场与木质旋转塔之间的视线。
export function buildMarketGateway(root) {
  const z = 31;
  const wood = surface('#805435', { emissive: '#805435', emissiveIntensity: .58 });
  const trim = surface('#ac7a50', { emissive: '#936246', emissiveIntensity: .40 });
  const pale = new THREE.MeshBasicMaterial({ color: '#c3d4df' });
  const block = new THREE.BoxGeometry();
  for (const side of [-1, 1]) {
    mesh(root, block, wood, side * 9, 5.05, z, 1.32, 9.10, 1.70);
    mesh(root, block, trim, side * 9, 1.05, z, 1.85, 1.18, 2.17);
    mesh(root, block, trim, side * 9, 8.47, z, 1.66, .35, 2.03);
    mesh(root, block, wood, side * 7.4, 7.34, z, .66, 4.7, 1.02).rotation.z = -side * .76;
    mesh(root, block, wood, side * 5.14, 11.64, z, 11.26, .68, 4.42).rotation.z = -side * .30;
    mesh(root, block, pale, side * 5.18, 12.04, z, 11.26, .26, 4.52).rotation.z = -side * .30;
  }
  mesh(root, block, wood, 0, 9.6, z, 19.6, .88, 1.82);
  mesh(root, block, trim, 0, 9.22, z + .72, 18.5, .15, .35);
  const solids = dressSolids(), bulbs = [];
  const emit = (point, size, color) => bulbs.push({ point, size, color, threshold: 0 });
  for (let i = 0; i < 44; i++) {
    const x = (i - 21.5) * .46;
    const y = 9.28 - .68 * Math.sin(Math.PI * i / 43) ** 2;
    solids.piece('round', [x, y + .21, z + 1.03], [.47, .32 + .1 * (i % 2), .38], i % 2 ? evergreen : pine);
    if (i % 4 === 1) solids.piece('round', [x, y, z + 1.36], [.14, .14, .14], cranberry);
    emit([x, y - .13, z + 1.38], .14, christmasBulb(i));
  }
  for (const side of [-1, 1]) {
    wreath(solids, emit, (x, y, depth) => [side * 9 + x, 6.25 + y, z + .92 + depth], 1.24);
  }
  for (const side of [-1, 1]) {
    const x = side * 14.3;
    solids.piece('box', [x, .83, z + .2], [2.4, .66, 2.4], timber);
    litPine(solids, emit, x, 1.06, z + .2, 4.5);
  }
  solids.mount(root);
  const { near, far } = dressLights(bulbs, { value: new THREE.Vector2(1.4, 1) });
  root.add(near);
  far.geometry.dispose();
  far.material.dispose();
  return marketSign(root, 0, 11.3, z + 2.36, 13.8, 2.03, christmasMarketName, 81);
}
