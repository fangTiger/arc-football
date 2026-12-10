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
    parcels: [[-.29,.37,.17,.09],[-.08,.37,.19,.17],[.19,.37,.22,.11],[-.2,.60,.30,.11],[.22,.60,.25,.14]],
    jewellery: [[-.24,.24,.18,.36],[.23,.24,.14,.26],[-.24,.59,.31,.10],[.23,.49,.30,.12]],
    cabinets: [[-.23,.03,.23,.66],[.23,.03,.26,.73],[-.23,.33,.32,.09],[.23,.36,.34,.10]],
    papers: [[-.31,.20,.21,.54],[0,.20,.22,.63],[.31,.20,.21,.47], [0,.14,.91,.10]],
    tools: [[-.18,.10,.60,.14],[-.36,.22,.14,.28],[.02,.22,.12,.40],[.28,.06,.24,.51]],
    office: [[-.15,.18,.56,.12],[-.28,.30,.16,.26],[.17,.20,.12,.36],[.33,.46,.19,.13]],
    art: [[-.28,.19,.15,.43],[-.28,.62,.21,.08],[.23,.23,.25,.25],[.23,.48,.16,.09]],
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

  function roof(x, y, z, w, d, h = .9, tint = iron) {
    block(w, .35, d, x, y, z, edge);
    block(w * .92, h, d * .89, x, y + .35, z, tint);
    block(w * .94, .22, d * .92, x, y + .35 + h, z, iron);
    block(w * .44, h * .62, d * .52, x - w * .12, y + .57 + h, z - d * .10, tint);
    block(w * .46, .14, d * .54, x - w * .12, y + .57 + h * 1.62, z - d * .10, stone);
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

  return { block, drum, annulus, window, sign, canopy, roof, paving, finish() {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.raycast = noRaycast;
    parts.forEach(part => part.dispose());
    return mesh;
  } };
}

