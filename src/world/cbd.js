// 金融区楼群与体育场广场（v6）
// - buildFinance：按街区合并地块——每个街区一座 4–6 层的裙楼，上面 1–2 座塔楼；塔楼平面在矩形 / 切角 / 圆 / 椭圆 / 三角 / L 形之间变化，
//   部分收分、退台、轻微扭转，楼身有设备层；楼顶是楼冠格栅、斜切顶、机房 + 停机坪、屋顶花园或尖顶。
//   立面全部走 kit.js 的 facade()（玻璃幕墙 + 楼层光带）；每种平面一个 InstancedMesh，共用一个材质。
// - heroes：6 栋地标塔，各有一个辨识度高的剪影（切角收分 + 塔冠 + 尖顶 / 扭转三角 / 斜切顶 / 圆塔停机坪 / 退台 / 三角收分）。
// - plaza：体育场广场——铺装、树阵、几条步道灯、四个入口广场；不再是停车场式的规整灯阵。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, glowTex, neon, disk } from './kit.js';
import { facade, DISTRICT_INDEX, LAMP_U, LAMP_GLSL } from './facade.js';
import { STADIUM_U } from './city-stadium.js';
import { goldSightlineHeight, ZONES, RING, ROAD_W } from './world.js';
import { addRoofBeacon } from './rooftops.js';
import { snowGLSL, snowUniforms } from './snow-cover.js';
import { LAYOUT } from './catalog.js';
import { lotOverlapsSite, SITE_ROAD_WIDTH } from './site-footprint.js';

// ---------- 单位几何体（底在 y=0、顶在 y=1、平面占 [-0.5, 0.5]） ----------
const flat = (g) => { g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
let UNIT;
function unitGeos() {
  if (UNIT) return UNIT;
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const cham = flat(new THREE.CylinderGeometry(.5 / Math.cos(Math.PI / 8), .5 / Math.cos(Math.PI / 8), 1, 8, 1, false, Math.PI / 8).translate(0, .5, 0));
  const round = new THREE.CylinderGeometry(.5, .5, 1, 32, 1).translate(0, .5, 0);
  const tri = flat(new THREE.CylinderGeometry(.58, .58, 1, 3, 1).translate(0, .5, 0));
  const L = flat(mergeGeometries([new THREE.BoxGeometry(1, 1, .5).translate(0, .5, -.25), new THREE.BoxGeometry(.5, 1, .5).translate(-.25, .5, .25)]));
  const wedge = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), wp = wedge.attributes.position;
  for (let i = 0; i < wp.count; i++) if (wp.getY(i) > .99) wp.setY(i, .3 + .7 * (wp.getX(i) + .5)); // 斜切顶：沿 x 从 0.3 升到 1
  UNIT = { box, cham, round, tri, L, wedge: flat(wedge) };
  return UNIT;
}
const ROUND = { round: 1 };
const [goldX, goldZ] = LAYOUT.find(place => place.id === 'gold').pos;

/** 金融区所有楼体部件的记录（v7.1：LED 屏按这里的尺寸和朝向贴到指定楼面上） */
export const FIN_PARTS = [];
/** 收集实例：每种几何体一个列表，最后各建一个 InstancedMesh（共用材质） */
function collector() {
  const lists = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  return {
    add(geo, { x, y = 0, z, w, h, d, rot = 0, style = 1, occ = -1, taper = 0, twist = 0, k = Math.random() }) {
      q.setFromAxisAngle(Y, rot); m4.compose(P.set(x, y, z), q, S.set(w, h, d));
      FIN_PARTS.push({ geo, x, y, z, w, h, d, rot, style, taper, twist });
      (lists[geo] ||= []).push([m4.clone(), [style, DISTRICT_INDEX.finance, y, occ], [taper, twist, ROUND[geo] || 0, k]]);
    },
    build(scene, mat) {
      const G = unitGeos(); let n = 0, calls = 0;
      for (const [k, arr] of Object.entries(lists)) {
        const geo = G[k].clone(), info = new Float32Array(arr.length * 4), shp = new Float32Array(arr.length * 4);
        const mesh = new THREE.InstancedMesh(geo, mat, arr.length);
        arr.forEach(([m, a, s], i) => { mesh.setMatrixAt(i, m); info.set(a, i * 4); shp.set(s, i * 4); });
        geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4)); geo.setAttribute('aShp', new THREE.InstancedBufferAttribute(shp, 4));
        scene.add(mesh); n += arr.length; calls++;
      }
      return { instances: n, calls };
    },
  };
}

