import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { t } from '../../world/i18n-city-common.js';
import { box, canvas, cyl, lightPool, neon, panel, signTex, tex } from '../../world/kit.js';
import { fbox } from '../../world/facade.js';

const finish = (color, roughness, metalness, emissive = color, intensity = .15) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: intensity });
const stone = finish('#373941', .67, .18, '#66564c', .24);
const paving = finish('#4b4b4c', .7, .15, '#76604d', .21);
const frame = finish('#303845', .42, .48);
const bronze = finish('#9b7149', .38, .51, '#b17640', .26);
const glass = finish('#1d4652', .25, .53, '#285765', .39);
const amber = neon('#e8bb82', .76);
const cyan = neon('#88dce0', .9);
const font = 'system-ui,"PingFang SC",sans-serif';

const towerLevels = [
  [26, 45, 34, 5],
  [94, 44, 33, 6],
  [107, 42, 31.8, 6.5],
  [195, 38, 29, 8],
  [208, 36, 27, 8.5],
  [214, 35, 26, 9],
];
const crownBase = [214.4, 38, 30, 9];
const crownTop = [242.7, 42, 34.4, 9];
const faces = [0, 1, 2, 3];
const mix = THREE.MathUtils.lerp;

function facadeCorner([y, width, depth, x], side, inset = 0) {
  const left = x - width / 2 - inset, right = x + width / 2 + inset;
  const front = -4 + depth / 2 + inset, back = -4 - depth / 2 - inset;
  return [[left, y, front], [right, y, front], [right, y, back], [left, y, back]][side];
}

function stripGeometry(lower, upper, uv = [0, 1, 0, 1]) {
  const surface = new THREE.PlaneGeometry(1, 1);
  const positions = surface.attributes.position, coords = surface.attributes.uv;
  for (let i = 0; i < coords.count; i++) {
    const u = coords.getX(i), v = coords.getY(i);
    const edge = v ? upper : lower;
    positions.setXYZ(i, ...edge[0].map((value, axis) => mix(value, edge[1][axis], u)));
    coords.setXY(i, mix(uv[0], uv[1], u), mix(uv[2], uv[3], v));
  }
  surface.computeVertexNormals();
  return surface;
}

function towerFace(lower, upper, side, { inset = 0, left = 0, right = 1, uv } = {}) {
  const edge = level => {
    const a = facadeCorner(level, side, inset), b = facadeCorner(level, (side + 1) % 4, inset);
    return [left, right].map(u => a.map((value, axis) => mix(value, b[axis], u)));
  };
  return stripGeometry(edge(lower), edge(upper), uv);
}

function joined(group, name, parts, material) {
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  parts.forEach(part => part.dispose());
  mesh.name = name;
  group.add(mesh);
  return mesh;
}

function ledSurface(map, tint, intensity) {
  return new THREE.MeshStandardMaterial({
    map, emissiveMap: map, color: '#bdd3d5', emissive: tint, emissiveIntensity: intensity,
    roughness: .61, metalness: .21,
  });
}