const dressers = {
  post({ block, window, canopy, roof, paving, sign }) {
    roof(0, 17.07, -1.8, 34.8, 21, 1.12, '#53433c');
    for (const y of [2.6, 10, 14.65]) {
      block(33.6, .24, .51, 0, y, 8.79, edge);
      block(.51, .24, 21.2, 16.6, y, -1.8, edge);
    }
    for (const x of [-12.5, -7, 7, 12.5]) window(x, 3.56, 9.42, 3.45, 5.34, 'parcels');
    for (const z of [-7, 1, 6.5]) window(16.6, 3.55, z, 3.6, 5.25, 'parcels', Math.PI / 2);
    canopy(0, 9.05, 11.9, 12.2, 7.7, 0, false);
    sign(0, 11.8, 9.03, 15.5, 4);
    paving(0, .97, 14.55, 11.7, 5.1);
    for (const x of [-7.3, 7.3]) {
      block(1.32, 2.5, 1.03, x, .92, 12.15, '#86534b');
      block(1.40, .19, 1.15, x, 3.39, 12.15, '#a97561');
      block(.88, .13, .05, x, 2.98, 12.68, dark);
    }
  },
  gold({ block, window, canopy, roof, paving, sign }) {
    roof(0, 14.62, -.7, 27.2, 19, 1.04);
    for (const side of [-1, 1]) {
      window(side * 8.25, 2.3, 8.76, 4.9, 4.88, 'jewellery');
      window(side * 13.08, 2.35, -1, 6.25, 4.88, 'jewellery', side * Math.PI / 2);
      block(.78, 10.2, .70, side * 12.65, 1, 8.39, bronze);
    }
    for (const y of [1.3, 7.52, 12.95]) block(26.2, .26, .36, 0, y, 8.49, edge);
    canopy(0, 8.28, 9.6, 9.65, 3.2, 1);
    sign(0, 10.75, 8.68, 23.2, 4.26, '#f3c576');
    paving(0, 1.01, 9.92, 23.6, 3.6);
  },
  keys({ block, window, canopy, roof, paving, sign }) {
    roof(0, 9.8, 0, 19, 15, .65, '#554439');
    for (const x of [-6.1, 5.9]) window(x, 1.45, 7.64, 4.13, 2.85, 'tools');
    window(9.13, 1.6, -1.4, 5, 3.4, 'tools', Math.PI / 2);
    for (const x of [-8.7, 8.7]) block(.58, 8.9, .56, x, .5, 7.22, bronze);
    block(18.1, .21, .28, 0, 4.65, 7.27, edge);
    sign(0, 6.8, 7.6, 17, 4.6);
    canopy(0, 4.94, 8.14, 5.3, 2.3, .71);
    paving(0, .72, 8.14, 17.4, 2.87);
  },
  arcade({ block, window, canopy, roof, paving, sign }) {
    roof(0, 14.3, -1, 36.6, 24.6, .74, '#504148');
    for (const x of [-11, 11]) window(x, 1.83, 11.01, 10.46, 4.63, 'cabinets');
    window(17.63, 2, -1, 9.1, 4.5, 'cabinets', Math.PI / 2);
    for (const x of [-17, 17]) block(.48, 11.2, .65, x, .8, 10.66, edge);
    block(8.05, 5.8, .25, 0, .89, 11.04, '#695049');
    block(.17, 5.8, .27, 0, .89, 11.22, iron);
    canopy(0, 8.62, 11.3, 34.5, 4.4, .72);
    sign(0, 11.2, 12.13, 25, 6.5, '#e889a5');
    paving(0, .72, 12.3, 37.6, 6.2);
  },
  newsstand({ block, window, canopy, roof, paving, sign }) {
    roof(0, 6.47, -.65, 14.25, 7.85, .4, '#435451');
    for (const x of [-6.28, 6.28]) block(.62, 5.08, .54, x, .57, 4.13, '#7c6e57');
    for (const x of [-3.28, 0, 3.28]) window(x, 2.49, 4.52, 3.05, 2.22, 'papers');
    window(6.60, 2.15, .2, 4.45, 2.65, 'papers', Math.PI / 2);
    block(12, .35, 1.36, 0, 2.26, 4.61, edge);
    block(12.1, .24, .27, 0, .89, 4.2, bronze);
    canopy(0, 5.28, 4.64, 13.55, 2.75, .55);
    sign(0, 7.37, 3.88, 9.9, 1.9, '#edbb83');
    paving(0, .56, 5.04, 15.7, 3.2, 2, 5);
  },
  agents({ block, window, roof, paving, sign }) {
    roof(0, 23.7, -.5, 43.4, 25.5, .57, '#4c5049');
    for (const [x, w] of [[-17.3, 8.04], [-9.7, 5.46], [9.7, 5.46], [17.3, 8.04]]) {
      window(x, 2.72, 13.21, w, 6.0, 'office');
    }
    for (const x of [-22.1, -11.57, 11.57, 22.1]) block(.58, 10.08, .47, x, 11.85, 12.72, edge);
    for (const y of [12.1, 16.42, 21.55]) block(45.45, .19, .54, 0, y, 12.74, bronze);
    sign(0, 13.95, 12.58, 21, 4.6, '#d0e0c8');
    block(12.7, .12, .27, 0, 10.26, 18.05, tube);
    paving(0, 1.53, 14.82, 11.4, 4.48);
  },
  gallery({ block, window, canopy, roof, paving, sign }) {
    roof(0, 18.7, 0, 49.4, 31.5, .77, '#52464c');
    for (const x of [-23.5, -14.6, 14.6, 23.5]) block(.44, 15.6, .74, x, 1.83, 15.09, edge);
    for (const x of [-6.95, 6.95]) {
      block(.44, 8.65, .74, x, 1.83, 15.09, edge);
      block(.44, 1.35, .74, x, 16.1, 15.09, edge);
    }
    for (const x of [-18, -11, 11, 18]) {
      block(5.8, .3, 1.10, x, 4.41, 15.24, edge);
      block(5.75, .27, .88, x, 11.28, 15.35, bronze);
      for (const side of [-1, 1]) block(.22, 6.8, .83, x + side * 2.64, 4.57, 15.29, bronze);
      block(4.60, .15, .12, x, 10.68, 15.52, '#e5bb88');
    }
    window(0, 2.2, 16.16, 7.65, 7.24, 'art');
    window(24.22, 4.7, 4.7, 7.2, 6.48, 'art', Math.PI / 2);
    canopy(0, 10.07, 16.75, 12.18, 4.1, 1.8);
    sign(0, 13.3, 15.14, 19, 4.7);
    paving(0, 1.82, 17.7, 44.6, 5.25);
  },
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
  launchpad({ block, window, canopy, roof, paving, sign }) {
    roof(0, 10.7, -6, 33.3, 15.6, .84, '#50514d');
    window(7.2, 1.4, 2.15, 11.7, 4.5, 'tools');
    window(16.13, 2.05, -5.1, 7.9, 4.6, 'tools', Math.PI / 2);
    canopy(7, 5.97, 3.16, 16, 4.3, .56);
    sign(7, 7.8, 2.14, 15.8, 3.73, '#8fc6b9');
    paving(7.2, .56, 8.45, 15.7, 9.1);
    for (const x of [-13.9, -6.4]) {
      block(1.12, .48, 1.35, x, .57, 6.75, edge);
      for (const y of [4.1, 8.05, 12, 16.1]) block(.74, .19, .73, x, y, 6.75, lining);
    }
    block(8.58, .42, 1.44, -10.15, 17.9, 6.75, bronze);
    block(7.4, .11, .17, -10.15, 18.02, 7.49, '#abd4c3');
  },
  workshop({ block, window, canopy, paving, sign }) {
    for (const x of [-13, 12]) {
      window(x, 2.06, 17.43, 14.8, 6.2, 'tools');
      block(18.5, .29, .8, x, 9.58, 16.94, edge);
      block(17.5, .18, .5, x, 1.74, 17.17, bronze);
    }
    window(26.2, 2.45, 5.6, 13.2, 6, 'tools', Math.PI / 2);
    canopy(-12.5, 10.45, 18.58, 21.4, 4.1, .65);
    sign(-12.7, 13.93, 18.08, 20, 6.88, '#a4cbbc');
    paving(0, .67, 21.25, 49, 7.2);
    for (const x of [-17.4, 0, 17.4]) {
      block(.49, .29, 36.8, x + 8.1, 19.56, -1.5, edge);
      block(.22, .14, 36.2, x + 8.45, 19.52, -1.5, lining);
    }
  },
  vault({ block, drum, window, canopy, paving, sign }) {
    drum(21.9, 22.65, .8, 0, 0, 0, stone, 48);
    drum(20.65, 20.75, .36, 0, 14.85, 0, edge, 48);
    drum(14, 14.7, .48, 0, 19, 0, bronze, 48);
    drum(12.1, 13.4, 1.1, 0, 19.45, 0, iron);
    drum(10.9, 12, .26, 0, 20.55, 0, stone);
    for (let i = -5; i <= 5; i++) {
      if (i === 0) continue;
      const angle = i * TAU / 14;
      const x = Math.sin(angle), z = Math.cos(angle);
      block(.84, 13.7, .49, x * 20.9, .8, z * 20.9, stone, angle);
      block(1.24, .26, .8, x * 20.9, 13.7, z * 20.9, edge, angle);
      if (Math.abs(i) <= 2) window(x * 21.55, 5.7, z * 21.55, 4.55, 4.85, 'office', angle);
    }
    canopy(0, 14.35, 22.45, 15.4, 5.5, .24);
    sign(0, 17.35, 20.29, 23, 5);
    paving(0, .405, 26.24, 17.1, 5.25);
  },
  dock({ block, window, canopy, roof, paving, sign }) {
    roof(0, 30, -.1, 70.6, 7.7, .87, '#4c514b');
    for (const x of [-29, 29]) {
      block(11, 19.3, 9.2, x, .3, 2.1, stone);
      block(11.75, .41, 9.85, x, 19.6, 2.1, edge);
      block(11.4, .37, 9.65, x, 11.45, 2.1, bronze);
      window(x, 11.95, 6.8, 8.6, 5.6, 'office');
      canopy(x, 17.95, 7.35, 11.3, 3.4, 11.45, false);
      for (const shift of [-4.8, 4.8]) block(.48, 17.8, .55, x + shift, .3, 6.87, edge);
    }
    block(60, .82, .82, 0, 14.75, 3.9, edge);
    block(58, .28, .23, 0, 15.56, 4.59, tube);
    for (const x of [-22, -11, 0, 11, 22]) {
      block(7.7, .22, .68, x, 28.59, 4.01, lining);
      block(.28, 2.4, .22, x, 28.46, 4.09, bronze);
    }
    sign(0, 22, 4.23, 66, 13, '#9bcac3');
    paving(0, .405, 6.6, 67.1, 7.25, 2, 10);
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
  clock({ block, annulus, window, canopy, paving }) {
    annulus(40.4, 43, .44, stone);
    annulus(36.65, 37.1, .44, bronze);
    annulus(24.82, 25.31, .44, stone);
    block(20, 4.3, 19.7, 0, .7, 0, stone);
    block(20.6, .42, 20.3, 0, 4.99, 0, edge);
    window(-6, 2.1, 10.02, 4.55, 2.4, 'office');
    window(6, 2.1, 10.02, 4.55, 2.4, 'office');
    window(10.1, 2.1, 2, 6, 2.4, 'office', Math.PI / 2);
    canopy(0, 6.3, 10, 8.55, 4.6, 1.2);
    paving(0, .42, 20, 17, 18.2, 5, 5);
    for (let i = 0; i < 24; i++) {
      const angle = i * TAU / 24;
      block(.13, .035, 8.8, 31 * Math.sin(angle), .43, 31 * Math.cos(angle), bronze, angle);
    }
    for (let i = 0; i < 9; i++) {
      const angle = i * .07, w = 12 - i * .35, y = 2.4 + i * 7.1;
      for (const side of [-1, 1]) {
        const x = side * (w / 2 - .6);
        const z = w / 2 + .075;
        block(.34, 5.95, .25, x * Math.cos(angle) + z * Math.sin(angle), y + .25,
          -x * Math.sin(angle) + z * Math.cos(angle), bronze, angle);
      }
      block(w + .30, .28, w + .30, 0, y + 5.93, 0, edge, angle);
    }
    // 钟面随原面板后仰，灯管扣在上沿，中央读数区域留空。
    block(30.8, .49, 2.7, 0, 96.07, -3.35, edge);
    block(27.3, .12, .29, 0, 96.15, -1.95, tube);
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
  vending({ block, window, canopy, paving, sign }) {
    // 街墙中间留开口，门楣下可直接看见巷内的机台。
    for (const side of [-1, 1]) {
      const x = side * 32.5;
      window(x, 1.35, 15.24, 4.6, 5.9, 'cabinets');
      block(7.2, .58, 6.7, x, 9.05, 12, edge);
      block(6.25, 1.2, 5.8, x, 9.62, 12, '#5c4952');
      canopy(x, 7.3, 14.45, 7.2, 4.4, .15);
    }
    for (const x of [-28, -20, -12, -4, 4, 12, 20, 28]) {
      canopy(x, 7.18, -3.83, 6.15, 4.5, .17, false);
      block(.35, 6.85, .55, x - 2.6, .17, -3.83, edge);
      block(.35, 6.85, .55, x + 2.6, .17, -3.83, edge);
    }
    block(56.2, .62, 4.1, 0, 10.19, 15.27, bronze);
    block(53.1, .15, .29, 0, 10.37, 17.4, tube);
    for (const x of [-25.8, 25.8]) {
      block(.75, 10.04, .74, x, .16, 15.27, stone);
      block(.42, .66, .19, x, 6.65, 15.69, tube);
    }
    sign(0, 14.55, 16.71, 50, 8.3, '#e7a0b4');
    paving(0, .405, 3.3, 69.4, 12.45, 4, 14);
    paving(0, .405, 18.6, 70.7, 5.8, 2, 14);
  },
};

const extraPools = {
  bazaar: [22, .66, 54, .24], clock: [17, .68, 23, .24], dock: [10, .66, 34, .22],
  launchpad: [7, .82, 20, .21], workshop: [22, .93, 25, .25], vending: [4, .66, 35, .28],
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