// ---------- 金融区楼群 ----------
const SHAPES = [['box', .26], ['cham', .2], ['round', .14], ['ellip', .1], ['tri', .1], ['L', .2]];
const pick = (r, list) => { let u = r() * list.reduce((s, [, p]) => s + p, 0); for (const [k, p] of list) if ((u -= p) <= 0) return k; return list[0][0]; };
/**
 * @param lots buildLots 的全部地块；只处理 CBD 街区网格上的地块（朝向 = 街区方向）
 * @param L 点光数组（停机坪灯和屋顶花园灯写进去）
 * @returns { used: 被裙楼 / 塔楼取代的地块集合, ... }
 */
export function buildFinance(scene, lots, L, beacons, sites = []) {
  FIN_PARTS.length = 0;
  const Z = ZONES.cbd, ca = Math.cos(Z.ang), sa = Math.sin(Z.ang), r = rng(61), C = collector();
  const toW = (u, v) => [Z.c[0] + u * ca - v * sa, Z.c[1] + u * sa + v * ca];
  const blocks = new Map();
  for (const b of lots) {
    if (b.district !== 'finance' || Math.abs(b.rot + Z.ang) > 1e-6) continue;
    const dx = b.x - Z.c[0], dz = b.z - Z.c[1], u = dx * ca + dz * sa, v = -dx * sa + dz * ca;
    const key = Math.floor(u / Z.sp) + ',' + Math.floor(v / Z.sp);
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key).push({ b, u, v });
  }
  const financeSites = sites.filter(site => site.angle === Z.ang);
  const used = new Set(), trees = [], glow = [], spires = [];
  let towersN = 0;
  for (const arr of blocks.values()) {
    arr.sort((p, q) => q.b.h - p.b.h);
    if (arr[0].b.h < 58) continue; // 低街区保持原样（中低层幕墙楼）
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const { b, u, v } of arr) {
      u0 = Math.min(u0, u - b.w / 2); u1 = Math.max(u1, u + b.w / 2);
      v0 = Math.min(v0, v - b.d / 2); v1 = Math.max(v1, v + b.d / 2);
    }
    u0 -= 3; u1 += 3; v0 -= 3; v1 += 3;
    const pw = u1 - u0, pd = v1 - v0, [px, pz] = toW((u0 + u1) / 2, (v0 + v1) / 2), rot = -Z.ang;
    // 裙楼取地块外包矩形，合并以后仍须避开场所环路和前庭视廊。
    const podium = { x: px, z: pz, w: pw, d: pd, rot };
    if (financeSites.some(site => lotOverlapsSite(site, podium, SITE_ROAD_WIDTH, site.viewEnd))) continue;
    for (const { b } of arr) used.add(b);
    const ph = 4.5 * (4 + Math.floor(r() * 3)); // 4–6 层裙楼
    C.add('box', { ...podium, h: ph, style: 6, occ: .35 + r() * .2 });
    glow.push([px, pz, pw * 1.35, pd * 1.35, rot]);
    // 行道树：裙楼四周人行道上，间距约 9 米
    for (const [a, b, len, nu, nv] of [[u0, v0 - 6, pw, 1, 0], [u0, v1 + 6, pw, 1, 0], [u0 - 6, v0, pd, 0, 1], [u1 + 6, v0, pd, 0, 1]])
      for (let s = 4; s < len - 2; s += 8 + r() * 3) if (r() > .15) { const [tx, tz] = toW(a + nu * s, b + nv * s); trees.push([tx, 0, tz, 3 + r() * 1.4]); }
    // 塔楼：最高的地块一座；第二高的地块够高、离得够远就再加一座
    const picks = [arr[0]];
    if (arr[1] && arr[1].b.h > 90 && Math.hypot(arr[1].u - arr[0].u, arr[1].v - arr[0].v) > 34) picks.push(arr[1]);
    for (const { b, u, v } of picks) {
      const s = Math.max(24, Math.min(40, Math.min(pw, pd) * (picks.length > 1 ? .42 : .6)));
      const cu = Math.max(u0 + s / 2 + 3, Math.min(u1 - s / 2 - 3, u)), cv = Math.max(v0 + s / 2 + 3, Math.min(v1 - s / 2 - 3, v)), [tx, tz] = toW(cu, cv);
      // 紧邻金店东南角的塔身在本裙房内收分，留出总览看向金冠的街廊。
      const width = Math.hypot(tx - goldX, tz - goldZ) < 60 ? Math.min(s, 29) : s;
      const limit = Math.max(30, goldSightlineHeight(tx, tz, width * .8 + 9) - ph - 29);
      tower(C, r, { x: tx, z: tz, s: width, H: Math.min(Math.max(70, b.h * 1.08), limit), y: ph, rot, L, beacons, spires, trees });
      towersN++;
    }
  }
  for (const H of HEROES) H.twin?.forEach((h, i) => {
    C.add('box', { x: H.x + (i * 2 - 1) * H.w * .22, y: H.h, z: H.z,
      w: H.w * .32, h, d: H.w * .57, style: 5, k: .6 });
  });
  const mat = facade({ base: '#141a24', metal: .4, rough: .6 }); mat.envMapIntensity = .06;
  const st = C.build(scene, mat);
  // 尖顶（一次绘制）
  if (spires.length) {
    const sm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0, 1, 1, 6).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: '#2a3242', metalness: .7, roughness: .4 }), spires.length);
    const m4 = new THREE.Matrix4(); spires.forEach(([x, y, z, rr, hh], i) => sm.setMatrixAt(i, m4.makeScale(rr, hh, rr).setPosition(x, y, z))); scene.add(sm);
  }
  // 金楼地块和前庭入口留给建筑、台阶与红毯，原行道树在两侧继续成列。
  const frontageTrees = trees.filter(([x, y, z]) => y > 0 || Math.abs(x - goldX) > 21 || z < goldZ - 17 || z > goldZ + 30);
  const nt = addTrees(scene, frontageTrees), ng = streetGlow(scene, glow);
  return { used, towers: towersN, instances: st.instances, calls: st.calls + (spires.length ? 1 : 0) + 2, trees: nt, podiums: ng };
}

