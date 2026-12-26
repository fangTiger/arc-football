import { t } from './i18n-city-common.js';
import { createLighthouseBeam } from '../venue/lighthouse/beam.js';
// 场所构建器：每个场所返回 { id, group, anchor（标签位置）, hub（数据流端点）, update? }
// 首批/第二批亮灯；第三批用暗色剪影 + "施工中"脚手架（status: 'soon'）
import * as THREE from 'three';
import { buildFx as fx } from '../venue/fx/exterior.js';
import { C, rng, canvas, tex, neon, glowTex, glowBillboards, panel, signTex, lightPool, box, cyl, torus, prism, bake } from './kit.js';
import { fbox } from './facade.js';

const dark = new THREE.MeshStandardMaterial({ color: '#141a26', roughness: .7, metalness: .3 });
const stone = new THREE.MeshStandardMaterial({ color: '#1d2333', roughness: .55, metalness: .2 });
const metal = new THREE.MeshStandardMaterial({ color: '#232a3a', roughness: .35, metalness: .8 });
const silhouette = new THREE.MeshStandardMaterial({ color: '#0b0f18', roughness: .9, metalness: .1 });
const glow = (col, k = 1.6) => new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(col).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
// 画质档位：低档（手机）去掉装饰性光晕精灵、减少灯笼数量与面数
let LOW = false;
export function setPlaceQuality(q) { LOW = q === 'low'; }
function sprite(col, s, x, y, z, k) { if (LOW) { const o = new THREE.Object3D(); o.position.set(x, y, z); return o; } const sp = new THREE.Sprite(glow(col, k)); sp.scale.set(s, s, 1); sp.position.set(x, y, z); sp.userData.dynamic = true; return sp; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 集装箱：4 种低饱和色 + 0.12 倒角 + 纵向压筋（法线贴图）
const BOX_PAL = ['#5d6876', '#6f5d52', '#4f6564', '#77736a'];
let ribT;
function ribNormal() {
  if (ribT) return ribT;
  const W = 128, [c, g] = canvas(W, 8), img = g.createImageData(W, 8);
  for (let x = 0; x < W; x++) { const d = Math.cos(x / W * Math.PI * 2 * 10) * .9, n = Math.hypot(d, 1);
    for (let y = 0; y < 8; y++) { const i = (y * W + x) * 4; img.data[i] = (-d / n * .5 + .5) * 255; img.data[i + 1] = 128; img.data[i + 2] = (1 / n * .5 + .5) * 255; img.data[i + 3] = 255; } }
  g.putImageData(img, 0, 0); ribT = tex(c, false); ribT.wrapS = ribT.wrapT = THREE.RepeatWrapping; return ribT;
}
const boxMat = () => new THREE.MeshStandardMaterial({ roughness: .55, metalness: .35, normalMap: ribNormal(), normalScale: new THREE.Vector2(.8, .8) });
const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// ---------------- 金融区 ----------------
const finish = (color, emissiveIntensity = .26, metalness = .16) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity, metalness, roughness: .67 });

function entranceSteps(group, stone, trim, width, steps, z) {
  for (let i = 0; i < steps; i++) {
    const depth = (steps - i) * 1.05;
    group.add(box(width - i * .35, .57, depth, stone, 0, .64 + i * .57, z + depth / 2),
      box(width - i * .35, .055, .08, trim, 0, 1.15 + i * .57, z + depth));
  }
}