// 主横幅、上段横幅和裙房灯带共用图集。箭头只比较等宽且互不重叠的成交抽样。
function addMarquee(group) {
  const w = 2048, h = 256;
  const [art, ctx] = canvas(w, h);
  const texture = tex(art);
  texture.wrapS = THREE.RepeatWrapping;
  const wraps = [[towerLevels[1], towerLevels[2]], [towerLevels[3], towerLevels[4]]];
  const panels = wraps.flatMap(([lower, upper], tier) => faces.map(side => {
    const width = lower[side % 2 ? 2 : 1], depth = lower[2];
    const phase = (side === 0 ? 0 : side === 1 ? lower[1] : side === 2 ? lower[1] + depth : 2 * lower[1] + depth) / 108;
    const start = phase + tier * .375;
    return towerFace(lower, upper, side, { inset: .24, uv: [start, start + width / 108, 0, 1] });
  }));
  for (const side of faces) {
    const short = side % 2, width = short ? 45.2 : 67.2;
    const edge = new THREE.PlaneGeometry(width, 2.2);
    const uv = edge.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * width / 108 + side * .3);
    panels.push(edge.translate(0, 24.05, short ? 34.1 : 22.58).rotateY(side * Math.PI / 2));
  }
  joined(group, 'exchange-marquee', panels, ledSurface(texture, '#88bdc7', .68));

  let previous, rate, difference = 0;
  function paint() {
    ctx.fillStyle = '#163340';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b48d60';
    ctx.fillRect(0, 0, w, 5);
    ctx.fillRect(0, h - 5, w, 5);
    ctx.textBaseline = 'middle';
    const codes = ['USDC', 'EURC', 'ARC', rate == null ? t('cityPlace_exchange').toUpperCase() : t('cityNow_exchange', { n: rate })];
    codes.forEach((code, i) => {
      const x = i * 512, hasRate = i === 3 && rate != null;
      ctx.fillStyle = i % 2 ? '#17313e' : '#1e3d4b';
      ctx.fillRect(x, 9, 507, h - 18);
      ctx.fillStyle = '#b18c62';
      ctx.fillRect(x + 22, 36, 9, h - 72);
      ctx.fillStyle = i < 2 ? '#ace1db' : '#ead2a7';
      ctx.font = (hasRate ? '700 67px ' : '700 128px ') + font;
      ctx.fillText(code, x + 54, hasRate && difference ? 85 : 129, 425);
      if (hasRate && difference) {
        ctx.fillStyle = difference > 0 ? '#a8d9c7' : '#e7a980';
        ctx.font = '700 76px ' + font;
        ctx.fillText((difference > 0 ? '▲ +' : '▼ −') + Math.abs(difference), x + 54, 169, 422);
      }
    });
    texture.needsUpdate = true;
  }
  texture.userData.localize = paint;
  paint();
  return {
    setTicker(sample) {
      if (!Number.isFinite(sample?.perMinute) || !Number.isFinite(sample.to) || (previous && sample.to <= previous.to)) return;
      const next = Math.round(sample.perMinute);
      const change = previous && sample.blocks === previous.blocks && sample.from > previous.to ? next - rate : 0;
      previous = sample;
      if (rate === next && difference === change) return;
      rate = next;
      difference = change;
      paint();
    },
    update(now, { reduced }) { texture.offset.x = reduced ? 0 : now * .035 % 1; },
  };
}

function towerGlass() {
  const [art, ctx] = canvas(512, 1024);
  const wash = ctx.createLinearGradient(0, 1024, 512, 0);
  wash.addColorStop(0, '#112637');
  wash.addColorStop(.43, '#365b78');
  wash.addColorStop(.58, '#4f7f93');
  wash.addColorStop(.68, '#25495f');
  wash.addColorStop(1, '#182b47');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 512, 1024);
  // 连续玻璃反射跨过楼层，窄竖缝只勾勒玻璃的竖向拼接。
  for (const [x, width, shade] of [[22, 11, '#74a3b021'], [112, 73, '#071b3338'], [288, 61, '#6f9cab26'], [416, 32, '#101f3d42']]) {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(x - 170, 1024);
    ctx.lineTo(x + width - 170, 1024);
    ctx.lineTo(x + width + 110, 0);
    ctx.lineTo(x + 110, 0);
    ctx.closePath();
    ctx.fill();
  }
  for (let x = 31; x < 512; x += 45) {
    ctx.fillStyle = '#0c1b3548';
    ctx.fillRect(x, 0, 2, 1024);
    ctx.fillStyle = '#a5b8c12b';
    ctx.fillRect(x + 2, 0, 1, 1024);
  }
  const texture = tex(art);
  return new THREE.MeshStandardMaterial({
    map: texture, emissiveMap: texture, color: '#c3d1e2', emissive: '#91b8d2',
    emissiveIntensity: .52, metalness: .48, roughness: .24,
  });
}