/** 一座塔楼：平面形状、收分 / 退台 / 扭转、设备层（在着色器里）、楼顶 */
function tower(C, r, { x, z, s, H, y, rot, L, beacons, spires, trees }) {
  let shape = pick(r, SHAPES), w = s, d = s, geo = shape;
  if (shape === 'ellip') { geo = 'round'; d = s * .68; }
  if (shape === 'L') { w = s * 1.15; d = s * 1.15; }
  if (shape === 'box' || shape === 'L') d *= .75 + r() * .25;
  const occ = -1, k = r();
  const mode = shape === 'L' ? 'plain' : r() < .3 ? 'setback' : r() < .55 ? 'taper' : r() < .7 && shape !== 'cham' ? 'twist' : 'plain';
  let top = y + H, tw = w, td = d, twistEnd = 0;
  if (mode === 'setback') {
    const n = 2 + (r() < .5 ? 1 : 0); let yy = y;
    for (let i = 0; i < n; i++) {
      const hh = i === n - 1 ? y + H - yy : H * (i === 0 ? .5 : .28);
      C.add(geo, { x, y: yy, z, w: tw, h: hh, d: td, rot, style: 1, occ, k });
      yy += hh; if (i < n - 1) { tw *= .8; td *= .8; }
    }
  } else {
    const taper = mode === 'taper' ? .12 + r() * .18 : 0, twist = mode === 'twist' ? (r() < .5 ? -1 : 1) * (.35 + r() * .35) : 0;
    C.add(geo, { x, y, z, w, h: H, d, rot, style: 1, occ, taper, twist, k });
    tw = w * (1 - taper); td = d * (1 - taper); twistEnd = twist;
  }
  // 楼顶
  let bx = x, bz = z;
  const R = rot - twistEnd, roof = r(); // 着色器里的扭转方向与 Y 轴旋转相反
  if (roof < .22) { // 楼冠格栅（发光鳍片），有的再加尖顶
    const ch = 10 + r() * 14;
    C.add(geo, { x, y: top, z, w: tw * .92, h: ch, d: td * .92, rot: R, style: 5, k: r() });
    top += ch;
    if (r() < .4) { const sh = 18 + r() * 30; spires.push([x, top, z, 1.3, sh]); top += sh; }
  } else if (roof < .36 && (geo === 'box' || geo === 'cham')) { // 斜切顶（玻璃斜面，轮廓发光）
    const ch = Math.min(28, tw * .7);
    C.add('wedge', { x, y: top, z, w: tw, h: ch, d: td, rot: R, style: 5, k: -1 - r() });
    bx += Math.cos(R) * tw * .48; bz -= Math.sin(R) * tw * .48;
    top += ch;
  } else if (roof < .82) { // 机房 + 停机坪
    bx += Math.cos(R) * tw * .18; bz -= Math.sin(R) * tw * .18;
    const mh = 5 + r() * 4;
    C.add('box', { x: bx, y: top, z: bz, w: tw * .45, h: mh, d: td * .5, rot: R, style: 7 });
    if (r() < .55) {
      const hx = x - Math.cos(R) * tw * .2, hz = z + Math.sin(R) * tw * .2, hr = Math.min(tw, td) * .32;
      C.add('round', { x: hx, y: top, z: hz, w: hr * 2, h: 1.6, d: hr * 2, rot: R, style: 4 });
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; L.push(hx + Math.cos(a) * hr, top + 2, hz + Math.sin(a) * hr, .71, .39, .16, .92); }
    }
    top += mh;
  } else { // 屋顶花园：几棵小树 + 暖色地灯
    for (let i = 0; i < 5; i++) { const ox = (r() - .5) * tw * .6, oz = (r() - .5) * td * .6; trees.push([x + ox, top, z + oz, 1.8 + r()]); L.push(x + ox * .8, top + .8, z + oz * .8, .8, .55, .3, .9); }
  }
  if (top > 190) addRoofBeacon(beacons, bx, top, bz);
}