function mintFacade(group, wall, edge) {
  const [surface, ctx] = canvas(256, 384);
  const glass = ctx.createLinearGradient(0, 14, 0, 374);
  glass.addColorStop(0, '#a85b33');
  glass.addColorStop(.52, '#dfa36b');
  glass.addColorStop(1, '#ffc38b');
  for (const [inset, tint] of [[5, '#211b1d'], [15, '#8b674a'], [25, glass]]) {
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(128, 127, 128 - inset, Math.PI, 0);
    ctx.lineTo(256 - inset, 384 - inset);
    ctx.lineTo(inset, 384 - inset);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#533429';
  for (const x of [92, 160]) ctx.fillRect(x, 36, 5, 326);
  for (const y of [138, 223, 304]) ctx.fillRect(25, y, 206, 6);
  const window = new THREE.MeshStandardMaterial({ emissive: '#f4ae72', emissiveIntensity: .78, emissiveMap: tex(surface),
    color: '#9a623d', roughness: .53 });
  // 远景去掉纹理时仍使用拱窗实体轮廓。
  const outline = [[-.48, -.49], [.48, -.49], ...Array.from({ length: 13 }, (_, i) => {
    const a = i * Math.PI / 12;
    return [.48 * Math.cos(a), .165 + .329 * Math.sin(a)];
  })];
  const opening = new THREE.BufferGeometry();
  const uv = outline.flatMap(([x, y]) => [x + .5, y + .5]);
  opening.setAttribute('position', new THREE.Float32BufferAttribute(outline.flatMap(([x, y]) => [x, y, 0]), 3));
  opening.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  opening.setIndex(Array.from({ length: outline.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
  opening.computeVertexNormals();
  for (const yaw of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const side = Math.abs(Math.sin(yaw)) > .5;
    const facade = new THREE.Group();
    facade.rotation.y = yaw;
    facade.position.set(Math.sin(yaw) * 33.1, 0, Math.cos(yaw) * 20.1 - 5);
    for (const x of side ? [-14, -7, 0, 7, 14] : [-28, -20, -12, 12, 20, 28]) {
      const litWindow = new THREE.Mesh(opening, window);
      litWindow.scale.set(side ? 4.3 : 5.7, 12.2, 1);
      litWindow.position.set(x, 11.2, .19);
      facade.add(litWindow, box(side ? 4.8 : 6.1, .42, .78, edge, x, 4.75, .17));
    }
    for (const x of side ? [-18, -10.5, -3.5, 3.5, 10.5, 18] : [-32, -24, -16, -8, 8, 16, 24, 32]) {
      facade.add(box(.77, 17, .64, wall, x, 3, .14), box(1.12, .46, .84, edge, x, 19.45, .15));
    }
    group.add(facade);
  }
}

function mintWorks(group, shell, roof, edge, heat) {
  const steel = finish('#444449', .38, .24);
  // 两翼沿主厂房展开，南侧让出原有集装箱、车道与门前广场。
  for (const [x, z, w, depth, height] of [[-44, -16.2, 20, 26, 13.2], [44.1, -9.35, 20.6, 36.6, 14.7]]) {
    const front = z + depth / 2;
    group.add(box(w, height, depth, shell, x, .62, z),
      box(w + .72, .72, depth + .72, edge, x, height + .62, z),
      box(w - 1.3, .78, depth - 1.2, roof, x, height + 1.28, z),
      box(w - .95, .21, .33, heat, x, height + .77, front + .38),
      box(w - 1.05, 2.15, .30, steel, x, height - 3.45, front + .16),
      box(w - 1.45, .73, 1.85, steel, x, .57, front + .93));
    const canopy = box(w + .12, .30, 2.25, roof, x, 7.13, front + 1.05);
    canopy.rotation.x = -.09;
    group.add(canopy);
    for (const offset of [-5.9, 0, 5.9]) {
      group.add(box(4.90, 1.46, .13, heat, x + offset, height - 3.12, front + .34),
        box(.16, 1.51, .19, steel, x + offset, height - 3.14, front + .44),
        box(4.78, 5.2, .11, edge, x + offset, 1.33, front + .07),
        box(4.25, 4.78, .15, steel, x + offset, 1.37, front + .17),
        box(3.80, .72, .14, heat, x + offset, 5.0, front + .25),
        box(4.23, .11, .12, edge, x + offset, 3.56, front + .23));
    }
    for (const offset of [-8.8, -2.95, 2.95, 8.8]) {
      group.add(box(.56, height - 1, .56, edge, x + offset, 1.1, front + .17));
    }
    for (const dx of [-6.85, -3.42, 0, 3.42, 6.85]) {
      group.add(box(.14, .18, depth - 1.94, edge, x + dx, height + 2.03, z));
    }
    const side = Math.sign(x), wall = x + side * w / 2;
    for (let along = z - depth / 2 + 3; along < front - 2; along += 5.5) {
      group.add(box(.25, 2.6, 3.65, steel, wall, height - 4.2, along),
        box(.19, 1.72, 3.11, heat, wall + side * .15, height - 3.75, along),
        box(.19, 1.83, .12, edge, wall + side * .27, height - 3.8, along));
    }
  }
  // 后场工段与右侧熔炼塔相连，塔身外露风管和检修窗。
  group.add(box(30, 9.7, 9.1, shell, 15, .6, -28.9),
    box(31.1, .81, 9.6, roof, 15, 10.3, -28.9),
    box(7.9, 19.6, 10.2, shell, 43.8, 14.6, -24.9),
    box(8.65, .83, 10.9, edge, 43.8, 33.85, -24.9),
    box(7.55, .70, 9.9, roof, 43.8, 34.69, -24.9),
    box(5.3, 3.3, .15, steel, 43.8, 29.72, -19.75),
    box(4.7, 2.4, .19, heat, 43.8, 30.13, -19.65));
  for (const x of [42.5, 43.8, 45.1]) group.add(box(.19, 2.4, .18, steel, x, 30.13, -19.57));
  for (const z of [-27.7, -23.9]) {
    group.add(cyl(.47, .47, 16.9, edge, 48.4, 13.25, z, 10),
      cyl(.64, .64, .32, steel, 48.4, 28.8, z, 10),
      box(7.2, .67, .84, steel, 47.0, 17.1, z));
  }
  // 月台外侧的料架分三排，给既有卡车留出中间的装卸线。
  for (const z of [16.4, 23.5, 30.6]) {
    group.add(box(9.4, .20, 5.8, edge, 46.25, .52, z),
      box(8.4, .50, 4.55, steel, 46.25, .71, z),
      box(8.45, .145, .14, heat, 46.25, .90, z + 2.23));
    for (const dx of [-3.57, 0, 3.57]) {
      for (const dz of [-1.79, 1.79]) group.add(box(.19, 2.18, .19, edge, 46.25 + dx, .75, z + dz));
    }
    for (const az of [-1.22, 0, 1.22]) {
      group.add(box(6.78, .44, .94, roof, 46.25, 1.24, z + az),
        box(6.32, .34, .82, edge, 46.25, 1.69, z + az),
        box(5.90, .31, .62, steel, 46.25, 2.04, z + az));
    }
  }
}

function mintSkylights(group, roof, edge, glass) {
  const lights = new THREE.Group();
  lights.name = '造币厂锯齿天窗';
  const tooth = prism([[0, 0], [7.5, 0], [0, 2.65]], 7.4).rotateY(Math.PI / 2);
  for (const x of [-22, 0, 22]) {
    lights.add(box(8.15, .84, 35.6, edge, x, 27.13, -5),
      box(8.35, .17, 35.8, roof, x, 27.96, -5));
    for (const z of [-17.5, -9.25, -1, 7.25]) {
      const hood = new THREE.Mesh(tooth, roof);
      hood.position.set(x - 3.7, 28.13, z);
      lights.add(hood, box(7.56, 2.68, .36, edge, x, 28.13, z - .15),
        box(6.97, 2.06, .09, glass, x, 28.40, z + .08),
        box(7.85, .22, .59, roof, x, 30.72, z - .1));
      for (const dx of [-2.12, 0, 2.12]) {
        lights.add(box(.15, 2.20, .11, roof, x + dx, 28.37, z + .17));
      }
    }
  }
  group.add(lights);
}

function mint() {
  const g = new THREE.Group();
  const shell = finish('#694535', .49);
  const roof = finish('#544841', .44, .21);
  const edge = finish('#886649', .31);
  const trim = neon('#e8a66c', .79);
  const furnace = neon('#ff983f', .93);
  g.add(box(68.5, 1.3, 42, edge, 0, .5, -5), box(66, 19.6, 40, shell, 0, 1.7, -5));
  mintFacade(g, shell, edge);
  const glazing = neon('#edaa64', .72);
  mintWorks(g, shell, roof, edge, glazing);
  for (const x of [-22, 0, 22]) {
    const roofSection = new THREE.Mesh(prism([[-11, 0], [11, 0], [11, 1], [0, 7], [-11, 1]], 41), roof);
    roofSection.position.set(x, 21.25, -25.5);
    g.add(roofSection, box(21.8, .18, .24, trim, x, 21.2, 15.7),
      box(.43, .33, 40.6, edge, x, 28.13, -5));
    for (const side of [-1, 1]) {
      for (const ridge of [2.3, 5.1, 8]) {
        g.add(box(.17, .18, 40.8, edge, x + ridge * side, 28.23 - ridge * 6 / 11, -5));
      }
      const rake = box(12.7, .4, .72, edge, x + side * 5.5, 25.04, 15.65);
      rake.rotation.z = -side * .50;
      g.add(rake);
    }
  }
  mintSkylights(g, roof, edge, furnace);
  g.add(box(20.2, 2.6, 8, edge, 0, .6, 17.4), box(18, 12, 6.9, shell, 0, 3.2, 17.5),
    box(19, .78, 7.7, edge, 0, 14.6, 17.7), box(12, 8.8, .27, roof, 0, 3.2, 21.1),
    box(9, 5.8, .30, furnace, 0, 3.35, 21.27));
  for (const x of [-4, -2, 0, 2, 4]) g.add(box(.19, 5.8, .26, roof, x, 3.4, 21.5));
  entranceSteps(g, edge, trim, 19, 4, 21.4);
  const badge = new THREE.Group();
  badge.position.set(0, 24.15, 15.64);
  const coin = cyl(2.78, 2.78, .45, edge, 0, 0, 0, 24);
  coin.rotation.x = Math.PI / 2;
  badge.add(coin);
  for (const radius of [1.93, 2.48]) {
    const ring = new THREE.Mesh(torus(radius, .09, 5, 32), trim);
    ring.position.z = .65;
    badge.add(ring);
  }
  const halo = new THREE.Mesh(torus(2.80, .072, 5, 36), neon('#ffd08b', 1.19));
  halo.position.z = .51;
  badge.add(halo);
  const stamp = box(1.66, 1.66, .22, trim);
  stamp.position.set(0, 0, .66);
  stamp.rotation.z = Math.PI / 4;
  badge.add(stamp);
  g.add(badge);
  const chimneyLight = neon(C.orange, 1.1).clone();
  const smoke = [];
  const vapour = new THREE.SpriteMaterial({ map: glowTex(), color: '#bf9880', depthWrite: false, transparent: true });
  for (const [i, [x, h]] of [[-25, 42], [-11, 48], [4, 45], [19, 39]].entries()) {
    const z = -19;
    g.add(cyl(1.85, 3, h, shell, x, 0, z, LOW ? 8 : 18),
      cyl(2.42, 2.20, 1.16, edge, x, h - 1.3, z, 14),
      cyl(2.47, 2.47, .40, chimneyLight, x, h - .53, z, 18),
      cyl(1.76, 2.48, .17, roof, x, h - .12, z, 18));
    for (const y of [h - 3, h - 8, h - 15]) g.add(cyl(2.16, 2.29, .24, edge, x, y, z, 14));
    if (LOW) continue;
    const puff = new THREE.Sprite(vapour.clone());
    puff.userData.dynamic = true;
    puff.position.set(x, h + 1, z);
    puff.scale.setScalar(4.3);
    g.add(puff);
    smoke.push({ puff, x, z, h, offset: i * .25 });
  }
  const sign = panel(signTex([{ text: () => t('citySignMint'), color: '#ffe3c2', font: '700 110px system-ui,"PingFang SC",sans-serif', glow: '#ff9a3c', blur: 6 }],
    { w: 1024, h: 240, bg: '#211b1c', border: '#c4976d', glow: 4 }), 16, 3.75, .93);
  sign.position.set(0, 12.4, 21.1);
  g.add(sign);
  g.add(sprite('#ff9b57', 15, 0, 5.8, 22, .22));
  return {
    group: g, anchor: V(0, 52, 0), hub: V(8, 18, 6), beamTarget: V(2, 19, 4),
    update(time, { mintHeat = 0 } = {}) {
      chimneyLight.color.set(C.orange).multiplyScalar(1.1 + mintHeat * .48);
      for (const { puff, x, z, h, offset } of smoke) {
        const q = (time / 10 + offset) % 1;
        puff.position.set(x + q * 5, h + .9 + q * 10.4, z - q * 2.8);
        puff.scale.setScalar(4.3 + q * 10.6);
        puff.material.opacity = .47 * Math.sin(Math.PI * q) * (1 + mintHeat * .13);
      }
    },
  };
}

function vaultDome(segments) {
  const [art, ctx] = canvas(512, 256);
  // 对照汇兑所的金属板做法，竖缝、板脊和铜色氧化层沿穹面展开。
  const copper = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [position, color] of [[0, '#bd8550'], [.30, '#a46a42'], [.68, '#795039'], [1, '#4c352c']]) {
    copper.addColorStop(position, color);
  }
  ctx.fillStyle = copper;
  ctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = '#281915ad';
    ctx.fillRect(x, 0, 5, 256);
    ctx.fillStyle = '#ffca807d';
    ctx.fillRect(x + 5, 0, 2, 256);
    ctx.fillStyle = '#e4ac6942';
    ctx.fillRect(x + 7, 0, 3, 256);
    ctx.fillStyle = '#3c231c57';
    ctx.fillRect(x + 26, 0, 6, 256);
  }
  for (const y of [49, 97, 146, 190, 227, 249]) {
    ctx.fillStyle = '#462c224c';
    ctx.fillRect(0, y, 512, 2);
    ctx.fillStyle = '#dda36641';
    ctx.fillRect(0, y + 2, 512, 1);
  }
  const map = tex(art);
  const material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#e5ad78',
    emissiveIntensity: .66, roughness: .49, metalness: .45 });
  const profile = [[15.35, 0], [15.35, .50], [14.96, 2.05], [13.75, 4.30],
    [11.75, 6.48], [8.75, 8.40], [5.25, 9.56], [2.64, 10.05], [0, 10.15]];
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const angle = Math.atan2(position.getX(i), position.getZ(i));
    const rib = 1 + .033 * Math.max(0, Math.cos(angle * 16)) ** 2;
    position.setX(i, position.getX(i) * rib);
    position.setZ(i, position.getZ(i) * rib);
  }
  geometry.computeVertexNormals();
  const dome = new THREE.Mesh(geometry, material);
  dome.name = '金库铜穹顶';
  dome.position.set(0, 27.65, -1.5);
  return dome;
}

