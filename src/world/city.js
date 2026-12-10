// 总装城市地形、路网、场所和大气。
// 骨架是路网（world.js）：体育场环路 + 8 条放射主干道 + 滨海快速路 + 外环 + 跨海大桥 + 各城区自己方向的支路小街；
// 主光源是路灯和车流，建筑只是背景暗点；密度场决定高度和亮度（CBD 又密又高又亮，往外变成矮的暖光住宅，再到稀疏郊区）。
// 在 LAYOUT 中集中定义场所布局，场所模型由 BUILDERS 构建。
import * as THREE from 'three';
import { rng, neon, glowTex, bake, canvas, tex, disk } from './kit.js';
import { facade, DISTRICT_INDEX, FACADE_U, LAMP_U, LAMP_GLSL } from './facade.js';
import { installCityLook } from './look.js';
import { waterMaterial } from './water.js';
import { buildStadium } from './city-stadium.js';
import { BUILDERS, buildHarbor, setPlaceQuality } from './places.js';
import { buildBridgeFlow, buildFxFlow } from './flows.js';
import { lightPoints, sky, haze, SKY, applyHeightFog, lampColor, FOG_A } from './atmos.js';
import { midLots, macroLights, northTerrain, northShore, farRidges } from './macro.js';
import { buildShips } from './ships.js';
import { harbourSkyline } from './harbour.js';
import { buildStreetStyle, residentialStyle } from './street-style.js';
import { buildAmbientTraffic, footprintClearance } from './ambient-traffic.js';
import { buildFinance, heroes, HEROES, FIN_PARTS, plaza, addTrees } from './cbd.js';
import { buildScreens } from './screens.js';
import { createVenueLod } from './lod.js';
import { coastBase, coastZ, PORT, ISLAND, onIsland, RIVER, RIVER_W, RING, PARKS, CANAL, CANAL_W, RAIL, RAIL_LINE,
  buildNetwork, buildLots, roadMesh, lampData } from './world.js';

import { LAYOUT } from './catalog.js';
export { LAYOUT, DISTRICTS } from './catalog.js';

// ---------- 地面、水、河 ----------
function coastOutline() {
  const pts = [];
  for (let x = -9000; x <= 9000; x += 40) pts.push([x, coastZ(x)]);
  // 港口突堤的直角边
  const out = []; for (const p of pts) { if (p[0] > PORT.x0 - 40 && p[0] < PORT.x0 + 40) continue; if (p[0] > PORT.x1 - 40 && p[0] < PORT.x1 + 40) continue; out.push(p); }
  out.push([PORT.x0, coastBase(PORT.x0)], [PORT.x0, PORT.z0], [PORT.x1, PORT.z0], [PORT.x1, coastBase(PORT.x1)]);
  out.sort((a, b) => a[0] - b[0] || (a[0] === PORT.x0 ? b[1] - a[1] : a[1] - b[1]));
  out.unshift([-60000, coastBase(-9000)]);
  out.push([60000, coastBase(9000)]);
  return out;
}