/** 街景覆盖范围（圆心 x、z 与半径）：范围内的地面树由街景行道树代替。 */
export const groveClear = { value: new THREE.Vector3() };

/** 行道树 / 树阵：一个 InstancedMesh，低多边形树冠，被路灯从下方照出一点暖色 */
export function addTrees(scene, trees, { park = false } = {}) {
  if (!trees.length) return 0;
  const g = new THREE.IcosahedronGeometry(1, 0).scale(1, 1.15, 1).translate(0, 1.6, 0);
  const material = new THREE.MeshStandardMaterial({
    color: park ? '#26382e' : '#183c2a', roughness: 1, flatShading: true,
    emissive: '#274632', emissiveIntensity: park ? 0 : .85,
  });
  const dressed = { value: 0 };
  // 常驻霜层与枝叶底色只由节日开关控制，积雪仍沿用全城天气。
  material.onBeforeCompile = shader => {
    shader.uniforms.uGroveClear = groveClear;
    shader.vertexShader = 'uniform vec3 uGroveClear;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        if (instanceMatrix[3].y < 1.5 && distance(instanceMatrix[3].xz, uGroveClear.xy) < uGroveClear.z) transformed *= 0.;
      #endif`);
    Object.assign(shader.uniforms, snowUniforms(), { uFestiveTree: dressed });
    shader.fragmentShader = 'uniform float uFestiveTree;\n' + snowGLSL + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (uFestiveTree > 0.) {
        float crownTop = max(0., (vec4(normal, 0.) * viewMatrix).y);
        float crownSnow = min(.9, .33 + uSnow * .65 + uWinterFrost * .25) * smoothstep(.11, .79, crownTop);
        outgoingLight = mix(max(outgoingLight, vec3(.029, .075, .041) * (.7 + crownTop * .4)),
          snowTint(vec3(.11)), crownSnow);
      }
      #include <opaque_fragment>`);
  };
  const m = new THREE.InstancedMesh(g, material, trees.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), r = rng(8);
  const tc = new THREE.Color(); // v8：第 5 个数 = 树冠提亮倍数（体育场广场的树被地灯 / 立面照亮，不是黑块）
  trees.forEach(([x, y, z, s, k = 1], i) => { q.setFromEuler(e.set(0, r() * 6.28, 0)); m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s)); m.setMatrixAt(i, m4); m.setColorAt(i, tc.setScalar(k)); });
  m.userData.seasonGrove = {
    trees, park, dressed,
    replace(indices) {
      const written = indices.map(index => {
        const original = new THREE.Matrix4();
        m.getMatrixAt(index, original);
        m.setMatrixAt(index, original.clone().scale(new THREE.Vector3(0, 0, 0)));
        return original;
      });
      m.instanceMatrix.needsUpdate = true;
      return () => {
        indices.forEach((index, i) => m.setMatrixAt(index, written[i]));
        m.instanceMatrix.needsUpdate = true;
      };
    },
  };
  scene.add(m); return trees.length;
}
/** 裙楼脚下沿街一圈暖光（商铺和路灯照亮的人行道），一个 InstancedMesh */
function streetGlow(scene, list) {
  if (!list.length) return 0;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  // 矩形环状渐变：中间（楼底）暗，边缘（人行道）亮，再往外衰减
  const img = x.createImageData(128, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const u = Math.abs(i / 63.5 - 1), v = Math.abs(j / 63.5 - 1), d = Math.max(u, v), a = Math.exp(-(((d - .74) / .12) ** 2));
    img.data.set([255, 255, 255, Math.round(a * 255)], (j * 128 + i) * 4);
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color('#ffc58a').multiplyScalar(.32), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  list.forEach(([px, pz, w, d, rot], i) => { q.setFromAxisAngle(Y, rot); m4.compose(new THREE.Vector3(px, .8, pz), q, new THREE.Vector3(w, 1, d)); m.setMatrixAt(i, m4); });
  m.renderOrder = 2; scene.add(m); return list.length;
}

// ---------- 地标塔 ----------
/** 金融区主要塔楼，楼冠高度、收分和轮廓各不相同。 */
export const HEROES = [
  { x: -720, z: -612, w: 54, h: 372, prof: 'cham', taper: .32, crown: [30, 0], spire: 64, accent: '#42cbd6', flood: [.26, .23, .18, 95] },          // 切角收分 + 塔冠格栅 + 尖顶
  { x: -1010, z: -575, w: 50, h: 292, prof: 'rtri', taper: .22, twist: 1.5, crown: [22, .6], accent: '#d058a4', flood: [.18, .23, .29, 80] },      // 扭转的圆角三角形
  { x: -560, z: -500, w: 40, h: 214, prof: 'rect', d: .8, wedge: 38, accent: '#8a75de' },                                    // 斜切顶
  { x: -1180, z: -650, w: 38, h: 182, prof: 'round', twin: [27, 15], flood: [.22, .2, .16, 60] },                                 // 圆塔上的错高双柱冠
  { x: -880, z: -640, w: 40, h: 246, prof: 'rect', d: .85, setback: [.46, .3, .24], crown: [16, .6], spire: 28, accent: '#e7a05a', flood: [.24, .22, .18, 70] }, // 三级退台
  { x: -620, z: -380, w: 36, h: 168, prof: 'tri', taper: .18 },                                      // 三角收分
];
/** 塔身几何：任意平面轮廓，沿高度收分和扭转；y 居中（与 facade 非实例化路径的 vLoc 约定一致） */
function towerGeo(prof, w, d, h, taper = 0, twist = 0) {
  const n = prof === 'round' ? 40 : prof === 'rtri' ? 36 : 0, pts = [];
  if (prof === 'rect') pts.push([-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]);
  else if (prof === 'cham') { const c = .17; pts.push([-.5 + c, -.5], [.5 - c, -.5], [.5, -.5 + c], [.5, .5 - c], [.5 - c, .5], [-.5 + c, .5], [-.5, .5 - c], [-.5, -.5 + c]); }
  else if (prof === 'tri') for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.094; pts.push([Math.cos(a) * .58, Math.sin(a) * .58 + .1]); }
  else for (let i = 0; i < n; i++) { const a = i / n * 6.2832, rr = prof === 'rtri' ? .5 * (1 + .14 * Math.cos(3 * a)) : .5; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const segY = twist ? 24 : 1, P = [], smooth = n > 0;
  const ring = (t) => { const s = 1 - taper * t, a = twist * t, c = Math.cos(a), sn = Math.sin(a); return pts.map(([x, z]) => [(c * x * w - sn * z * d) * s, (sn * x * w + c * z * d) * s]); };
  for (let j = 0; j < segY; j++) {
    const A = ring(j / segY), B = ring((j + 1) / segY), ya = h * (j / segY - .5), yb = h * ((j + 1) / segY - .5);
    for (let i = 0; i < pts.length; i++) {
      const i2 = (i + 1) % pts.length, a0 = A[i], a1 = A[i2], b0 = B[i], b1 = B[i2];
      P.push(a0[0], ya, a0[1], b1[0], yb, b1[1], a1[0], ya, a1[1], a0[0], ya, a0[1], b0[0], yb, b0[1], b1[0], yb, b1[1]);
    }
  }
  const T = ring(1); for (let i = 1; i < T.length - 1; i++) P.push(T[0][0], h / 2, T[0][1], T[i + 1][0], h / 2, T[i + 1][1], T[i][0], h / 2, T[i][1]);
  const g = new THREE.BufferGeometry();
  if (smooth) {
    const vertices = new Map(), positions = [], indices = [];
    for (let i = 0; i < P.length; i += 3) {
      const xyz = P.slice(i, i + 3);
      const key = xyz.map(n => Math.round(n * 1000)).join(',');
      if (!vertices.has(key)) {
        vertices.set(key, positions.length / 3);
        positions.push(...xyz);
      }
      indices.push(vertices.get(key));
    }
    g.setIndex(indices);
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  } else g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return g;
}

export function heroes(scene, beacons, quality) {
  const g = new THREE.Group(), r = rng(13), spM = new THREE.MeshStandardMaterial({ color: '#2a3242', metalness: .7, roughness: .4 });
  const round = (p) => (p === 'round' || p === 'rtri' ? 1 : 0);
  const part = (prof, w, d, h, y, H, style, k, taper = 0, twist = 0) => {
    const m = new THREE.Mesh(towerGeo(prof, w, d, h, taper, twist), Object.assign(facade({ base: '#18202c', style, district: 1, temp: y, occ: style === 1 ? .34 + r() * .12 : -1, size: [w, h, d], seed: r(), shp: [0, 0, round(prof), k], flood: H.flood || [0, 0, 0, 0] }), { envMapIntensity: .1 }));
    if (quality !== 'low' && style === 1 && H.accent) m.material.userData.facadeAccent = H.accent;
    m.position.set(H.x, y + h / 2, H.z); g.add(m); return m;
  };
  for (const H of HEROES) {
    const w = H.w, d = H.w * (H.d || 1);
    let top = H.h, wt = w, dt = d, bx = H.x;
    // 裙楼：所有地标塔都落在一座 5 层裙楼上
    part('rect', w * 1.7, d * 1.5, 22.5, 0, H, 6, 0);
    if (H.setback) {
      let y = 22.5; const fr = H.setback;
      fr.forEach((f, i) => { const hh = i === fr.length - 1 ? H.h - y : (H.h - 22.5) * f; part(H.prof, wt, dt, hh, y, H, 1, 0); y += hh; if (i < fr.length - 1) { wt *= .8; dt *= .8; } });
    } else {
      const bodyH = H.h - 22.5 - (H.wedge ?? 0);
      part(H.prof, w, d, bodyH, 22.5, H, 1, 0, H.taper || 0, H.twist || 0);
      wt = w * (1 - (H.taper || 0)); dt = d * (1 - (H.taper || 0)); top = 22.5 + bodyH;
    }
    if (H.crown) { // 收进一点的楼冠，沿顶部留出暖白轮廓
      const [ch, k] = H.crown, tw = H.twist || 0;
      const c = part(H.prof, wt * .94, dt * .94, ch, top, H, 5, k, .08, 0); c.rotation.y = -tw; top += ch;
    }
    if (H.wedge) { // 斜切顶
      const ch = H.wedge, geo = unitGeos().wedge.clone().scale(wt, ch, dt).translate(0, -ch / 2, 0);
      const m = new THREE.Mesh(geo, Object.assign(facade({ base: '#18202c', style: 5, district: 1, temp: top, size: [wt, ch, dt], seed: r(), shp: [0, 0, 0, -1] }), { envMapIntensity: .1 }));
      m.position.set(H.x, top + ch / 2, H.z); g.add(m); top += ch; bx += wt * .48;
    }
    if (H.twin) {
      bx -= H.w * .22;
      top += H.twin[0];
    }
    if (H.spire && quality !== 'low') { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.4, H.spire, 8), spM); sp.position.set(H.x, top + H.spire / 2, H.z); g.add(sp); top += H.spire; }
    addRoofBeacon(beacons, bx, top, H.z);
  }
  scene.add(g);
  return g;
}

