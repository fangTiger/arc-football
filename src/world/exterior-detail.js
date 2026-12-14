import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lightPool } from './kit.js';

// 暖石、烟熏金属与琥珀玻璃共用顶点色。立面按朝向压暗，发光面另按高度烘焙。
const stone = '#594d45', edge = '#826d58', iron = '#3f3936', dark = '#242025';
const bronze = '#856348', tube = '#ffd39b', lining = '#b8885c';
const material = new THREE.MeshBasicMaterial({ vertexColors: true });
const cube = new THREE.BoxGeometry().toNonIndexed();
const unit = new THREE.PlaneGeometry().toNonIndexed();
const noRaycast = () => {};
const TAU = Math.PI * 2;

function batch() {
  const parts = [];
  const color = new THREE.Color();
  function add(geometry, tint, shade) {
    const normal = geometry.attributes.normal;
    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      color.set(tint).multiplyScalar(shade ? shade(position.getY(i)) :
        .76 + Math.max(normal.getY(i), 0) * .29 + Math.max(normal.getZ(i), 0) * .24);
      color.toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.deleteAttribute('normal');
    geometry.deleteAttribute('uv');
    parts.push(geometry);
  }

  function block(w, h, d, x, y, z, tint = stone, angle = 0) {
    add(cube.clone().scale(w, h, d).rotateY(angle).translate(x, y + h / 2, z), tint);
  }

  function drum(top, bottom, h, x, y, z, tint, segments = 24) {
    const source = new THREE.CylinderGeometry(top, bottom, h, segments);
    add(source.toNonIndexed().translate(x, y + h / 2, z), tint);
    source.dispose();
  }

  function annulus(inner, outer, y, tint) {
    const source = new THREE.RingGeometry(inner, outer, 64);
    add(source.toNonIndexed().rotateX(-Math.PI / 2).translate(0, y, 0), tint);
    source.dispose();
  }

  // 各场所窗内的剪影使用相对窗格坐标，缩放后轮廓仍与室内用途一致。
  const displays = {
    office: [[-.15,.18,.56,.12],[-.28,.30,.16,.26],[.17,.20,.12,.36],[.33,.46,.19,.13]],
    stall: [[0,.07,.92,.21],[-.29,.27,.19,.18],[0,.27,.20,.13],[.29,.27,.18,.22]],
  };

  function window(x, y, z, w, h, display, angle = 0) {
    const along = Math.cos(angle), across = Math.sin(angle);
    const face = (fw, fh, shift, floor, depth, tint, shade) => {
      const geometry = unit.clone().scale(fw, fh, 1).rotateY(angle).translate(
        x + shift * along + depth * across, y + floor + fh / 2, z - shift * across + depth * along);
      add(geometry, tint, shade);
    };
    block(w * 1.1, h * 1.13, h * .10, x, y - h * .06, z, iron, angle);
    face(w, h, 0, 0, h * .051, '#e9ab72', height => .48 + .64 * (height - y) / h);
    face(w * .96, h * .07, 0, h * .88, h * .053, '#ffd6a1');
    for (const [dx, dy, dw, dh] of displays[display]) {
      face(w * dw, h * dh, w * dx, h * dy, h * .054, '#634035');
    }
    face(w, h * .06, 0, h * .13, h * .056, bronze);
    face(w * .035, h, 0, 0, h * .057, iron);
    block(w * 1.15, h * .075, h * .17, x, y - h * .09, z, edge, angle);
  }

  // 灯箱面板使用场所原贴图。加装前唇、后壳和灯管，避开原文字面。
  function sign(x, y, z, w, h, tint = tube) {
    const bead = Math.min(.28, h * .11);
    block(w + bead * 4, h + bead * 3, .43, x, y - h / 2 - bead, z - .30, iron);
    for (const side of [-1, 1]) {
      block(w + bead * 4, bead, .49, x, y + side * h / 2 - (side < 0 ? bead : 0), z - .05, edge);
      block(bead, h, .48, x + side * (w / 2 + bead / 2), y - h / 2, z - .05, bronze);
    }
    block(w * .9, bead * .35, .17, x, y + h / 2 + bead * .32, z + .21, tint);
  }

  function canopy(x, y, z, w, d, base = 0, posts = true) {
    block(w, .43, d, x, y, z, iron);
    block(w + .24, .17, d + .22, x, y + .43, z, edge);
    block(w - .45, .09, .18, x, y + .09, z + d / 2 + .01, tube);
    block(w * .69, .08, .36, x, y - .05, z + d * .24, lining);
    if (!posts) return;
    for (const side of [-1, 1]) {
      const at = x + (w / 2 - .4) * side;
      block(.48, y - base, .48, at, base, z + d / 2 - .32, bronze);
      block(.74, .21, .74, at, base, z + d / 2 - .32, edge);
    }
  }

  function paving(x, y, z, w, d, rows = 3, cols = 6) {
    const tileW = w / cols, tileD = d / rows;
    block(w, .13, d, x, y, z, dark);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const at = x + (col - (cols - 1) / 2) * tileW;
        const length = z + (row - (rows - 1) / 2) * tileD;
        const tone = ['#77624f', '#826b55', '#6d5c51'][(row * 7 + col * 2) % 3];
        block(tileW - .09, .09, tileD - .09, at, y + .12, length, tone);
      }
    }
    block(w, .13, .26, x, y + .08, z + d / 2, edge);
  }

  return { block, drum, annulus, window, sign, canopy, paving, finish() {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.raycast = noRaycast;
    parts.forEach(part => part.dispose());
    return mesh;
  } };
}