function addTower(group) {
  const panes = [], corners = [];
  const bottom = towerLevels[0][0], top = towerLevels.at(-1)[0];
  for (const side of faces) {
    for (let i = 1; i < towerLevels.length; i++) {
      const lower = towerLevels[i - 1], upper = towerLevels[i];
      const v = level => (level[0] - bottom) / (top - bottom);
      panes.push(towerFace(lower, upper, side, { uv: [0, 1, v(lower), v(upper)] }));
    }
    const spine = [...towerLevels, crownBase, crownTop];
    for (let i = 1; i < spine.length; i++) {
      corners.push(towerFace(spine[i - 1], spine[i], side, { inset: .34, right: .035 }),
        towerFace(spine[i - 1], spine[i], side, { inset: .34, left: .965 }));
    }
  }
  joined(group, 'exchange-tower-glass', panes, towerGlass());
  joined(group, 'exchange-tower-corners', corners, cyan);

  const [art, ctx] = canvas(1024, 642);
  const texture = tex(art);
  const paint = () => {
    const base = ctx.createLinearGradient(0, 0, 1024, 642);
    base.addColorStop(0, '#295c68');
    base.addColorStop(.6, '#183542');
    base.addColorStop(1, '#102633');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, 642);
    ctx.strokeStyle = '#91bcba';
    ctx.lineWidth = 3;
    ctx.strokeRect(27, 31, 970, 580);
    ctx.strokeStyle = '#c49e6f';
    ctx.strokeRect(43, 50, 938, 538);
    ctx.fillStyle = '#9cc4c4';
    ctx.fillRect(130, 363, 764, 4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#cee6df';
    ctx.font = '760 195px ' + font;
    ctx.fillText(t('cityPlace_exchange').toUpperCase(), 512, 224, 850);
    ctx.font = '700 81px ' + font;
    for (const [i, code] of ['USDC', 'EURC', 'ARC'].entries()) {
      ctx.fillStyle = i === 2 ? '#e6c592' : '#9ac8c6';
      ctx.fillText(code, 228 + i * 284, 459, 232);
    }
    texture.needsUpdate = true;
  };
  texture.userData.localize = paint;
  paint();
  joined(group, 'exchange-crown-led', faces.map(side => towerFace(crownBase, crownTop, side, { inset: .12 })),
    ledSurface(texture, '#add2d2', .8));
  for (const [y, w, d] of [[crownBase[0] - .3, 38.4, 30.4], [crownTop[0] + .1, 42.8, 35.1]]) {
    group.add(box(w, .58, d, bronze, 9, y, -4));
    for (const side of [-1, 1]) {
      group.add(box(w + .13, .68, .27, amber, 9, y + .48, -4 + side * d / 2),
        box(.27, .68, d + .13, amber, 9 + side * w / 2, y + .48, -4));
    }
  }
  const cap = crownTop[0] + .77;
  group.add(box(40.9, 1.15, 32.1, frame, 9, cap, -4),
    box(35.3, 1.18, 27.9, cyan, 9, cap + 1.08, -4),
    box(32.6, .44, 25.2, glass, 9, cap + 2.18, -4));
}

function addCornerScreen(group) {
  const lower = 2.84, upper = 25.62, cx = -24.52, cz = 13.27, radius = 9.24;
  const path = [[cx - radius, -21.3], ...Array.from({ length: 21 }, (_, i) => {
    const angle = Math.PI / 2 * i / 20;
    return [cx - radius * Math.cos(angle), cz + radius * Math.sin(angle)];
  }), [-9.55, cz + radius]];
  const [art, ctx] = canvas(1024, 820);
  const texture = tex(art);
  texture.wrapS = THREE.RepeatWrapping;
  const paint = () => {
    const background = ctx.createLinearGradient(0, 0, 1024, 820);
    background.addColorStop(0, '#2a5663');
    background.addColorStop(.5, '#1b3f50');
    background.addColorStop(1, '#152832');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 1024, 820);
    for (const [y, color] of [[111, '#456d78'], [331, '#295768'], [543, '#204457']]) {
      ctx.fillStyle = color;
      ctx.fillRect(0, y, 1024, 181);
      ctx.fillStyle = '#89a6a7';
      ctx.fillRect(0, y, 1024, 2);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e1c899';
    ctx.font = '650 71px ' + font;
    ctx.fillText(t('cityPlace_exchange').toUpperCase(), 512, 68, 826);
    for (const [i, code] of ['USDC', 'EURC', 'ARC'].entries()) {
      ctx.fillStyle = i === 2 ? '#eacc98' : '#bbe6de';
      ctx.font = '740 154px ' + font;
      ctx.fillText(code, 512, 202 + i * 213, 885);
    }
    texture.needsUpdate = true;
  };
  texture.userData.localize = paint;
  paint();
  let along = 0;
  const edge = ([x, z], y) => [x, y, z];
  const parts = path.slice(1).map((end, i) => {
    const start = path[i], uvStart = along / 28 - .145;
    along += Math.hypot(end[0] - start[0], end[1] - start[1]);
    return stripGeometry([edge(start, lower), edge(end, lower)], [edge(start, upper), edge(end, upper)],
      [uvStart, along / 28 - .145, 0, 1]);
  });
  // 门头上方与曲面接合，保留雨棚、招牌和首层通透门厅。
  const a = [-9.55, cz + radius], b = [17.1, cz + radius];
  parts.push(stripGeometry([edge(a, 17.53), edge(b, 17.53)], [edge(a, upper), edge(b, upper)],
    [along / 28 - .145, (along + b[0] - a[0]) / 28 - .145, .645, 1]));
  joined(group, 'exchange-corner-led', parts, ledSurface(texture, '#9abfc7', .73));
}