function vault() {
  const g = new THREE.Group();
  const masonry = finish('#78614f', .39);
  const granite = finish('#524845', .46);
  const limestone = finish('#a28a6a', .33);
  const crown = finish('#b28951', .40, .45);
  const light = neon('#edb979', .90);
  const segments = LOW ? 24 : 48;
  g.add(cyl(23, 24, 1.2, granite, 0, .5, -1.5, segments),
    cyl(22.1, 23, 1.2, limestone, 0, 1.7, -1.5, segments),
    cyl(17.7, 18.8, 20.3, masonry, 0, 2.9, -1.5, segments),
    cyl(21.5, 22.4, 1.4, limestone, 0, 21.9, -1.5, segments),
    cyl(21.4, 21.4, .22, light, 0, 23.35, -1.5, segments),
    cyl(15.5, 19.6, 3.9, granite, 0, 23.57, -1.5, segments),
    cyl(15.6, 15.6, .26, crown, 0, 27.45, -1.5, segments));
  const dome = vaultDome(LOW ? 48 : 96);
  const copper = finish('#71492e', .48, .33);
  const lamp = neon('#ffc181', .92);
  g.add(dome, cyl(15.69, 15.69, .115, lamp, 0, 27.65, -1.5, segments),
    cyl(1.64, 2.42, .73, limestone, 0, 37.37, -1.5, 16),
    cyl(1.39, 1.39, 2.22, lamp, 0, 38.03, -1.5, 16),
    cyl(.25, 2.11, 1.24, copper, 0, 40.24, -1.5, 16),
    cyl(.08, .20, .32, light, 0, 41.40, -1.5, 10));
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    g.add(cyl(.17, .21, 2.27, limestone, Math.sin(a) * 1.57, 38, -1.5 + Math.cos(a) * 1.57, 8));
  }
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI / 10, x = Math.cos(a), z = Math.sin(a);
    const trim = box(1.38, 1.88, 1.82, limestone, x * 17.56, 24.35, z * 17.56 - 1.5);
    const pane = box(.82, 1.49, 1.85, lamp, x * 17.74, 24.52, z * 17.74 - 1.5);
    trim.rotation.y = pane.rotation.y = Math.PI / 2 - a;
    g.add(trim, pane);
  }
  for (let i = 0; i < 22; i++) {
    const a = (i + .5) * Math.PI / 11;
    const x = Math.sin(a) * 20.45, z = Math.cos(a) * 20.45 - 1.5;
    if (z > 10 && Math.abs(x) < 12) continue;
    g.add(cyl(1.04, 1.18, .82, granite, x, 2.90, z, 12),
      cyl(.65, .86, 17.15, limestone, x, 3.72, z, LOW ? 8 : 16),
      cyl(1.07, .68, 1.03, limestone, x, 20.87, z, 12));
  }
  const arch = new THREE.Mesh(prism([
    [-13, 0], [13, 0], [13, 12], [11, 17.1], [6.6, 21], [0, 22.3], [-6.6, 21], [-11, 17.1], [-13, 12],
  ], 7.1), granite);
  arch.position.set(0, 2.6, 16.7);
  g.add(arch, box(27, 2.65, 7.3, granite, 0, .55, 20.3));
  entranceSteps(g, granite, light, 27.2, 4, 23.9);
  for (const x of [-12.05, 12.05]) g.add(box(1.0, 13.2, .78, limestone, x, 2.6, 23.65),
    box(1.4, .48, .94, limestone, x, 15.8, 23.67));
  const frame = new THREE.Mesh(torus(11.13, .47, 9, segments), limestone);
  frame.position.set(0, 13.2, 23.83);
  g.add(frame);
  const door = new THREE.Group();
  door.position.set(0, 13.2, 24.09);
  door.scale.setScalar(1.61);
  door.add(new THREE.Mesh(torus(6.4, .17, 8, segments), light));
  // 门板：同心凹槽 + 放射铆钉（贴图 + 凹凸），中心转盘
  const [dc, dx] = canvas(512, 512); dx.fillStyle = '#8d7863'; dx.fillRect(0, 0, 512, 512);
  for (const [r0, w, a] of [[236, 14, .55], [196, 8, .45], [150, 10, .5], [104, 6, .45], [62, 8, .5]]) { dx.strokeStyle = `rgba(10,14,22,${a})`; dx.lineWidth = w; dx.beginPath(); dx.arc(256, 256, r0, 0, 7); dx.stroke(); }
  for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2; dx.fillStyle = 'rgba(241,196,126,.85)'; dx.beginPath(); dx.arc(256 + Math.cos(an) * 216, 256 + Math.sin(an) * 216, 7, 0, 7); dx.fill(); }
  for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; dx.strokeStyle = 'rgba(10,14,22,.35)'; dx.lineWidth = 4; dx.beginPath(); dx.moveTo(256 + Math.cos(an) * 110, 256 + Math.sin(an) * 110); dx.lineTo(256 + Math.cos(an) * 146, 256 + Math.sin(an) * 146); dx.stroke(); }
  const dt = tex(dc);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(6.15, 6.15, .77, segments), granite);
  plate.rotation.x = Math.PI / 2;
  const face = new THREE.Mesh(new THREE.CircleGeometry(5.92, segments),
    new THREE.MeshStandardMaterial({ map: dt, emissiveMap: dt, emissive: '#ffddac', emissiveIntensity: .50,
      bumpMap: dt, bumpScale: .57, roughness: .51, metalness: .36 }));
  face.position.z = .42;
  door.add(plate, face);
  // 低档把凹槽和门体金属合批，为金库招牌保留一次绘制。
  const groove = finish('#463a32', .36, .28);
  for (const [radius, thickness] of [[4.6, .14], [2.6, .12]]) {
    const rim = new THREE.Mesh(torus(radius, thickness, 8, 64), groove);
    rim.position.z = .52;
    door.add(rim);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .8, 24), crown); hub.rotation.x = Math.PI / 2; hub.position.z = .7; door.add(hub);
  for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.24, 4.4, .24), neon(C.gold, 1.1)); sp.rotation.z = i * Math.PI / 3; sp.position.z = .9; door.add(sp); } // 转盘手柄
  g.add(door);
  const sign = panel(signTex([
    { text: () => t('citySignVault'), color: '#ffe7b5', font: '750 108px system-ui,"PingFang SC",sans-serif', y: 111 },
  ], { w: 1024, h: 220, bg: '#162126', border: '#c99d60', glow: 0 }), 16, 3.44, .95);
  sign.position.set(0, 25.8, 17.4);
  g.add(sign);
  g.add(lightPool('#f9b775', 35, .22));
  return { group: g, anchor: V(0, 43, 0), hub: V(0, 20, 0), beamTarget: V(0, 19, 0), frontage: 30 };
}
// ---------------- 港口区 ----------------
export function buildHarbor() {
  const g = new THREE.Group(), r = rng(5), lights = [];
  g.add(box(220, 3, 34, stone, 0, -1, 0));
  g.add(box(220, .25, .4, neon('#8fe3ff', 1.2), 0, 2, -17));
  // 集装箱堆（实例化）
  const cm = new THREE.InstancedMesh(boxGeo(6, 2.6, 2.4), boxMat(), 240);
  const m4 = new THREE.Matrix4(), cc = new THREE.Color(), pal = BOX_PAL;
  const tops = new Map(); let n = 0; for (let bx = 0; bx < 6; bx++) for (let row = 0; row < 5; row++) for (let h = 0; h < 1 + Math.floor(r() * 4); h++) { if (n >= 240) break; m4.makeTranslation(-95 + bx * 16 + (row % 2) * 7, 2 + h * 2.6 + 1.3, 6 + row * 2.6 - 6); cm.setMatrixAt(n, m4); tops.set(bx * 5 + row, [-95 + bx * 16 + (row % 2) * 7, 2 + h * 2.6 + 2.6, row * 2.6]); cm.setColorAt(n++, cc.set(pal[Math.floor(r() * pal.length)])); }
  cm.count = n; g.add(cm);
  // 堆场棱边灯：每垛箱子顶面前沿一条细冷白灯线 + 两端小灯点，让堆场在夜里读出层次（v3 是一整块黑）
  { const edgeM = neon('#cfe0ff', 1.5), dots = [];
    for (const [x, y, z] of tops.values()) { g.add(box(6, .12, .12, edgeM, x, y - .06, z - 1.25)); dots.push(x - 3, y, z - 1.25, x + 3, y, z - 1.25); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
    const dp = new THREE.Points(dg, new THREE.PointsMaterial({ size: 1.1, map: glowTex(), color: new THREE.Color('#ffe2b8').multiplyScalar(1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    dp.userData.dynamic = true; g.add(dp); }
  // 岸桥（门式起重机）
  const craneM = new THREE.MeshStandardMaterial({ color: '#3a404c', roughness: .45, metalness: .75 });
  for (const cx of [10, 42, 74]) {
    for (const dx of [-5, 5]) for (const dz of [-14, 4]) g.add(box(1.2, 34, 1.2, craneM, cx + dx, 0, dz));
    g.add(box(12, 2, 2, craneM, cx, 32, -14)); g.add(box(12, 2, 2, craneM, cx, 32, 4));
    g.add(box(3, 2.2, 62, craneM, cx, 36, -22)); g.add(box(.25, .25, 62, neon('#ffc58f', 1.3), cx, 35.6, -22));
    // 斜撑：两侧门腿之间的 X 形撑杆 + 中部横梁
    for (const dx of [-5, 5]) {
      const L = Math.hypot(18, 26), a = Math.atan2(18, 26);
      for (const sgn of [1, -1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.5, L, .5), craneM); b.position.set(cx + dx, 17, -5); b.rotation.x = sgn * a; g.add(b); }
      g.add(box(.7, .7, 18, craneM, cx + dx, 16, -5));
    }
    // 小车与吊具：两根钢索垂下，吊具挂着一只集装箱
    g.add(box(4, 1.6, 4, craneM, cx, 34.4, -40));
    for (const dx of [-1.6, 1.6]) g.add(box(.08, 16, .08, craneM, cx + dx, 18.6, -40));
    g.add(box(6.6, .7, 2.8, new THREE.MeshStandardMaterial({ color: '#b8862e', roughness: .5, metalness: .6, emissive: '#3a2608', emissiveIntensity: .4 }), cx, 17.9, -40));
    { const hc = new THREE.Mesh(boxGeo(6, 2.6, 2.4), boxMat()); hc.material.color.set(BOX_PAL[(cx / 32 | 0) % 4]); hc.position.set(cx, 16.5, -40); g.add(hc); }
    lights.push(['#ffcf6b', 4, cx, 39, -52, 1.3], ['#ff4a3a', 2.5, cx, 40, 10, 1.6]);
  }
  // 泊位灯桩
  for (let i = 0; i < 7; i++) {
    const x = -100 + i * 32;
    g.add(cyl(.5, .5, 6, metal, x, 2, -16, 8));
    lights.push(['#8fe3ff', 2.4, x, 8.5, -16, 1.4]);
  }
  if (!LOW) g.add(glowBillboards(lights));
  g.add(lightPool('#5fa8e8', 80, .18).translateZ(-10));
  return { group: g };
}
function lighthouse() {
  const g = new THREE.Group();
  g.add(cyl(16, 20, 4, stone, 0, -2, 0, 20));
  const [c, x] = canvas(64, 512); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#9aa1ad' : '#5a2c2e'; x.fillRect(0, i * 64, 64, 64); }
  const stripes = tex(c);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.6, 44, 20), new THREE.MeshStandardMaterial({
    map: stripes, roughness: .5, emissiveMap: stripes, emissive: '#bac2d1', emissiveIntensity: .24,
  }));
  // 总览中由条纹灯身与发亮的灯室共同勾出海上的地标。
  tower.userData.lodKeep = true;
  tower.position.y = 24; g.add(tower);
  const lantern = new THREE.Group();
  lantern.userData.lodKeep = true;
  const beacon = cyl(2.6, 2.6, 4, neon('#fff1d0', 1.35).clone(), 0, 47.3, 0, 16);
  beacon.userData.sign = 1.35;
  beacon.userData.signColor = beacon.material.color.clone().multiplyScalar(1 / 1.35);
  lantern.add(beacon, cyl(.2, 3.6, 3, metal, 0, 51.8, 0, 16), sprite('#fff1c2', 7, 0, 49, 0, .9));
  g.add(lantern, cyl(5, 5, .8, metal, 0, 46, 0, 20), lightPool('#fff1c2', 30, .16));
  const beam = createLighthouseBeam(g);
  return { group: g, anchor: V(0, 64, 0), hub: V(0, 8, 0), frontage: 8, beam,
    setRoomOpen(open) {
      lantern.visible = !open;
      const detail = g.getObjectByName('exterior-detail');
      if (detail) detail.visible = !open;
    },
    update(time, { lighthouseStart, trafficReplay, lighthouseFollow }) { beam.update(time, lighthouseStart, trafficReplay == null, lighthouseFollow); },
  };
}
// ---------------- 市集区 ----------------
function bazaar() {
  const g = new THREE.Group(), r = rng(9);
  const stallN = 36, base = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 3.2, 5), dark, stallN);
  const roofs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0, 4.8, 2.6, 4), new THREE.MeshStandardMaterial({ roughness: .56, emissive: '#4c152e', emissiveIntensity: .26 }), stallN);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), cc = new THREE.Color(), pal = [C.market, C.lantern, '#b84a7e'];
  const spots = [];
  for (let i = 0; i < stallN; i++) { const row = i % 4, col = Math.floor(i / 4), x = -36 + col * 9, z = -21 + row * 14 + (row > 1 ? 4 : 0); spots.push([x, z]);
    base.setMatrixAt(i, m4.makeTranslation(x, 1.6, z)); roofs.setMatrixAt(i, m4.compose(V(x, 4.5, z), q, V(1, 1, 1))); roofs.setColorAt(i, cc.set(pal[Math.floor(r() * pal.length)])); }
  g.add(base, roofs);
  // 灯笼串：悬链线上的实例化光球
  const LN = LOW ? 160 : 480, lan = new THREE.InstancedMesh(new THREE.SphereGeometry(.55, LOW ? 4 : 6, LOW ? 2 : 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), LN);
  let k = 0;
  for (const z of [-14, -7, 7, 14, 0]) for (let s = 0; s < 4; s++) { const x0 = -40 + s * 21, x1 = x0 + 21; for (let i = 0; i <= 22 && k < LN; i += LOW ? 3 : 1) { const u = i / 22, x = x0 + (x1 - x0) * u, y = 9.5 - 2.2 * 4 * u * (1 - u); lan.setMatrixAt(k, m4.makeTranslation(x, y, z)); lan.setColorAt(k++, cc.set(r() < .7 ? C.lantern : C.market).multiplyScalar(1.15 + r() * .35)); } }
  lan.count = k; g.add(lan);
  // 常规门架和灯笼支架独立成批，节日可整体替换。
  const gateway = new THREE.Group();
  gateway.userData.lodKeep = true;
  gateway.userData.dynamic = true;
  for (const x of [-40, -19, 2, 23, 44]) for (const z of [-14, -7, 0, 7, 14]) {
    gateway.add(cyl(.25, .25, 10, metal, x, 0, z, 6));
  }
  for (const x of [-46, 46]) gateway.add(box(1.2, 16, 1.2, neon(C.market, 1.1), x, 0, 26));
  gateway.add(box(96, 2.4, 2.4, dark, 0, 16, 26));
  bake(gateway);
  g.add(gateway);
  const sg = panel(signTex([{ text: () => t('citySignBazaar'), color: '#ffe3f0', glow: C.market, blur: 8 }], { w: 1400, h: 200, border: 'rgba(224,85,155,.8)', glow: 6 }), 55, 7.85, 1.18); sg.position.set(0, 18.6, 27.3); g.add(sg);
  g.add(lightPool(C.market, 64, .26), lightPool(C.lantern, 46, .22));
  let festive = false, real = null, realActivity;
  function show() {
    const plain = !festive && !real;
    base.visible = roofs.visible = sg.visible = lan.visible = gateway.visible = plain;
    const detail = g.getObjectByName('exterior-detail');
    if (detail) detail.visible = plain;
    if (real) real.visible = !festive;
  }
  return { group: g, anchor: V(0, 34, 0), hub: V(0, 12, 0), frontage: 29,
    setFestive(enabled) { festive = enabled; show(); },
    /** 换上写实外景，传空值时恢复原模型。节日期间两者都收起。 */
    useRealistic(group, activity) { real = group; realActivity = activity; show(); },
    activity(level) { lan.material.color.setScalar(level); realActivity?.(level); },
  };
}
// ---------------- 市政区 ----------------
function apartments() {
  const group = new THREE.Group();
  group.add(box(45, 1.4, 29, stone));
  group.add(fbox(33, 79, 21, { base: '#343e53', style: 1, district: 4, temp: 0, occ: .56, seed: .51 }, 0, 1.4, -3));
  group.add(fbox(10, 68, 17, { base: '#2e3649', style: 1, district: 4, temp: 0, occ: .45, seed: .62 }, 18, 1.4, -4.5));
  for (const x of [-15.8, -5.4, 5.4, 15.8]) group.add(box(.48, 76, .65, stone, x, 3.7, 7.64));
  group.add(box(37, .84, 22, metal, 0, 80.2, -2.7));
  for (const x of [-7.2, 8.2]) {
    group.add(cyl(2.46, 2.46, 3.8, stone, x, 81, -.8, 26));
    group.add(cyl(2, 2.63, 1.2, metal, x, 84.6, -.8, 26));
    group.add(box(.22, 7.4, .24, metal, x + 4, 81, -3));
  }
  group.add(box(34, 7.2, 5.6, metal, 0, 1.4, 9.1));
  for (const x of [-12, -6, 0, 6, 12]) group.add(box(5.16, 4.4, .22, neon('#edc498', .67), x, 2.05, 12));
  group.add(box(24, .46, 5.2, stone, 0, 6.35, 12.9));
  const sign = panel(signTex([{ text: () => t('citySignApartments'), color: '#fff1c6', font: '720 86px system-ui,"PingFang SC",sans-serif', blur: 0 }],
    { w: 1240, h: 208, bg: '#14202b', border: '#b3a487', glow: 0 }), 31.5, 5.12, 1.12);
  sign.position.set(0, 10.6, 12);
  group.add(sign, lightPool('#eec48a', 28, .29).translateZ(12));
  return { group, anchor: V(0, 91, 0), hub: V(0, 8, 14) };
}

export const BUILDERS = { fx, mint, vault, lighthouse, bazaar, apartments };