function shoreGeometry(outline, depths, sea = false) {
  const pos = [], uv = [], banks = [], index = [];
  const width = depths.length;
  outline.forEach(([x, coast], i) => {
    for (let j = 0; j < width; j++) {
      const z = typeof depths[j] === 'function' ? depths[j](x) : depths[j] ?? coast;
      pos.push(x, 0, z);
      if (sea) {
        uv.push(.5 + x / 160000, .5 - z / 160000);
        banks.push(coast - z, z - (northShore(x) - 24));
      }
      if (!i || !j || x === outline[i - 1][0]) continue;
      const a = (i - 1) * width + j - 1, b = i * width + j - 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  });
  const geometry = new THREE.BufferGeometry().setIndex(index).setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (sea) {
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('banks', new THREE.Float32BufferAttribute(banks, 2));
    geometry.computeVertexNormals();
  }
  return geometry;
}
function groundMat() {
  // 地面：几乎全黑；城市灯光在地面的暖色溢出；账本细网格只作极淡底纹，出块心跳扫过时短暂显现
  return new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 } }]), ...LAMP_U },
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uT; varying vec3 vW;
      ${LAMP_GLSL}
      #include <fog_pars_fragment>
      float g(vec2 c, float r){ vec2 d = vW.xz - c; return exp(-dot(d, d) / (r * r)); }
      float hl(float d, float w){ return 1. - smoothstep(.5, 1.5, d / max(w, 1e-4)); }
      void main(){
        vec3 col = vec3(.005, .005, .006);
        float spill = g(vec2(-860., -480.), 520.) + .2 * g(vec2(0.), 420.) + .55 * g(vec2(900., 130.), 420.) + .9 * g(vec2(820., -870.), 360.)
                    + .35 * g(vec2(-60., 760.), 460.) + .3 * g(vec2(0., 300.), 2100.);
        float park = 0.;
        ${PARKS.map((P) => `park = max(park, 1. - smoothstep(.85, 1.05, length((vW.xz - vec2(${P.cx.toFixed(1)}, ${P.cz.toFixed(1)})) / vec2(${P.rx.toFixed(1)}, ${P.rz.toFixed(1)}))));`).join('\n        ')}
        col += vec3(.017, .0105, .006) * spill * (1. - park * .8);
        float ao = aoAt(vW.xz);
        col += lampAt(vW.xz) * .1 * (1. - .7 * ao) * (1. - .6 * park);
        vec3 eye = cameraPosition - vW;
        float dist = length(eye);
        if (dist < 290.) {
          float grazing = 1. - abs(eye.y / max(dist, 1.));
          vec2 away = -normalize(eye.xz + vec2(1e-4));
          col += lampAt(vW.xz + away * 14.) * .19 * grazing * grazing
            * (1. - smoothstep(65., 290., dist)) * (1. - ao) * (1. - park);
        }
        col *= 1. - .55 * ao;
        vec2 p = vW.xz, q = abs(fract(p / 24. + .5) - .5) * 24., w = fwidth(p);
        float fine = max(hl(q.x, w.x), hl(q.y, w.y)) * smoothstep(2., 6., 24. / max(w.x, w.y));
        float rr = length(vec2(p.x / 1.25, p.y)), age = min(uT, 4.), life = 4.;
        float R = 160. + age / life * 1400.;
        float ring = exp(-pow((rr - R) / 22., 2.)) * (1. - smoothstep(.6 * life, life, age));
        col += vec3(.02, .055, .08) * fine * (.06 + ring * 1.1) * exp(-rr / 1500.);
        gl_FragColor = vec4(col, 1.);
        #include <fog_fragment>
      }` });
}
function terrain(scene, SK) {
  const gm = groundMat();
  const outline = coastOutline();
  const land = new THREE.Mesh(shoreGeometry(outline, [null, 60000]), gm);
  land.position.y = .4;
  scene.add(land);
  // 岛的轮廓：椭圆外扩 0–10% 的起伏，不要完美椭圆
  const ig = disk(1, 128), ip = ig.attributes.position;
  for (let i = 1; i < ip.count; i++) { const a = Math.atan2(ip.getY(i), ip.getX(i)), k = 1.04 + .04 * Math.sin(3 * a + .5) + .02 * Math.sin(8 * a + 1.3); ip.setXY(i, ip.getX(i) * k, ip.getY(i) * k); }
  const isl = new THREE.Mesh(ig, gm); isl.rotation.x = -Math.PI / 2; isl.scale.set(ISLAND.rx, ISLAND.rz, 1); isl.position.set(ISLAND.cx, .4, ISLAND.cz); scene.add(isl);
  const wm = waterMaterial(SK.water, 900, true);
  // 海面推后一点深度（多边形偏移）。陆地只比海面高 0.4 米，俯瞰 3 公里外深度精度约 0.2 米，海面会从地面下“穿”出来，成一条条横向的深色矩形
  wm.polygonOffset = true; wm.polygonOffsetFactor = 2; wm.polygonOffsetUnits = 8;
  // 海面两端贴合岸线，山脊背后露出天空。
  const sea = new THREE.Mesh(shoreGeometry(outline, [x => northShore(x) - 24, null], true), wm);
  sea.name = 'harbour-water';
  scene.add(sea);
  // 河：一条贴地的水面带
  // 河 + 内河：同一个网格（一次绘制）
  const P = [], I = [];
  const ribbon = (L, W) => { const b0 = P.length / 3; L.forEach(([x, z], i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; P.push(x - tz / l * W / 2, .5, z + tx / l * W / 2, x + tz / l * W / 2, .5, z - tx / l * W / 2); if (i) I.push(b0 + i * 2 - 2, b0 + i * 2 - 1, b0 + i * 2, b0 + i * 2, b0 + i * 2 - 1, b0 + i * 2 + 1); }); };
  ribbon(RIVER, RIVER_W); ribbon(CANAL, CANAL_W);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setIndex(I); rg.computeVertexNormals();
  scene.add(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#03050a', side: THREE.DoubleSide })));
  return { ground: gm, water: wm };
}

// ---------- 建筑 ----------
/** 街区楼共用一次绘制，以实例属性 aInfo 记录各楼的立面和窗灯参数。 */
/**
 * 街灯投影贴图：把核心区每盏街灯在地面上的暖色光斑画进一张俯视贴图（约 1.5 米 / 像素），
 * 同时把建筑占地画成一张模糊的遮蔽贴图。两张图都是一次性 Canvas 2D 绘制，运行时只是纹理取样（0 次额外绘制）。
 */
function lampMaps(L, nCore, lots, quality) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  // 范围取建筑地块的包围盒（再外扩 150 米）：贴图精度集中在有楼的核心区
  for (const b of lots) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z); }
  x0 -= 150; x1 += 150; z0 -= 150; z1 += 150;
  const N = quality === 'low' ? 2048 : 4096, W = x1 - x0, D = z1 - z0, sx = N / W, sz = N / D;
  const [c, g] = canvas(N, N); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter';
  // 按颜色分桶的径向光斑精灵（避免每盏灯新建一个渐变）
  const sprites = new Map(), sprite = (r, gg, b) => {
    const key = [r, gg, b].map((v) => Math.round(v * 8)).join(); if (sprites.has(key)) return sprites.get(key);
    const [sc, sg] = canvas(64, 64), gr = sg.createRadialGradient(32, 32, 0, 32, 32, 32), col = (a) => `rgba(${Math.round(r * 255)},${Math.round(gg * 255)},${Math.round(b * 255)},${a})`;
    gr.addColorStop(0, col(1)); gr.addColorStop(.35, col(.55)); gr.addColorStop(.7, col(.16)); gr.addColorStop(1, col(0));
    sg.fillStyle = gr; sg.fillRect(0, 0, 64, 64); sprites.set(key, sc); return sc;
  };
  let n = 0;
  for (let i = 0; i < nCore; i++) {
    const k = i * 7, y = L[k + 1]; if (y > 15) continue;
    const r = L[k + 3], gg = L[k + 4], b = L[k + 5], m = Math.max(r, gg, b, 1e-3), rad = 14 + L[k + 6] * 2;
    g.globalAlpha = Math.min(1, m * .2); const px = (L[k] - x0) * sx, pz = (L[k + 2] - z0) * sz, rx = rad * sx, rz = rad * sz;
    g.drawImage(sprite(r / m, gg / m, b / m), px - rx, pz - rz, rx * 2, rz * 2); n++;
  }
  // 建筑遮蔽：占地矩形（外扩 1.5 米）画白，再整体模糊约 8 米
  const [a, ag] = canvas(N, N), [o, og] = canvas(N, N); ag.fillStyle = '#000'; ag.fillRect(0, 0, N, N); ag.fillStyle = '#fff';
  for (const b of lots) { ag.save(); ag.translate((b.x - x0) * sx, (b.z - z0) * sz); ag.rotate(-b.rot); ag.fillRect(-(b.w / 2 + 1.5) * sx, -(b.d / 2 + 1.5) * sz, (b.w + 3) * sx, (b.d + 3) * sz); ag.restore(); }
  og.filter = `blur(${Math.round(8 * sx)}px)`; og.drawImage(a, 0, 0);
  const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  LAMP_U.uLampMap.value = mk(c); LAMP_U.uAoMap.value = mk(o); LAMP_U.uLampRect.value.set(x0, z0, 1 / W, 1 / D);
  return { size: N, lamps: n, metersPerPx: +(W / N).toFixed(2) };
}
/**
 * 楼顶小几何：较高的楼顶上放 1–3 个设备箱 / 水箱（一个 InstancedMesh、去底面的立方体，每个 10 个三角形），
 * 配合着色器里画的女儿墙、设备格和砾石噪声，楼顶不再是一块平黑板。
 */
function roofBoxes(scene, lots, quality) {
  const r = rng(61), out = [], cap = quality === 'low' ? 500 : 1500;
  for (const b of lots) {
    if (b.h < 16 || out.length >= cap) continue;
    const k = 1 + Math.floor(r() * (b.h > 40 ? 3 : 2));
    for (let i = 0; i < k; i++) {
      const w = 2 + r() * Math.min(7, b.w * .3), d = 2 + r() * Math.min(6, b.d * .3), h = 1.2 + r() * (i === 0 ? 3.5 : 2);
      const u = (r() - .5) * Math.max(0, b.w - w - 3), v = (r() - .5) * Math.max(0, b.d - d - 3), c = Math.cos(b.rot), s = Math.sin(b.rot);
      out.push([b.x + u * c + v * s, b.h, b.z - u * s + v * c, w, h, d, b.rot]);
    }
  }
  const mesh = new THREE.InstancedMesh(openBox().translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: '#2a303a', roughness: .8, metalness: .3, envMapIntensity: .05, emissive: '#0c1018' }), out.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  out.forEach(([x, y, z, w, h, d, rot], i) => { q.setFromAxisAngle(Y, rot); mesh.setMatrixAt(i, m4.compose(P.set(x, y, z), q, S.set(w, h, d))); });
  scene.add(mesh); return out.length;
}
/** 单位立方体去掉底面（−y 面是 index 的第 18–23 位） */
export function openBox() { const g = new THREE.BoxGeometry(1, 1, 1), a = g.index.array; g.setIndex([...a.slice(0, 18), ...a.slice(24)]); g.clearGroups(); return g; }
function buildings(scene, lots, { harbour = false, windowTime, streetBlock = false } = {}) {
  const n = lots.length;
  // 去掉看不见的底面（每栋 12 → 10 个三角形），给船和预算腾空间
  const geo = openBox().translate(0, .5, 0), info = new Float32Array(n * 4);
  const shape = new Float32Array(n * 4);
  // 夜景：楼体本身几乎不可见（只看得见窗），所以压低环境反射与底色——否则像打了灯的模型
  const fm = facade({ base: '#141a24', metal: .4, rough: .6, harbour, windowTime }); fm.envMapIntensity = .06; // RoomEnvironment 是白色室内灯板，夜里幕墙不该反射它
  fm.userData.streetBlock = streetBlock;
  const mesh = new THREE.InstancedMesh(geo, fm, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  lots.forEach((b, i) => {
    q.setFromAxisAngle(Y, b.rot); m4.compose(P.set(b.x, b.y ?? 0, b.z), q, S.set(b.w, b.h, b.d)); mesh.setMatrixAt(i, m4);
    info.set([b.style, DISTRICT_INDEX[b.district], b.y ?? 0, b.occ ?? -1], i * 4);
    shape[i * 4 + 3] = b.atmosphere ?? 0;
  });
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4)); geo.setAttribute('aShp', new THREE.InstancedBufferAttribute(shape, 4));
  scene.add(mesh);
  return mesh;
}

function streetBuildings(scene, lots) {
  const blocks = [], towers = [];
  for (const lot of lots) {
    // 玻璃幕墙和高楼采用夜景反射，普通街区的楼体和屋顶保持暖中性色。
    (lot.style === 1 || lot.h > 70 ? towers : blocks).push(lot);
  }
  if (blocks.length) buildings(scene, blocks, { streetBlock: true });
  if (towers.length) buildings(scene, towers);
}

function portYard(scene, lights) {
  const r = rng(41), pal = ['#5d6876', '#6f5d52', '#4f6564', '#77736a', '#5a4f63'].map((c) => new THREE.Color(c));
  const boxes = [];
  for (let x = PORT.x0 + 30; x < PORT.x1 - 30; x += 15) for (let z = PORT.z0 + 70; z < PORT.z1 - 18; z += 3.2) {
    if (Math.floor((x - PORT.x0) / 75) % 2 === 1 && (x - PORT.x0) % 75 < 18) continue;       // 堆场之间的车道
    if (Math.floor((z - PORT.z0) / 40) % 3 === 2) continue;
    const hgt = 1 + Math.floor(r() * 4); boxes.push([x, hgt, z]); // 一垛一个实例（按层数拉高），省三角面给楼顶小几何
  }
  const mesh = new THREE.InstancedMesh(openBox().translate(0, .5, 0).scale(12, 2.6, 2.9), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7, metalness: .3, emissive: '#3a2410', emissiveIntensity: .55 }), boxes.length);
  const m4 = new THREE.Matrix4(); boxes.forEach(([x, k, z], i) => { mesh.setMatrixAt(i, m4.makeScale(1, k, 1).setPosition(x, 0, z)); mesh.setColorAt(i, pal[Math.floor(r() * pal.length)]); });
  scene.add(mesh);
  // 地面暖光：钠灯照亮的堆场。光池只铺在堆场范围内，不再向四周外扩到水面上。
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(PORT.x1 - PORT.x0, PORT.z1 - PORT.z0), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color('#ff9440').multiplyScalar(.24), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.name = 'portPool'; // live 模式镜头贴近港口时把这层暖光调淡（近看会变成一整片橙色）
  pool.rotation.x = -Math.PI / 2; pool.position.set((PORT.x0 + PORT.x1) / 2, .7, (PORT.z0 + PORT.z1) / 2); scene.add(pool);
  // 高杆灯：每 52 米一根，钠灯橙
  for (let x = PORT.x0 + 26; x < PORT.x1; x += 52) for (let z = PORT.z0 + 40; z < PORT.z1; z += 52) lights.push(x, 34, z, 2.2, 1.2, .5, 8, x, 34, z, .25, .14, .06, 30);
  // 防波堤 + 堤上的灯
  const bw = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 1), new THREE.MeshStandardMaterial({ color: '#2a2f38', roughness: .9 }));
  const a = [PORT.x1 - 20, PORT.z0 + 6], b = [1345, -1150], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  bw.scale.set(1, 1, L); bw.position.set((a[0] + b[0]) / 2, 1.2, (a[1] + b[1]) / 2); bw.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]); scene.add(bw);
  for (let t = 0; t <= 1; t += 24 / L) lights.push(a[0] + (b[0] - a[0]) * t, 6, a[1] + (b[1] - a[1]) * t, 1.4, .8, .4, 6);
  return boxes.length;
}
/**
 * 暗区的内容：西山（一座低矮暗丘）、铁路编组站（暗色道砟 + 反光的钢轨 + 成排车厢 + 几根高杆灯）、向东出城的铁路线。
 * 三次绘制：山、轨道面（编组站 + 铁路线合成一个网格）、车厢（实例化）。
 */
function darkLands(scene, L) {
  const r = rng(77), c = new THREE.Color(), push = (x, y, z, hex, k, size) => { c.set(hex).multiplyScalar(k); L.push(x, y, z, c.r, c.g, c.b, size); };
  // 西山：起伏的半球，顶部略平；暗绿近黑，只被天光勾出一点轮廓
  for (const P of PARKS.filter((q) => q.hill)) {
    const g = new THREE.SphereGeometry(1, 48, 10, 0, Math.PI * 2, 0, Math.PI / 2), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), n = 1 + .12 * Math.sin(x * 5 + z * 3) + .08 * Math.sin(z * 9 - x * 4); a.setXYZ(i, x * n, Math.pow(Math.max(0, y), 1.4) * n, z * n); }
    g.computeVertexNormals();
    const hill = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#05070a', roughness: 1, metalness: 0 }));
    hill.scale.set(P.rx * .82, P.hill, P.rz * .82); hill.position.set(P.cx, .2, P.cz); scene.add(hill);
  }
  // 轨道面：编组站（局部坐标 u 沿长边、v 沿短边）+ 铁路线（u = 里程、v = 横向）；片元里画钢轨，钢轨反射附近的灯
  const Pos = [], UV = [], Idx = [];
  { const c0 = Math.cos(RAIL.ang), s0 = Math.sin(RAIL.ang), q = (u, v) => [RAIL.cx + u * c0 - v * s0, RAIL.cz + u * s0 + v * c0];
    const hu = RAIL.len / 2, hv = RAIL.wid / 2;
    for (const [u, v] of [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]]) { const [x, z] = q(u, v); Pos.push(x, .62, z); UV.push(u, v); }
    Idx.push(0, 2, 1, 0, 3, 2); }
  { const b0 = Pos.length / 3; let acc = 0;
    RAIL_LINE.forEach(([x, z], i) => { const a = RAIL_LINE[Math.max(0, i - 1)], b = RAIL_LINE[Math.min(RAIL_LINE.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
      if (i) acc += Math.hypot(x - RAIL_LINE[i - 1][0], z - RAIL_LINE[i - 1][1]);
      Pos.push(x - tz / l * 7, .62, z + tx / l * 7, x + tz / l * 7, .62, z - tx / l * 7); UV.push(acc, 1000 - 7, acc, 1000 + 7);
      if (i) Idx.push(b0 + i * 2 - 2, b0 + i * 2 - 1, b0 + i * 2, b0 + i * 2, b0 + i * 2 - 1, b0 + i * 2 + 1); }); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(Pos, 3)); tg.setAttribute('aUV', new THREE.Float32BufferAttribute(UV, 2)); tg.setIndex(Idx);
  const tm = new THREE.ShaderMaterial({ fog: true, uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), ...LAMP_U },
    vertexShader: `attribute vec2 aUV; varying vec2 vUV; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vUV = aUV; vW = (modelMatrix * vec4(position, 1.)).xyz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying vec2 vUV; varying vec3 vW;
      ${LAMP_GLSL}
      #include <fog_pars_fragment>
      void main(){
        bool line = vUV.y > 500.; float v = line ? vUV.y - 1000. : vUV.y;
        float tr = line ? (v + 2.4) / 4.8 : (v + 45.6) / 4.8, f = fract(tr), fw = fwidth(tr);
        float rails = (1. - smoothstep(0., fw * 1.5 + .01, abs(f - .35))) + (1. - smoothstep(0., fw * 1.5 + .01, abs(f - .65)));
        rails = mix(rails, .12, smoothstep(.15, .5, fw));
        if (line && abs(v) > 5.) rails = 0.;
        vec3 lamp = lampAt(vW.xz);
        vec3 c = vec3(.012, .011, .01) + lamp * .25 + (vec3(.05, .055, .06) + lamp * 1.4) * rails;
        gl_FragColor = vec4(c, 1.);
        #include <fog_fragment>
      }` });
  const tracks = new THREE.Mesh(tg, tm); tracks.renderOrder = 1; scene.add(tracks);
  // 车厢：沿股道成列停放，列与列之间有空档
  const cars = [], c0 = Math.cos(RAIL.ang), s0 = Math.sin(RAIL.ang);
  for (let k = 0; k < 18; k++) {
    if (r() < .3) continue;
    const v = -45.6 + 2.4 + k * 4.8 + 2.4 * .5; let u = -RAIL.len / 2 + 20 + r() * 80;
    while (u < RAIL.len / 2 - 30) { const n = 4 + Math.floor(r() * 14); for (let j = 0; j < n && u < RAIL.len / 2 - 20; j++, u += 15.5) cars.push([RAIL.cx + u * c0 - v * s0, RAIL.cz + u * s0 + v * c0]); u += 30 + r() * 90; }
  }
  const pal = ['#3a3330', '#2c3238', '#41352a', '#2a2f2b', '#383a40'].map((h) => new THREE.Color(h));
  const cm = new THREE.InstancedMesh(openBox().translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8, metalness: .3, envMapIntensity: .05 }), cars.length);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -RAIL.ang), S = new THREE.Vector3(14, 3.8, 2.9), V = new THREE.Vector3();
  cars.forEach(([x, z], i) => { cm.setMatrixAt(i, m4.compose(V.set(x, .6, z), q4, S)); cm.setColorAt(i, pal[Math.floor(r() * pal.length)]); });
  scene.add(cm);
  // 高杆灯（冷白 LED，14 米：进街灯投影贴图，钢轨和道砟上有光斑）；铁路线上零星的信号灯
  for (const u of [-200, -70, 60, 190]) for (const v of [-30, 30]) push(RAIL.cx + u * c0 - v * s0, 14, RAIL.cz + u * s0 + v * c0, '#e6eeff', 1.3, 6);
  for (let i = 4; i < RAIL_LINE.length; i += 6) push(RAIL_LINE[i][0], 4, RAIL_LINE[i][1], r() < .7 ? '#ff4a3a' : '#5dff9a', .5, 1.6);
  // 内河两岸：暖色堤岸灯（12 米一盏）
  for (const side of [-1, 1]) for (let i = 1; i < CANAL.length - 1; i++) {
    const a = CANAL[i - 1], b = CANAL[i + 1], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz), o = CANAL_W / 2 + 2.5;
    const x = CANAL[i][0] - tz / l * o * side, z = CANAL[i][1] + tx / l * o * side;
    if (z > coastZ(x) + 10 && Math.hypot(x / RING.rx, z / RING.rz) > 1.1) push(x, 4, z, '#ffd9a8', .42 + r() * .2, 3.2);
  }
  return { cars: cars.length };
}
/** 核心区上空极淡的光穹：城市灯光把低空的薄雾照亮——暖色、非常克制，鸟瞰时只是一层若有若无的暖晕 */
function coreDome(scene) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uK: { value: .03 }, uC: { value: new THREE.Color('#ffb784') } },
    vertexShader: 'varying vec3 vN, vV; varying float vH; void main(){ vH = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uK; uniform vec3 uC; varying vec3 vN, vV; varying float vH; void main(){ float th = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.), 1.6), h = pow(1. - clamp(vH, 0., 1.), 2.2); gl_FragColor = vec4(uC * th * h * uK, 1.); }' });
  const d = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2), m);
  d.scale.set(1500, 520, 1100); d.position.set(-520, 0, -260); d.renderOrder = 4; scene.add(d);
  return d;
}
/** 跨海大桥的两座塔和斜拉索（白光），桥面灯由路网统一生成 */
function bridgeTowers(scene, bridge) {
  const g = new THREE.Group(), segs = [], tops = [];
  for (const t of [.3, .7]) {
    const i = Math.round(t * (bridge.pts.length - 1)), [x, z] = bridge.pts[i], y = bridge.y[i];
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(3, 72, 3), neon('#e8eeff', .55)); p.position.set(x + s * 14, y + 36, z); g.add(p); }
    const top = y + 70; tops.push(new THREE.Vector3(x, top + 2, z));
    for (let k = -8; k <= 8; k++) { if (!k) continue; const j = Math.max(0, Math.min(bridge.pts.length - 1, i + k * 2)), [bx, bz] = bridge.pts[j]; for (const s of [-1, 1]) segs.push(x + s * 14, top, z, bx + s * 11, bridge.y[j] + 1, bz); }
  }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
  g.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: new THREE.Color('#e8eeff').multiplyScalar(.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  scene.add(g);
  return tops; // 两座桥塔塔顶（“跨链桥”地图标注的锚点）
}

// ---------- 其余光点：郊区住宅灯、远景灯海、市集霓虹、体育场广场灯、公园步道灯、航空障碍灯 ----------
function extraLights(L, net, lots, quality, signHosts) {
  const r = rng(17), c = new THREE.Color(), push = (x, y, z, hex, k, size) => { c.set(hex).multiplyScalar(k); L.push(x, y, z, c.r, c.g, c.b, size); };
  const low = quality === 'low';
  // 郊区：沿郊区小街两侧零散的暖灯（住宅门灯、窗灯），越往外越稀
  for (const rd of net.roads) {
    if (rd.zone !== 'sub' && !(rd.zone === 'city' && rd.cls === 3)) continue;
    const [a, b] = [rd.pts[0], rd.pts[rd.pts.length - 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    const step = rd.zone === 'sub' ? (low ? 46 : 22) : 34;
    for (let s = r() * step; s < len; s += step * (.6 + r() * .8)) {
      const x = a[0] + (b[0] - a[0]) * s / len, z = a[1] + (b[1] - a[1]) * s / len, far = Math.hypot(x / 1.15, z - 300);
      if (r() < .25 + Math.max(0, far - 2400) / 5200) continue;
      const side = r() < .5 ? -1 : 1, o = 10 + r() * 12;
      const cc = lampColor(r, .5); L.push(x + nx * o * side, 3 + r() * 4, z + nz * o * side, cc.r, cc.g, cc.b, 4.5);
    }
  }
  // 外环以外的远郊街网、卫星城、出城高速和远景灯海移到 macro.js（三层宏观尺度）
  // 对岸小岛：港区和住宅的零散灯
  // 三个小镇簇（码头镇、住宅、物流园）+ 零散灯；不是均匀撒点
  const itowns = [[-.55, .25, 260], [.1, -.1, 340], [.6, .2, 220]];
  for (let i = 0; i < (low ? 400 : 1300); i++) {
    let x, z;
    if (r() < .75) { const [u, v, rad] = itowns[Math.floor(r() * 3)], a = r() * 6.283, d = Math.abs(r() + r() - 1) * rad; x = ISLAND.cx + u * ISLAND.rx + Math.cos(a) * d; z = ISLAND.cz + v * ISLAND.rz + Math.sin(a) * d * .6; }
    else { const a = r() * 6.283, d = Math.sqrt(r()); x = ISLAND.cx + Math.cos(a) * d * ISLAND.rx * .9; z = ISLAND.cz + Math.sin(a) * d * ISLAND.rz * .8; }
    if (onIsland(x, z)) { const cc = lampColor(r, .6); L.push(x, 4, z, cc.r, cc.g, cc.b, 6.5); }
  }
  // 市集区：密集的小霓虹招牌（粉、琥珀、紫，少量青）
  for (const b of lots) {
    if (b.style !== 3 || r() < .35 || signHosts.has(b)) continue;
    const k = 1 + Math.floor(r() * 3);
    for (let j = 0; j < k; j++) push(b.x + (r() - .5) * b.w, 3 + r() * Math.min(10, b.h), b.z + (r() - .5) * b.d, ['#ff4fa3', '#ffb04a', '#c06bff', '#ff7a4a', '#6fe3ff'][Math.floor(r() * (r() < .9 ? 4 : 5))], .8, 4);
  }
  // 体育场外的停车场灯阵取消，改成广场（cbd.js 的 plaza：铺装、树阵、步道灯、入口广场）
  // 公园：几条步道上的暖白小灯（公园本身是暗的）
  for (const P of PARKS) { // 每座公园都只有稀疏的步道灯（山丘上的步道灯放在山坡高度上）
    const yy = (k) => 3 + (P.hill ? P.hill * Math.pow(Math.max(0, 1 - k * k / .67), .7) : 0);
    for (let a = 0; a < 6.283; a += P.hill ? .2 : .13) { const k = .62 + .18 * Math.sin(a * 3 + 1); push(P.cx + Math.cos(a) * P.rx * k, yy(k), P.cz + Math.sin(a) * P.rz * k, '#ffe0b0', .4, 3); }
    for (let t = -1; t <= 1; t += P.hill ? .1 : .06) push(P.cx + t * P.rx * .9, yy(Math.abs(t) * .9) * (P.hill ? 1 : 1), P.cz + t * P.rz * .4, '#ffe0b0', .45, 3.5);
  }
  // 航空障碍灯：80 米以上的楼
  for (const b of lots) if (b.h > 190) push(b.x, b.h + 1, b.z, '#ff3b30', .8, 1.2);
}

export function buildCity(scene, { quality = 'high', exteriors, buildNewsstand, renderer } = {}) {
  const SK = SKY;
  scene.background = null;
  scene.userData.disableMSAA = quality === 'low';
  // 从地平线的冷蓝色出发，在低空近处混入市灯暖色。
  scene.fog = new THREE.FogExp2(SK.hor, FOG_A);
  // 楼体颜色来自天光：半球光（天 = 灰蓝，地 = 近黑），楼体是深灰蓝而不是黑块
  scene.add(new THREE.HemisphereLight(...SK.hemi)); FACADE_U.uSkyAmb.value.set(SK.hemi[0]).multiplyScalar(SK.hemi[2] / .3);
  FACADE_U.uSkyHor.value.set(SK.hor); FACADE_U.uSkyTop.value.set(SK.mid); // 幕墙反射的天空渐变
  const stadiumLight = new THREE.PointLight('#dfe8ff', 5, 380, 1.3); stadiumLight.position.set(0, 90, 0); scene.add(stadiumLight);
  const skyTime = { value: -1 };
  const skyMesh = sky(scene, SK, { clouds: quality !== 'low', time: skyTime });
  const cityHaze = haze(scene, { k: SK.haze });
  const { ground, water } = terrain(scene, SK);
  const northGround = northTerrain(scene, quality);
  farRidges(scene, SK.hor);
  const clear = LAYOUT.filter((p) => p.clear).map((p) => [p.pos[0], p.pos[1], p.clear]).concat(HEROES.map((h) => [h.x, h.z, h.w * 1.2])); // 地标塔带裙楼，让出的范围加大
  const net = buildNetwork(clear, { quality });
  const br = net.majors.find(m => m.name === 'bridge');
  const skyline = harbourSkyline(scene, quality, br, northGround);
  const harbourTime = quality === 'low' ? null : { value: 0 };
  buildings(scene, skyline.lots, { harbour: true, windowTime: harbourTime }).name = 'harbour-skyline';
  const roads = roadMesh([...net.roads, ...skyline.roads]); scene.add(roads.mesh);
  const lots = buildLots(net.majors, clear, { quality });
  const L = lampData(net.roads);
  // 金融区：高街区合并成“裙楼 + 塔楼”，被取代的地块不再进普通楼的实例
  const fin = buildFinance(scene, lots, L);
  const leds = buildScreens(scene); // 金融区 LED 屏（一张图集、一次绘制）
  const streetLots = lots.filter((b) => !fin.used.has(b));
  const places = {}, ptrees = [];
  const clearance = footprintClearance([...streetLots, ...FIN_PARTS.filter(b => b.y < 1),
    ...HEROES.map(b => ({ ...b, w: b.w * 1.7, d: b.w * (b.d || 1) * 1.5 })),
    ...skyline.lots]);
  const street = buildStreetStyle(scene, net.roads, streetLots, quality, places, ptrees, clearance);
  streetBuildings(scene, streetLots.map((b) => ({ ...b, style: residentialStyle(b) })));
  // 中景环带（5–15 km）：第二个 InstancedMesh，低矮楼体，窗光在着色器里自动退化成平均微光
  const mids = midLots({ quality }); streetBuildings(scene, mids);
  heroes(scene, L, quality);
  L.push(...plaza(scene, ptrees)); addTrees(scene, ptrees);
  const boxes = portYard(scene, L);
  darkLands(scene, L); // 西山、编组站、铁路线、内河堤岸灯
  const dome = coreDome(scene);
  // 港湾里的船：灯点并入 L，倒影先存起来，等岸线倒影建好后一起放进同一个实例网格
  const shipRefl = [], shipInfo = buildShips(scene, L, shipRefl, quality);
  const bridgeTops = bridgeTowers(scene, br);
  extraLights(L, net, lots, quality, street.hosts);
  const nCore = L.length / 7, macro = macroLights(L, { quality });
  const lmInfo = lampMaps(L, nCore, lots, quality); // 街灯投影贴图 + 建筑遮蔽贴图（路面、地面、楼脚共用）
  const roofInfo = quality === 'low' ? 0 : roofBoxes(scene, lots.filter((b) => !fin.used.has(b)), quality);
  const northLights = lampData(skyline.roads.slice(0, 1), skyline.lights);
  const harbourLights = lightPoints(northLights, { maxPx: 7, twinkle: harbourTime ? .22 : 0 });
  harbourLights.name = 'harbour-street-and-slope-lights';
  const cityLights = lightPoints(L, { maxPx: 16 });
  scene.add(cityLights, harbourLights);
  if (harbourTime) {
    const towerBeacons = lightPoints(skyline.beacons, { maxPx: 5, beacon: true });
    towerBeacons.name = 'harbour-tower-beacons';
    for (const points of [harbourLights, towerBeacons]) points.material.uniforms.uTime = harbourTime;
    scene.add(towerBeacons);
  }
  setPlaceQuality(quality);

  const harbor = buildHarbor().group;
  harbor.position.set(820, 0, -983);
  bake(harbor);
  scene.add(harbor);
  const surroundings = [...scene.children];
  const lods = [], lod = {};
  const neonMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  const builders = { ...BUILDERS, ...exteriors, stadium: buildStadium, newsstand: buildNewsstand };
  for (const p of LAYOUT) {
    const built = builders[p.id](quality);
    built.group.position.set(p.pos[0], 0, p.pos[1]);
    bake(built.group, neonMaterial);
    if (quality === 'low') built.group.traverse(object => { if (object.userData.groundGlow) object.visible = false; });
    scene.add(built.group);
    const exterior = createVenueLod(p.id, built.group);
    if (exterior) {
      lods.push([p.id, exterior]);
      lod[p.id] = exterior.info;
    }
    places[p.id] = { ...p, ...built, world: (v) => v && built.group.localToWorld(v.clone()) };
  }
  scene.updateMatrixWorld(true);
  // 远看时体育场是“水边一颗发光的宝石”：一层随距离增强的柔光（2 km 内看不到，10 km 外最亮），补偿远处变小的亮部
  const gem = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color('#bfe9ff').multiplyScalar(.42), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  gem.scale.set(380, 180, 1); gem.position.set(0, 34, 0); scene.add(gem);
  gem.onBeforeRender = (r, s, cam) => { const d = cam.position.length(), k = Math.min(1, Math.max(0, (d - 2000) / 6000)); gem.material.opacity = k * k; };
  const flows = buildFxFlow(places.fx.world(places.fx.hub), places.stadium.world(places.stadium.hub));
  scene.add(flows.mesh);
  // 水面倒影：本岸灯光从海上可见，对岸和船灯也能从陆上看见。
  const rr = rng(31), refl = [];
  for (let x = -2200; x <= 2400; x += 30 + rr() * 30) { if (x > PORT.x0 - 20 && x < PORT.x1 + 20) continue; refl.push([x, coastZ(x) - 4, rr() < .7 ? '#ffb468' : '#d9e6ff', 6 + rr() * 8, 200 + rr() * 220, .35 + rr() * .3]); }
  // CBD 沿岸一排暗淡的暖白倒影：密集窗光在水里的总和（像浦东外滩的水面）
  for (let x = -1500; x <= 100; x += 12 + rr() * 10) refl.push([x, coastZ(x) - 4, rr() < .6 ? '#ffd8a8' : '#cfe0ff', 8 + rr() * 8, 300, .2 + rr() * .2]);
  for (const H of HEROES) refl.push([H.x, coastZ(H.x) - 6, H.crown ? '#e6eeff' : '#cfe0ff', H.w * .6, 520, H.crown ? .5 : .3]);
  for (let x = PORT.x0 + 26; x < PORT.x1; x += 52) refl.push([x, PORT.z0 - 4, '#ffa04a', 14, 320, .55]);
  for (let i = 4; i < br.pts.length - 4; i += 4) refl.push([br.pts[i][0], br.pts[i][1], '#ffa04a', 8, 140, .4]);
  refl.push(...shipRefl, ...skyline.reflections);
  const bridgeTraffic = buildBridgeFlow(scene, br, places.mint.group.position);
  const aimRefl = reflections(scene, refl, skyTime);
  const ambientTraffic = buildAmbientTraffic(scene, net.roads, skyline.roads.slice(0, 3), quality, clearance);
  applyHeightFog(scene);
  const appearance = installCityLook(renderer, scene, {
    low: quality === 'low', surroundings, sky: skyMesh, haze: cityHaze, dome, ground,
    road: roads.mesh.material, lamps: [cityLights, harbourLights], water,
  });
  const lastLodCamera = new THREE.Vector3(Infinity, Infinity, Infinity);
  let lodFrames = 0;
  function updateView(camera) {
    aimRefl(camera);
    ambientTraffic.updateView(camera.position);
    const { position } = camera;
    if (++lodFrames >= 6 || position.distanceToSquared(lastLodCamera) > 20 ** 2) {
      for (const [, exterior] of lods) exterior.update(position);
      lastLodCamera.copy(position);
      lodFrames = 0;
    }
  }
  return { places, bridgeTops, bridgeTraffic, appearance, screens: leds, updateView, releaseStreetDetails: street.releaseDetails, info: { lots: lots.length, ships: shipInfo, lampMap: lmInfo, roofBoxes: roofInfo, leds: leds.info, finance: { towers: fin.towers, instances: fin.instances, calls: fin.calls, trees: fin.trees + ptrees.length, podiums: fin.podiums }, midLots: mids.length, lamps: (L.length + northLights.length + skyline.beacons.length) / 7, lampsCore: nCore, lampsMid: macro.mid, lampsFar: macro.far, lampsNorth: (northLights.length + skyline.beacons.length) / 7, roads: net.roads.length + skyline.roads.length, roadTris: roads.mesh.geometry.index.count / 3, reflStrips: refl.length, containers: boxes, lod },
    lodStats() {
      const nearIds = [];
      let keep = 0;
      for (const [id, exterior] of lods) {
        if (exterior.near.visible) nearIds.push(id);
        // 保留件按场所计数，包含低档原本就隐藏的地面光池。
        if (exterior.info.keep) keep++;
      }
      return { near: nearIds.length, far: lods.length - nearIds.length, keep, nearIds };
    },
    update(t, opts = {}) {
      flows.update(t, opts.fx ?? 0); bridgeTraffic.update(t); shipInfo.update(t); street.update(t, opts.reduced); ground.uniforms.uT.value = opts.beatAge ?? 10; leds.update(t);
      skyTime.value = opts.reduced ? -1 : t;
      if (harbourTime) harbourTime.value = opts.reduced ? -1 : t;
      if (opts.camera) updateView(opts.camera);
      ambientTraffic.update(opts.reduced ? 0 : t, opts.quality ?? quality, opts.trafficBodies);
      if (opts.camera) street.updateDetails(opts.camera.position, opts.streetDetails);
      for (const p of Object.values(places)) p.update?.(t, opts);
    } };
}

/** 倒影沿视线伸展，亮带随世界坐标的波峰左右摇动。 */
export function reflections(scene, pts, time) {
  const material = new THREE.ShaderMaterial({ uniforms: { uTime: time },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    vertexShader: `varying vec2 vUv,vWater; varying vec3 vLight;
      void main() {
        vUv=uv; vLight=instanceColor;
        vec4 point=instanceMatrix*vec4(position,1.);
        vWater=point.xz;
        gl_Position=projectionMatrix*modelViewMatrix*point;
      }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv,vWater; varying vec3 vLight;
      void main() {
        float t=mod(max(0.,uTime),1000.);
        float falloff=clamp(vUv.y,0.,1.);
        float wave=dot(vWater,vec2(.13,.57));
        float fine=dot(vWater,vec2(-.19,1.05));
        float wiggle=.105*sin(wave+t*1.25)+.055*sin(fine-t*1.74);
        float x=abs(vUv.x-.5-wiggle*mix(1.,.28,falloff));
        float body=1.-smoothstep(.035,.46,x);
        float core=1.-smoothstep(0.,.24,x);
        float crest=mix(smoothstep(-.26,.78,sin(wave+t*1.25)),.47,smoothstep(.45,2.4,fwidth(wave)));
        float light=(body*.075+core*(.18+.37*crest))*falloff*(.65+.35*falloff);
        gl_FragColor=vec4(vLight*light,1.);
      }` });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, pts.length);
  const c = new THREE.Color(); pts.forEach(([, , col, , , k], i) => mesh.setColorAt(i, c.set(col).multiplyScalar(k)));
  mesh.frustumCulled = false; scene.add(mesh); const hasFree = pts.some((p) => p[6]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  return (cam) => {
    const over = cam.position.z < coastZ(cam.position.x) - 5 && cam.position.z > northShore(cam.position.x) + 2
      && !onIsland(cam.position.x, cam.position.z);
    mesh.visible = over || hasFree; if (!mesh.visible) return;
    // 倒影长度随光源到镜头的距离变长（低机位看远处灯，倒影会被水波拉成长竖条）
    // 岸线倒影最长 1100 米，远处略加宽。
    // 标记为固定长度的倒影包括船灯和对岸灯光，从陆上也可见。
    pts.forEach(([x, z, , w, len, , free], i) => { if (!over && !free) { mesh.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; } const a = Math.atan2(cam.position.x - x, cam.position.z - z), D = Math.hypot(cam.position.x - x, cam.position.z - z), l = free ? len : Math.min(Math.max(len * .55, D * .6), 1100), ww = w * Math.max(1, D / 1200); q.setFromAxisAngle(Y, a); m4.compose(P.set(x + Math.sin(a) * l * .5, .3, z + Math.cos(a) * l * .5), q, S.set(ww, 1, l)); mesh.setMatrixAt(i, m4); });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