export function buildExchange() {
  const group = new THREE.Group();
  const piece = (...args) => group.add(box(...args));
  piece(75, .6, 62, stone, 0, 0, 6);
  piece(66, 2.2, 44, frame, 0, .6, 0);

  // 四层玻璃裙房保留右侧门厅，左前切角为全高弧屏留出空间。
  const skin = { base: '#284650', style: 6, district: 1, temp: 2.8, occ: .87, seed: .27 };
  group.add(fbox(57.45, 22.8, 44, skin, 4.225, 2.8),
    fbox(8.45, 22.8, 35.27, skin, -28.725, 2.8, -4.365));
  for (let floor = 0; floor < 4; floor++) {
    const y = 2.8 + floor * 5.55;
    for (const side of [-1, 1]) {
      piece(66.2, .32, .55, bronze, 0, y, side * 22.1);
      piece(.55, .32, 44.2, bronze, side * 33.1, y);
      for (let z = -17; z <= 17; z += 5.65) piece(.24, 5.17, .28, frame, side * 33.16, y + .33, z);
    }
    for (let x = -13; x < 32; x += 4.55) {
      if (floor < 2 && Math.abs(x - 8) < 11) continue;
      piece(3.8, 4.6, .19, glass, x, y + .59, 22.15);
      piece(.24, 5.17, .3, frame, x - 2.13, y + .32, 22.28);
    }
  }
  piece(68, 1.05, 46, frame, 0, 25.45);
  piece(68.5, .3, .3, amber, 0, 26.5, 22.92);
  addCornerScreen(group);

  addTower(group);

  for (const x of [-27, -18, -9, 0, 9, 18, 27, 34]) {
    for (const z of [27.4, 32.1, 35.5]) piece(x === 34 ? 4.2 : 8.87, .065, z > 34 ? 2.2 : 4.55, paving, x, .6, z);
  }
  for (let i = 0; i < 4; i++) {
    const width = 34 - i, y = 1.24 + i * .52, z = 26.4 - i * .46;
    piece(width, .68 + i * .52, 13 - i * 2, stone, 7, .56, z);
    piece(width - .14, .081, .18, bronze, 7, y, z + 6.47 - i);
  }
  piece(23.5, 10.5, 1.2, frame, 7, 2.65, 22.35);
  for (let x = -.5; x < 16.5; x += 3) {
    piece(2.82, 8.2, .32, glass, x, 2.95, 23.08);
    piece(.13, 7.3, .33, amber, x - 1.2, 3.14, 23.26);
  }
  for (const x of [-7.6, 21.6]) piece(.94, 10.66, .89, bronze, x, .68, 30.6);
  piece(33, 1.45, 11, frame, 7, 11.1, 26.6);
  piece(32.3, .15, .28, amber, 7, 11.25, 32.2);
  piece(32, .21, 10.55, bronze, 7, 12.53, 26.6);
  const sign = panel(signTex([{ text: () => t('cityPlace_exchange').toUpperCase(), color: '#e6c197', blur: 0 }],
    { w: 1024, h: 144, font: '720 103px ' + font, bg: '#192430', border: '#755339' }), 28, 3.9, 1);
  sign.position.set(7, 15.5, 22.62);
  group.add(sign);

  for (const x of [-30, 30]) {
    for (const z of [27.5, 34]) {
      piece(.6, 5.4, .6, bronze, x, .6, z);
      piece(.78, .62, .78, amber, x, 5.85, z);
    }
    group.add(cyl(.1, .17, 10.8, bronze, x * .83, .6, 31));
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.1, 6, 2), new THREE.MeshStandardMaterial({
      color: x < 0 ? '#347279' : '#a27449', side: THREE.DoubleSide, emissive: '#835b38', emissiveIntensity: .22,
    }));
    const points = flag.geometry.attributes.position;
    for (let i = 0; i < points.count; i++) points.setZ(i, .31 * Math.sin(points.getX(i) * 2.4));
    flag.geometry.computeVertexNormals();
    flag.position.set(x * .83 + 1.79, 10.2, 31);
    group.add(flag);
  }
  const pool = lightPool('#eabb87', 23, .65);
  pool.position.set(7, .63, 31);
  pool.scale.y = .55;
  group.add(pool);
  return { group, anchor: new THREE.Vector3(0, 248, -4), hub: new THREE.Vector3(7, 12, 31), ...addMarquee(group) };
}