const dressers = {
  apartments({ block, window, canopy, paving, sign }) {
    for (const x of [-12, -6, 0, 6, 12]) window(x, 2.05, 12.26, 5.04, 4.35, 'office');
    window(17.18, 1.9, 9.4, 4.9, 5.08, 'office', Math.PI / 2);
    for (const x of [-16.1, -9, 9, 16.1]) block(.68, 7.1, .48, x, 1.45, 12.08, edge);
    block(36, .28, 1.7, 0, 8.55, 11, bronze);
    canopy(0, 6.86, 13.13, 14.28, 5.2, 1.43);
    sign(0, 10.6, 12.03, 31.5, 5.12);
    paving(0, 1.43, 15.23, 31.4, 5.6);
    block(36.8, .27, 22.1, 0, 81.04, -2.7, edge);
    block(25, 1.2, 4.5, 0, 81.32, -9.9, stone);
    block(25.65, .25, 4.8, 0, 82.52, -9.9, edge);
    for (const x of [-7.2, 8.2]) {
      block(5.7, .42, 5.7, x, 81.08, -.8, edge);
      block(5, .26, 5, x, 85.85, -.8, bronze);
    }
  },
  vault({ block, paving }) {
    paving(0, .715, 31.6, 25.8, 4.8);
    for (const x of [-14.8, 14.8]) {
      for (const z of [27.9, 32]) {
        block(1.5, .38, 1.5, x, .72, z, stone);
        block(.31, 4.0, .31, x, 1.1, z, bronze);
        block(.87, .77, .87, x, 5.05, z, tube);
        block(1.02, .21, 1.02, x, 5.82, z, iron);
      }
    }
  },
  lighthouse({ block, drum, annulus, window, paving }) {
    annulus(14.55, 15.8, 2.04, stone);
    annulus(12.35, 13.05, 2.04, bronze);
    drum(6.45, 6.55, .52, 0, 2.3, 0, stone, 20);
    for (const [y, radius] of [[13.25, 5.01], [29.75, 4.10], [40.8, 3.52]]) {
      drum(radius, radius + .2, .26, 0, y, 0, bronze, 20);
    }
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12, x = Math.sin(a), z = Math.cos(a);
      block(.29, 4.25, .29, x * 2.68, 47.28, z * 2.68, iron, a);
      block(.19, 1.35, .19, x * 4.82, 46.7, z * 4.82, bronze, a);
      block(2.50, .14, .16, x * 4.68, 47.94, z * 4.68, edge, a);
    }
    drum(3.63, 3.69, .27, 0, 51.69, 0, edge, 20);
    drum(2.75, 2.76, .19, 0, 49.12, 0, bronze, 20);
    window(0, 3.05, -5.58, 2.8, 4.63, 'office', Math.PI);
    block(4.16, .42, 2.24, 0, 7.88, -6.02, iron);
    block(4.32, .17, 2.42, 0, 8.23, -6.02, edge);
    block(3.7, .08, .17, 0, 7.96, -7.2, tube);
    for (const x of [-1.86, 1.86]) block(.31, 5.54, .32, x, 2.37, -6.87, bronze);
    // 海侧黄铜入口铭牌，照明沿塔身保留暖色。
    block(2.68, .58, .19, 0, 8.57, -5.37, bronze);
    block(2.27, .09, .13, 0, 8.85, -5.5, tube);
    paving(0, 2.35, -10.1, 4.5, 8.5, 6, 3);
  },
  bazaar({ block, window, canopy, paving, sign }) {
    paving(4, .405, 26.1, 94.6, 8.1, 3, 15);
    for (const x of [-46, 46]) {
      block(3.1, 14.8, 3.1, x, .2, 25.9, '#654b46');
      block(4.5, .55, 4.5, x, .22, 25.9, edge);
      block(4, .52, 4.2, x, 14.55, 25.9, bronze);
      block(.32, 12.2, .23, x, 1.15, 27.54, '#d2997b');
    }
    canopy(0, 16.94, 23.2, 96.5, 6.9, 0, false);
    sign(0, 18.6, 27.33, 55, 7.85, '#eba1ad');
    for (let col = 0; col < 9; col++) {
      const x = -36 + col * 9;
      for (const z of [11, 25]) {
        window(x, .52, z + 2.6, 5.34, 2.42, 'stall');
        block(6.68, .24, 1.7, x, 3.11, z + 2.3, col % 2 ? '#875660' : '#9b7054');
        block(6.55, .08, .16, x, 3.04, z + 3.14, tube);
      }
    }
  },
};