// ---------- 体育场广场 ----------
/**
 * 体育场到环路之间的广场：深色铺装（细分格 + 入口方向的浅色主步道）、外圈和步道两侧的树阵、
 * 步道上的矮柱灯、四个入口广场的暖光；环路自己的路灯沿路走，不在广场里另画灯阵。
 * @returns 点光数组片段（并入全城点光）和树的位置（并入一次绘制）
 */
export function plaza(scene, trees) {
  // v8：广场缩小约 40%（环路 300×232 → 190×150），改成真正的体育场广场：浅色石材铺装（同心 + 放射分缝，被灯照亮处偏暖）、
  //   八条放射步道（两侧树阵）、外缘不规则的树丛 + 草地、南侧两处水景（倒映立面）、入口广场的人流光点；
  //   体育场立面的光洒在铺装上（随颜色波变色），出块心跳是贴地的一圈细青线。
  const out = [], r = rng(27), Rx = RING.rx - ROAD_W[1] / 2 - 10, Rz = RING.rz - ROAD_W[1] / 2 - 10, SX = 1.45;
  const MAIN = [0, Math.PI / 2, Math.PI, -Math.PI / 2], SEC = [.62, Math.PI - .62, Math.PI + .62, -.62], ENTR = [...MAIN, ...SEC];
  const POOLS = [[-44, 108, 21, 8.5], [44, 108, 21, 8.5]], f1 = (v) => v.toFixed(1);
  const mat = new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false,
    uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uR: { value: new THREE.Vector2(Rx, Rz) } }]), ...LAMP_U, ...STADIUM_U },
    vertexShader: `varying vec2 vP;
      #include <fog_pars_vertex>
      void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vP = (modelMatrix * vec4(position, 1.)).xz; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec2 uR; uniform float uBeat; uniform vec4 uWave; uniform vec3 uWaveC; varying vec2 vP;
      ${LAMP_GLSL}
      #include <fog_pars_fragment>
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + 1.), f.x), f.y); }
      float g(vec2 c, float r){ vec2 d = vP - c; return exp(-dot(d, d) / (r * r)); }
      float pool(vec2 c, vec2 r){ return length((vP - c) / r); }
      void main(){
        float e = length(vP / uR); if (e > 1.) discard;
        float rs = length(vec2(vP.x / ${SX}, vP.y)), a = atan(vP.y, vP.x), ds = rs - 85.;
        if (rs < 79.) discard;
        float cr = rs / 6., ca = (a + 3.1416) / .0436, w1 = fwidth(cr), w2 = fwidth(ca);
        float joint = max(1. - smoothstep(0., w1 * 1.3, min(fract(cr), 1. - fract(cr)) - .03), 1. - smoothstep(0., w2 * 1.3, min(fract(ca), 1. - fract(ca)) - .03)) * smoothstep(1.5, 5., 1. / max(w1, w2));
        vec3 stone = vec3(.052, .049, .045) * (.85 + .3 * hh(floor(vec2(cr, ca)))) * (1. - .3 * joint);
        float walk = 0.;
        vec2 dirs[8]; dirs[0] = vec2(1, 0); dirs[1] = vec2(0, 1); dirs[2] = vec2(-1, 0); dirs[3] = vec2(0, -1);
        dirs[4] = vec2(cos(.62), sin(.62)); dirs[5] = vec2(-cos(.62), sin(.62)); dirs[6] = vec2(-cos(.62), -sin(.62)); dirs[7] = vec2(cos(.62), -sin(.62));
        for (int i = 0; i < 8; i++) { vec2 dd = normalize(vec2(dirs[i].x * uR.x, dirs[i].y * uR.y)); float along = dot(vP, dd), off = abs(dd.x * vP.y - dd.y * vP.x);
          walk = max(walk, (1. - smoothstep(i < 4 ? 5. : 3.2, i < 4 ? 6. : 4., off)) * step(0., along)); }
        stone = mix(stone, vec3(.08, .075, .068) * (.9 + .2 * hh(floor(vP / 1.2))), walk * smoothstep(-2., 6., ds));
        float lawn = smoothstep(.55, .62, vn(vP / 26.) * .7 + vn(vP / 9.) * .3) * smoothstep(.72, .8, e) * (1. - walk) * smoothstep(20., 30., ds);
        vec3 c = mix(stone, vec3(.006, .011, .007), lawn);
        c += lampAt(vP) * (.55 - .35 * lawn);
        float d = abs(atan(vP.x, -vP.y)) / 3.1416, fr = uWave.x / (uWave.y * .6);
        float w = (exp(-pow((d - fr) / .07, 2.)) * 1.4 + step(d, fr) * exp(-(fr - d) * 2.6) * .95) * uWave.z * (1. - smoothstep(.62 * uWave.y, uWave.y, uWave.x)) * step(0., uWave.x);
        vec3 sc = mix(vec3(.6, .8, 1.), uWaveC, clamp(w, 0., 1.) * .8);
        c += sc * .16 * exp(-max(ds, 0.) / 16.) * step(-1., ds) * (1. - .7 * lawn);
        float warm = 0.; for (int i = 0; i < 4; i++) { vec2 dd = dirs[i]; warm += g(dd * vec2(94. * ${SX}, 94.), 16.); }
        c += vec3(.16, .11, .065) * warm * .6;
        ${POOLS.map(([x, z, rx, rz]) => `{ float q = pool(vec2(${f1(x)}, ${f1(z)}), vec2(${f1(rx)}, ${f1(rz)})); float wq = fwidth(q);
          if (q < 1.) { float v = clamp((vP.y - ${f1(z - rz)}) / ${f1(2 * rz)}, 0., 1.); float st = sin(vP.y * 2.3 + sin(vP.x * .4) * 2.);
            c = vec3(.004, .006, .01) + sc * .09 * pow(1. - v, 1.5) * (.8 + .2 * st) ; }
          c += vec3(1., .82, .6) * .1 * (1. - smoothstep(0., wq * 1.5 + .02, abs(q - 1.))); }`).join('\n        ')}
        float br = abs(rs - 92.), bw = fwidth(rs);
        c += vec3(.15, .75, .7) * (1. - smoothstep(.3, .3 + bw * 1.5, br)) * (.12 + .9 * uBeat);
        gl_FragColor = vec4(c, smoothstep(1., .965, e));
        #include <fog_fragment>
      }` });
  const plazaDisk = new THREE.Mesh(disk(1, 128).rotateX(-Math.PI / 2), mat);
  plazaDisk.scale.set(Rx, 1, Rz); plazaDisk.position.y = .55; plazaDisk.renderOrder = 1; scene.add(plazaDisk);
  const P = (t, k) => [Math.cos(t) * Rx * k, Math.sin(t) * Rz * k];
  const inPool = (x, z, pad = 4) => POOLS.some(([px, pz, rx, rz]) => ((x - px) / (rx + pad)) ** 2 + ((z - pz) / (rz + pad)) ** 2 < 1);
  const nearStadium = (x, z, pad) => Math.hypot(x / SX, z) < 85 + pad;
  // 步道两侧树阵：主轴每侧一排、斜向每侧一排，只在外圈（离立面 22 米以外），间距 9–11 米、略有错落
  ENTR.forEach((t, i) => {
    const dx = Math.cos(t) * Rx, dz = Math.sin(t) * Rz, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, nx = -uz, nz = ux, off = i < 4 ? 9 : 6.5;
    for (let s = L * .97; s > 0; s -= 9 + r() * 2.5) for (const side of [-1, 1]) {
      const x = ux * s + nx * side * off + (r() - .5) * 1.5, z = uz * s + nz * side * off + (r() - .5) * 1.5;
      if (nearStadium(x, z, 20) || inPool(x, z) || (x / Rx) ** 2 + (z / Rz) ** 2 > .92) continue;
      trees.push([x, 0, z, 2.3 + r() * .9, 2.4]);
      if (r() < .5) out.push(x - nx * side * 2.5, 1.2, z - nz * side * 2.5, .95, .78, .55, 1.1); // 步道矮柱灯
    }
  });
  // 外缘树丛：不规则的成团树木（入口和步道处留空）
  for (let k = 0; k < 34; k++) {
    const t = r() * 6.283; if (ENTR.some((u) => Math.abs(Math.atan2(Math.sin(t - u), Math.cos(t - u))) < .13)) continue;
    const [cx, cz] = P(t, .8 + r() * .12), n = 3 + Math.floor(r() * 8), rad = 6 + r() * 10;
    for (let j = 0; j < n; j++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if ((x / Rx) ** 2 + (z / Rz) ** 2 > .95 || nearStadium(x, z, 22) || inPool(x, z)) continue;
      trees.push([x, 0, z, 2.6 + r() * 2, 2.4]);
    }
  }
  // 入口广场：两盏较亮的灯柱 + 人流光点（每个主入口约 70 个，次入口约 25 个；外加沿主步道走向体育场的人流）
  ENTR.forEach((t, i) => {
    const ux = Math.cos(t), uz = Math.sin(t), nx = -uz, nz = ux, ex = ux * 93 * SX, ez = uz * 93;
    if (i < 4) for (const side of [-1, 1]) out.push(ex + nx * side * 16, 7, ez + nz * side * 16, 1.5, 1.32, 1.1, 3);
    for (let j = 0, n = i < 4 ? 70 : 25; j < n; j++) {
      const a = r() * 6.283, d = Math.abs(r() + r() - 1) * (i < 4 ? 16 : 9), x = ex + Math.cos(a) * d * 1.2, z = ez + Math.sin(a) * d * .8;
      const w = r() < .8 ? [1, .86, .7] : [.8, .9, 1]; out.push(x, 1.4, z, w[0] * .42, w[1] * .42, w[2] * .42, 1);
    }
    if (i < 4) for (let j = 0; j < 30; j++) { const s = 100 + r() * 70, o = (r() - .5) * 8; const x = ux * s * SX * .95 + nx * o, z = uz * s + nz * o; if ((x / Rx) ** 2 + (z / Rz) ** 2 < .95) out.push(x, 1.4, z, .4, .35, .28, 1); }
  });
  // 水景池沿的几盏小灯
  for (const [px, pz, rx, rz] of POOLS) for (let a = 0; a < 6.283; a += .5) out.push(px + Math.cos(a) * (rx + 1.5), .8, pz + Math.sin(a) * (rz + 1.5), .9, .76, .55, 1);
  // 体育场外沿一圈散步道矮灯（稀疏、不规则）
  for (let a = 0; a < 6.283; a += .05 + r() * .05) { const x = Math.cos(a) * 100 * SX, z = Math.sin(a) * 100; if (!inPool(x, z, 2)) out.push(x, 1, z, .9, .74, .5, 1); }
  return out;
}