function vaultLighting(group) {
  const pool = lightPool('#ffb773', 1, 1.15);
  const transforms = [];
  const pose = new THREE.Object3D();
  // 贴在鼓座前的竖向补光对准柱间，左右台阶的光池沿石阶纵向拉长。
  for (let i = 0; i < 22; i++) {
    const a = i * TAU / 22, x = Math.sin(a), z = Math.cos(a);
    if (z > .52 && Math.abs(x) < .64) continue;
    pose.position.set(x * 18.9, 6.2, z * 18.9 - 1.5);
    pose.rotation.set(0, a, 0);
    pose.scale.set(2.25, 7.2, 1);
    pose.updateMatrix();
    transforms.push(pose.matrix.clone());
  }
  for (const a of [-1.39, -1.08, -.83, .83, 1.08, 1.39]) {
    pose.position.set(20.0 * Math.sin(a), 2.925, -1.5 + 20.0 * Math.cos(a));
    pose.rotation.set(-Math.PI / 2, 0, 0);
    pose.scale.set(2.35, 2.65, 1);
    pose.updateMatrix();
    transforms.push(pose.matrix.clone());
  }
  for (const x of [-14.8, 14.8]) for (const z of [27.9, 32]) {
    pose.position.set(x, .77, z);
    pose.rotation.set(-Math.PI / 2, 0, 0);
    pose.scale.set(4.35, 4.8, 1);
    pose.updateMatrix();
    transforms.push(pose.matrix.clone());
  }
  const lights = new THREE.InstancedMesh(pool.geometry, pool.material, transforms.length);
  lights.name = '金库入口暖光';
  lights.userData.groundGlow = true;
  lights.raycast = noRaycast;
  lights.renderOrder = pool.renderOrder;
  transforms.forEach((matrix, i) => lights.setMatrixAt(i, matrix));
  group.add(lights);
}

const extraPools = {
  bazaar: [22, .66, 54, .24],
};

export function dressExterior(id, group) {
  const dress = Object.hasOwn(dressers, id) && dressers[id];
  if (!dress) return;
  const detail = new THREE.Group();
  detail.name = 'exterior-detail';
  detail.userData.exteriorDetail = true;
  const geometry = batch();
  dress(geometry);
  detail.add(geometry.finish());
  if (id === 'vault') vaultLighting(detail);
  const pool = extraPools[id];
  if (pool) {
    const [z, y, radius, strength] = pool;
    const light = lightPool('#ffca91', radius, strength);
    light.position.set(0, y, z);
    light.raycast = noRaycast;
    detail.add(light);
  }
  group.add(detail);
}
