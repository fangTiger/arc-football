// 城市总装（v5：真实尺度 + 宏观城市 + 大气；v4 的路网、城区、地理骨架不变）
// 骨架是路网（world.js）：体育场环路 + 8 条放射主干道 + 滨海快速路 + 外环 + 跨海大桥 + 各城区自己方向的支路小街；
// 主光源是路灯和车流，建筑只是背景暗点；密度场决定高度和亮度（CBD 又密又高又亮，往外变成矮的暖光住宅，再到稀疏郊区）。
// buildCity() 搭城市、places.js 的 BUILDERS 逐个构建场所的结构保持不变：场所布局仍集中在 LAYOUT。
import * as THREE from 'three';
import { C, rng, neon, glowTex, facade, bake, rippleNormal, canvas, tex, signTex, DISTRICT_INDEX, FACADE_U, LAMP_U, LAMP_GLSL } from './kit.js';
import { buildStadium } from './stadium.js';
import { BUILDERS, setPlaceQuality } from './places.js';
import { buildFlows } from './flows.js';
import { BLOCK_TIME } from './web3.js';
import { lightPoints, sky, clouds, haze, SKIES, installHeightFog, lampColor, FOG_A } from './atmos.js';
import { midLots, macroLights, northTerrain, farRidges, heroForeground } from './macro.js';
import { buildShips } from './ships.js';
import { buildFinance, heroes, HEROES, plaza, addTrees } from './cbd.js';
import { buildScreens } from './screens.js';
import { coastBase, coastZ, PORT, ISLAND, onIsland, RIVER, RIVER_W, PARK, inPark, RING, onLand, zoneOf, density, districtOf, PARKS, CANAL, CANAL_W, RAIL, RAIL_LINE, distToLine,
  buildNetwork, buildLots, roadMesh, lampData } from './world.js';

// 场所布局：status = live（首批）/ next（第二批，同样亮灯）/ soon（第三批，工地塔吊 + 全息线框）
export const LAYOUT = [
  { id: 'stadium', district: 'center', pos: [0, 0], status: 'live', name: ['中央体育场', 'ARC NIGHT MATCH'] },
  { id: 'fx', district: 'finance', pos: [-860, -400], status: 'live', name: ['夜间汇兑所', 'NIGHT EXCHANGE'], hot: 'EURC/USDC 1.0821 · 刚刚', clear: 60 },
  { id: 'mint', district: 'finance', pos: [-1070, -230], status: 'live', name: ['造币厂', 'THE MINT'], hot: '铸造 2.4/分', clear: 58 },
  { id: 'vault', district: 'finance', pos: [-690, -250], status: 'next', name: ['金库', 'THE VAULT'], clear: 50 },
  { id: 'gold', district: 'finance', pos: [-1150, -470], status: 'soon', name: ['金店', 'GOLD COUNTER'], clear: 40 },
  { id: 'port', district: 'harbor', pos: [820, -983], status: 'next', name: ['港口', 'HARBOR'], hot: '跨链港已并入跨链桥，港区只是景', clear: 0 },
  { id: 'lighthouse', district: 'harbor', pos: [1360, -1170], status: 'live', name: ['灯塔', 'LIGHTHOUSE'], hot: '大额 3.1M → 金库', clear: 0 },
  { id: 'courier', district: 'harbor', pos: [-610, -728], status: 'soon', name: ['跑腿码头', 'COURIER PIER'], clear: 30 },
  { id: 'bazaar', district: 'market', pos: [900, 60], status: 'next', name: ['夜市', 'NIGHT BAZAAR'], hot: '158 笔/分 ▲2.1×', clear: 72 },
  { id: 'vending', district: 'market', pos: [1040, 210], status: 'live', name: ['售货机巷', 'VENDING ALLEY'], clear: 50 },
  { id: 'keys', district: 'market', pos: [790, 230], status: 'next', name: ['钥匙铺', 'KEY CUTTER'], clear: 40 },
  { id: 'clock', district: 'civic', pos: [-150, 700], status: 'live', name: ['钟楼', 'CLOCK TOWER'], clear: 80 },
  { id: 'post', district: 'civic', pos: [-440, 830], status: 'soon', name: ['邮局', 'POST OFFICE'], clear: 45 },
  { id: 'apartments', district: 'civic', pos: [260, 880], status: 'soon', name: ['公寓楼', 'APARTMENTS'], clear: 40 },
];
export const DISTRICTS = {
  finance: { name: ['金融区', 'FINANCE'], color: C.finance, label: [-1080, -60] },
  harbor: { name: ['港口区', 'HARBOR'], color: C.harbor, label: [700, -820] },
  market: { name: ['市集区', 'MARKET'], color: C.market, label: [1080, 380] },
  civic: { name: ['市政区', 'CIVIC'], color: C.civic, label: [-330, 1000] },
};

// ---------- 地面、水、河、岛 ----------
function landShape() {
  const s = new THREE.Shape(), pts = [];
  for (let x = -9000; x <= 9000; x += 40) pts.push([x, coastZ(x)]);
  // 港口突堤的直角边
  const out = []; for (const p of pts) { if (p[0] > PORT.x0 - 40 && p[0] < PORT.x0 + 40) continue; if (p[0] > PORT.x1 - 40 && p[0] < PORT.x1 + 40) continue; out.push(p); }
  out.push([PORT.x0, coastBase(PORT.x0)], [PORT.x0, PORT.z0], [PORT.x1, PORT.z0], [PORT.x1, coastBase(PORT.x1)]);
  out.sort((a, b) => a[0] - b[0] || (a[0] === PORT.x0 ? b[1] - a[1] : a[1] - b[1]));
  s.moveTo(-60000, 60000); s.lineTo(-60000, coastBase(-9000)); for (const [x, z] of out) s.lineTo(x, z); s.lineTo(60000, coastBase(9000)); s.lineTo(60000, 60000); s.lineTo(-60000, 60000); // v5：陆地铺到 60 km，远景灯海下面是地不是海
  return s;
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
        vec3 col = vec3(.005, .005, .006); // v8.1：海面不再穿帮后地面真实亮度露出来了，底色、溢光、灯斑一起压回 v8 的观感
        float spill = g(vec2(-860., -480.), 520.) + .2 * g(vec2(0.), 420.) + .55 * g(vec2(900., 130.), 420.) + .9 * g(vec2(820., -870.), 360.)
                    + .35 * g(vec2(-60., 760.), 460.) + .3 * g(vec2(0., 300.), 2100.);
        float park = 0.; // v8：所有公园（含西山）都是暗区
        ${PARKS.map((P) => `park = max(park, 1. - smoothstep(.85, 1.05, length((vW.xz - vec2(${P.cx.toFixed(1)}, ${P.cz.toFixed(1)})) / vec2(${P.rx.toFixed(1)}, ${P.rz.toFixed(1)}))));`).join('\n        ')}
        col += vec3(.017, .0105, .006) * spill * (1. - park * .8); // v4：溢光整体压低，地面接近黑，光来自路网
        // v7：人行道 / 广场被路灯照出暖色光斑；建筑占地周围按遮蔽贴图压暗（楼脚接触阴影、楼间暗部）
        float ao = aoAt(vW.xz);
        col += lampAt(vW.xz) * .1 * (1. - .7 * ao) * (1. - .6 * park);
        col *= 1. - .55 * ao;
        // 账本网格：24 米一格，常态只有 0.06 的增益；每 10 个块一次的全城心跳扫过时短暂显现
        vec2 p = vW.xz, q = abs(fract(p / 24. + .5) - .5) * 24., w = fwidth(p);
        float fine = max(hl(q.x, w.x), hl(q.y, w.y)) * smoothstep(2., 6., 24. / max(w.x, w.y));
        float rr = length(vec2(p.x / 1.25, p.y)), per = ${(BLOCK_TIME * 10).toFixed(2)}, age = mod(uT, per), life = 4.;
        float R = 160. + age / life * 1400.;
        float ring = exp(-pow((rr - R) / 22., 2.)) * (1. - smoothstep(.6 * life, life, age));
        col += vec3(.02, .055, .08) * fine * (.06 + ring * 1.1) * exp(-rr / 1500.);
        gl_FragColor = vec4(col, 1.);
        #include <fog_fragment>
      }` });
}
function waterMat(SK) {
  const n = rippleNormal(); n.repeat.set(900, 900);
  const m = new THREE.MeshStandardMaterial({ color: '#04070d', roughness: .3, metalness: .9, emissive: '#000000', normalMap: n, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: .05 });
  // 夜景水面不该反射 RoomEnvironment 的室内灯板（v3 收尾查出的白斑来源），只保留 15% 的间接镜面；
  // v5：水面反射天色——掠射角（菲涅尔）越大越接近天空颜色，俯视时接近黑
  // v6.1：天光反射压到 v5 的约 35%（.12+.88·fr → .035+.30·fr），并用细波纹法线把连续亮带打碎成碎片（±45%），远海几乎全暗
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyW = { value: new THREE.Color(SK.water) };
    sh.fragmentShader = 'uniform vec3 uSkyW;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 5.); totalEmissiveRadiance += uSkyW * (.035 + .3 * fr) * (.55 + .9 * clamp(normal.x * 6. + .5, 0., 1.)); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= .08;');
  };
  return m;
}
function terrain(scene, SK) {
  const gm = groundMat();
  const land = new THREE.Mesh(new THREE.ShapeGeometry(landShape(), 1), gm); land.rotation.x = Math.PI / 2; land.position.y = .4; scene.add(land);
  // 岛的轮廓：椭圆外扩 0–10% 的起伏，不要完美椭圆
  const ig = new THREE.CircleGeometry(1, 128), ip = ig.attributes.position;
  for (let i = 1; i < ip.count; i++) { const a = Math.atan2(ip.getY(i), ip.getX(i)), k = 1.04 + .04 * Math.sin(3 * a + .5) + .02 * Math.sin(8 * a + 1.3); ip.setXY(i, ip.getX(i) * k, ip.getY(i) * k); }
  const isl = new THREE.Mesh(ig, gm); isl.rotation.x = -Math.PI / 2; isl.scale.set(ISLAND.rx, ISLAND.rz, 1); isl.position.set(ISLAND.cx, .4, ISLAND.cz); scene.add(isl);
  const wm = waterMat(SK);
  // v8：海面推后一点深度（多边形偏移）。陆地只比海面高 0.4 米，俯瞰 3 公里外深度精度约 0.2 米，海面会从地面下“穿”出来，成一条条横向的深色矩形
  wm.polygonOffset = true; wm.polygonOffsetFactor = 2; wm.polygonOffsetUnits = 8;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(160000, 160000), wm); sea.rotation.x = -Math.PI / 2; sea.position.y = 0; scene.add(sea);
  // 河：一条贴地的水面带
  // 河 + 内河（v8）：同一个网格（一次绘制）
  const P = [], I = [];
  const ribbon = (L, W) => { const b0 = P.length / 3; L.forEach(([x, z], i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1; P.push(x - tz / l * W / 2, .5, z + tx / l * W / 2, x + tz / l * W / 2, .5, z - tx / l * W / 2); if (i) I.push(b0 + i * 2 - 2, b0 + i * 2 - 1, b0 + i * 2, b0 + i * 2, b0 + i * 2 - 1, b0 + i * 2 + 1); }); };
  ribbon(RIVER, RIVER_W); ribbon(CANAL, CANAL_W);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setIndex(I); rg.computeVertexNormals();
  scene.add(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#03050a', side: THREE.DoubleSide })));
  return gm;
}

// ---------- 建筑 ----------
/** 街区楼：一个 InstancedMesh（一次绘制）；楼型、城区、色温放在实例属性 aInfo，窗灯规则沿用 v2/v3 */
/**
 * 街灯投影贴图（v7）：把核心区每盏街灯在地面上的暖色光斑画进一张俯视贴图（约 1.5 米 / 像素），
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
 * 楼顶小几何（v7）：较高的楼顶上放 1–3 个设备箱 / 水箱（一个 InstancedMesh、去底面的立方体，每个 10 个三角形），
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
function buildings(scene, lots) {
  const r = rng(5), n = lots.length;
  // v6.1：去掉看不见的底面（每栋 12 → 10 个三角形），给船和预算腾空间
  const geo = openBox().translate(0, .5, 0), info = new Float32Array(n * 4);
  // 夜景：楼体本身几乎不可见（只看得见窗），所以压低环境反射与底色——否则像打了灯的模型
  const fm = facade({ base: '#141a24', metal: .4, rough: .6 }); fm.envMapIntensity = .06; // RoomEnvironment 是白色室内灯板，夜里幕墙不该反射它
  const mesh = new THREE.InstancedMesh(geo, fm, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  lots.forEach((b, i) => {
    q.setFromAxisAngle(Y, b.rot); m4.compose(P.set(b.x, 0, b.z), q, S.set(b.w, b.h, b.d)); mesh.setMatrixAt(i, m4);
    info.set([b.style, DISTRICT_INDEX[b.district], 0, -1], i * 4);
  });
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4)); geo.setAttribute('aShp', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
  scene.add(mesh);
  return mesh;
}

function portYard(scene, lights) {
  const r = rng(41), pal = ['#5d6876', '#6f5d52', '#4f6564', '#77736a', '#5a4f63'].map((c) => new THREE.Color(c));
  const boxes = [];
  for (let x = PORT.x0 + 30; x < PORT.x1 - 30; x += 15) for (let z = PORT.z0 + 70; z < PORT.z1 - 18; z += 3.2) {
    if (Math.floor((x - PORT.x0) / 75) % 2 === 1 && (x - PORT.x0) % 75 < 18) continue;       // 堆场之间的车道
    if (Math.floor((z - PORT.z0) / 40) % 3 === 2) continue;
    const hgt = 1 + Math.floor(r() * 4); boxes.push([x, hgt, z]); // v7：一垛一个实例（按层数拉高），省三角面给楼顶小几何
  }
  const mesh = new THREE.InstancedMesh(openBox().translate(0, .5, 0).scale(12, 2.6, 2.9), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7, metalness: .3, emissive: '#3a2410', emissiveIntensity: .55 }), boxes.length);
  const m4 = new THREE.Matrix4(); boxes.forEach(([x, k, z], i) => { mesh.setMatrixAt(i, m4.makeScale(1, k, 1).setPosition(x, 0, z)); mesh.setColorAt(i, pal[Math.floor(r() * pal.length)]); });
  scene.add(mesh);
  // 地面暖光：钠灯照亮的整片堆场（v8：减半，港口不再是一大团橙色光晕）
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(PORT.x1 - PORT.x0 + 160, PORT.z1 - PORT.z0 + 120), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color('#ff9440').multiplyScalar(.275), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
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
 * v8 暗区的内容：西山（一座低矮暗丘）、铁路编组站（暗色道砟 + 反光的钢轨 + 成排车厢 + 几根高杆灯）、向东出城的铁路线。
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
/** 核心区上空极淡的光穹（v8）：城市灯光把低空的薄雾照亮——暖色、非常克制，鸟瞰时只是一层若有若无的暖晕 */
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
  return tops; // 两座桥塔塔顶（v7.1：“跨链桥”地图标注的锚点）
}

// ---------- 其余光点：郊区住宅灯、远景灯海、对岸小岛、市集霓虹、体育场广场灯、公园步道灯、航空障碍灯 ----------
function extraLights(L, net, lots, quality) {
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
  // v5：外环以外的远郊街网、卫星城、出城高速和远景灯海移到 macro.js（三层宏观尺度）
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
    if (b.style !== 3 || r() < .35) continue;
    const k = 1 + Math.floor(r() * 3);
    for (let j = 0; j < k; j++) push(b.x + (r() - .5) * b.w, 3 + r() * Math.min(10, b.h), b.z + (r() - .5) * b.d, ['#ff4fa3', '#ffb04a', '#c06bff', '#ff7a4a', '#6fe3ff'][Math.floor(r() * (r() < .9 ? 4 : 5))], .8, 4);
  }
  // v6：体育场外的停车场灯阵取消，改成广场（cbd.js 的 plaza：铺装、树阵、步道灯、入口广场）
  // 公园：几条步道上的暖白小灯（公园本身是暗的）
  for (const P of PARKS) { // v8：每座公园都只有稀疏的步道灯（山丘上的步道灯放在山坡高度上）
    const yy = (k) => 3 + (P.hill ? P.hill * Math.pow(Math.max(0, 1 - k * k / .67), .7) : 0);
    for (let a = 0; a < 6.283; a += P.hill ? .2 : .13) { const k = .62 + .18 * Math.sin(a * 3 + 1); push(P.cx + Math.cos(a) * P.rx * k, yy(k), P.cz + Math.sin(a) * P.rz * k, '#ffe0b0', .4, 3); }
    for (let t = -1; t <= 1; t += P.hill ? .1 : .06) push(P.cx + t * P.rx * .9, yy(Math.abs(t) * .9) * (P.hill ? 1 : 1), P.cz + t * P.rz * .4, '#ffe0b0', .45, 3.5);
  }
  // 航空障碍灯：80 米以上的楼
  for (const b of lots) if (b.h > 190) push(b.x, b.h + 1, b.z, '#ff3b30', .8, 1.2);
}

export function buildCity(scene, { quality = 'high', players = false, sky: skyKey = 'A' } = {}) {
  installHeightFog();
  const SK = SKIES[skyKey] || SKIES.A;
  scene.background = null;
  // 指数高度雾：雾色 = 天空在地平线处的颜色；贴地 8 km 外约 60% 被吞没（atmos.js installHeightFog）
  scene.fog = new THREE.FogExp2(SK.hor, FOG_A);
  // 楼体颜色来自天光：半球光（天 = 灰蓝，地 = 近黑），楼体是深灰蓝而不是黑块
  scene.add(new THREE.HemisphereLight(...SK.hemi)); FACADE_U.uSkyAmb.value.set(SK.hemi[0]).multiplyScalar(SK.hemi[2] / .3);
  FACADE_U.uSkyHor.value.set(SK.hor); FACADE_U.uSkyTop.value.set(SK.mid); // v7：幕墙反射的天空渐变
  const stadiumLight = new THREE.PointLight('#dfe8ff', 5, 380, 1.3); stadiumLight.position.set(0, 90, 0); scene.add(stadiumLight);
  sky(scene, SK); const moveClouds = skyKey === 'B' ? clouds(scene) : () => {};
  haze(scene, { k: SK.haze });
  const ground = terrain(scene, SK);
  northTerrain(scene); farRidges(scene, SK.hor);
  const fgLights = heroForeground(scene);
  const clear = LAYOUT.filter((p) => p.clear).map((p) => [p.pos[0], p.pos[1], p.clear]).concat(HEROES.map((h) => [h.x, h.z, h.w * 1.2])); // v6：地标塔带裙楼，让出的范围加大
  const net = buildNetwork(clear, { quality });
  const roads = roadMesh(net.roads); scene.add(roads.mesh);
  const lots = buildLots(net.majors, clear, { quality });
  const L = lampData(net.roads);
  // 金融区（v6）：高街区合并成“裙楼 + 塔楼”，被取代的地块不再进普通楼的实例
  const fin = buildFinance(scene, lots, L);
  const leds = buildScreens(scene); // v7.1：金融区 LED 屏（一张图集、一次绘制）
  buildings(scene, lots.filter((b) => !fin.used.has(b)));
  // 中景环带（5–15 km）：第二个 InstancedMesh，低矮楼体，窗光在着色器里自动退化成平均微光
  const mids = midLots({ quality }); buildings(scene, mids);
  heroes(scene, L);
  const ptrees = []; L.push(...plaza(scene, ptrees)); addTrees(scene, ptrees);
  const boxes = portYard(scene, L);
  const dark = darkLands(scene, L); coreDome(scene); // v8：西山、编组站、铁路线、内河堤岸灯；核心区光穹
  // 港湾里的船（v6.1）：灯点并入 L，倒影先存起来，等岸线倒影建好后一起放进同一个实例网格
  const shipRefl = [], shipInfo = buildShips(scene, L, shipRefl);
  const bridgeTops = bridgeTowers(scene, net.majors.find((m) => m.name === 'bridge'));
  extraLights(L, net, lots, quality);
  const nCore = L.length / 7, macro = macroLights(L, { quality }); L.push(...fgLights);
  const lmInfo = lampMaps(L, nCore, lots, quality); // v7：街灯投影贴图 + 建筑遮蔽贴图（路面、地面、楼脚共用）
  const roofInfo = roofBoxes(scene, lots.filter((b) => !fin.used.has(b)), quality);
  scene.add(lightPoints(L, { maxPx: 16 }));
  setPlaceQuality(quality);

  const places = {};
  for (const p of LAYOUT) {
    const built = p.id === 'stadium' ? buildStadium({ players }) : BUILDERS[p.id]();
    built.group.position.set(p.pos[0], 0, p.pos[1]);
    bake(built.group); // 静态部件按材质合批
    scene.add(built.group);
    places[p.id] = { ...p, ...built, world: (v) => v && built.group.localToWorld(v.clone()) };
  }
  scene.updateMatrixWorld(true);
  places.lighthouse.aim(places.vault.world(places.vault.hub));
  // 远看时体育场是“水边一颗发光的宝石”：一层随距离增强的柔光（2 km 内看不到，10 km 外最亮），补偿远处变小的亮部
  const gem = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color('#bfe9ff').multiplyScalar(.42), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  gem.scale.set(380, 180, 1); gem.position.set(0, 34, 0); scene.add(gem);
  gem.onBeforeRender = (r, s, cam) => { const d = cam.position.length(), k = Math.min(1, Math.max(0, (d - 2000) / 6000)); gem.material.opacity = k * k; };
  // 数据光带：只在场所之间，细而暗（青色只用在体育场和数据光带上）
  const hub = places.stadium.world(places.stadium.hub), links = [];
  for (const p of LAYOUT) if (p.id !== 'stadium' && places[p.id].hub && p.status !== 'soon' && p.id !== 'clock')
    links.push({ from: places[p.id].world(places[p.id].hub), to: hub, a: '#8fe3ff', b: '#8fe3ff', speed: .3, width: 1.6, intensity: .32, lift: 30 + places[p.id].world(places[p.id].hub).distanceTo(hub) * .07 }); // v4：低弧线，贴着城市走，不在天上画大圆弧
  const W = (id) => places[id].world(places[id].hub);
  links.push({ from: W('fx'), to: hub, a: C.euro, b: C.gold, speed: .55, width: 3.2, intensity: 1, lift: 150 }); // 大额事件：国际交换
  links.push({ from: W('port'), to: W('mint'), a: '#8fe3ff', b: '#8fe3ff', speed: .45, width: 1.8, intensity: .36, lift: 130 });
  const flows = buildFlows(links, { radial: quality === 'low' ? 4 : 6, step: quality === 'low' ? 14 : 8 }); scene.add(flows.mesh);
  // 水面倒影（只在镜头位于水面上方时显示）：岸线灯、CBD 地标塔、港口高杆灯、跨海大桥
  const rr = rng(31), refl = [];
  for (let x = -2200; x <= 2400; x += 30 + rr() * 30) { if (x > PORT.x0 - 20 && x < PORT.x1 + 20) continue; refl.push([x, coastZ(x) - 4, rr() < .7 ? '#ffb468' : '#d9e6ff', 6 + rr() * 8, 200 + rr() * 220, .35 + rr() * .3]); }
  // CBD 沿岸一排暗淡的暖白倒影：密集窗光在水里的总和（像浦东外滩的水面）
  for (let x = -1500; x <= 100; x += 12 + rr() * 10) refl.push([x, coastZ(x) - 4, rr() < .6 ? '#ffd8a8' : '#cfe0ff', 8 + rr() * 8, 300, .2 + rr() * .2]);
  for (const H of HEROES) refl.push([H.x, coastZ(H.x) - 6, H.crown ? '#e6eeff' : '#cfe0ff', H.w * .6, 520, H.crown ? .5 : .3]);
  for (let x = PORT.x0 + 26; x < PORT.x1; x += 52) refl.push([x, PORT.z0 - 4, '#ffa04a', 14, 320, .55]);
  const br = net.majors.find((m) => m.name === 'bridge'); for (let i = 4; i < br.pts.length - 4; i += 4) refl.push([br.pts[i][0], br.pts[i][1], '#ffa04a', 8, 140, .4]);
  refl.push(...shipRefl);
  const aimRefl = reflections(scene, refl);
  return { places, bridgeTops, blocks: lots.length, band: null, info: { lots: lots.length, ships: shipInfo, lampMap: lmInfo, roofBoxes: roofInfo, leds: leds.info, finance: { towers: fin.towers, instances: fin.instances, calls: fin.calls, trees: fin.trees + ptrees.length, podiums: fin.podiums }, midLots: mids.length, lamps: L.length / 7, lampsCore: nCore, lampsMid: macro.mid, lampsFar: macro.far, lampsNorth: macro.north, roads: net.roads.length, roadTris: roads.mesh.geometry.index.count / 3, reflStrips: refl.length, containers: boxes },
    update(t, opts = {}) {
      flows.update(t); roads.update(t); moveClouds(t); ground.uniforms.uT.value = t; leds.update(t);
      if (opts.camera) aimRefl(opts.camera);
      for (const p of Object.values(places)) p.update?.(t, opts);
    } };
}

/** 水面倒影：在发光物体下方铺加色竖条（便宜的假反射），倒影永远从光源指向镜头 */
let streakT;
function streakTex() {
  if (streakT) return streakT;
  const [c, g] = canvas(64, 1024), r = rng(5); g.clearRect(0, 0, 64, 1024);
  // v6.1：细波纹把倒影打碎——行距更大、约三成行直接断开、离光源越远越淡（指数 1.1 → 1.9）
  for (let y = 0; y < 1024; y += 4 + r() * 7) {
    if (y > 40 && r() < .3) continue;
    const v = y / 1024, w = (.2 + r() * .8) * 64 * (1 - v * .5), a = Math.pow(1 - v, 1.9) * (.25 + r() * .75);
    const gr = g.createLinearGradient(32 - w / 2, 0, 32 + w / 2, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(32 - w / 2 + (r() - .5) * 10, y, w, 1.5 + r() * 2.5);
  }
  return (streakT = tex(c, false));
}
export function reflections(scene, pts) {
  // 一个 InstancedMesh：所有倒影条一次绘制，颜色放在实例色里
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: streakTex(), color: new THREE.Color(1.35, 1.35, 1.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), pts.length);
  const c = new THREE.Color(); pts.forEach(([, , col, , , k], i) => mesh.setColorAt(i, c.set(col).multiplyScalar(k)));
  mesh.frustumCulled = false; scene.add(mesh); const hasFree = pts.some((p) => p[6]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  return (cam) => {
    const over = cam.position.z < coastZ(cam.position.x) - 5 && !onIsland(cam.position.x, cam.position.z);
    mesh.visible = over || hasFree; if (!mesh.visible) return;
    // 倒影长度随光源到镜头的距离变长（低机位看远处灯，倒影会被水波拉成长竖条）
    // v6.1：倒影缩短（下限 len·.55、随距离 D·.6 增长、上限 1100 m，v5/v6 是 len、D·.88、2600 m），宽度增长放缓（D/800 → D/1200）；
    // 船的倒影（free）：固定短长度（50–120 m，不随距离拉长），镜头在陆上也显示；岸线倒影只在镜头位于水面上方时显示
    pts.forEach(([x, z, , w, len, , free], i) => { if (!over && !free) { mesh.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; } const a = Math.atan2(cam.position.x - x, cam.position.z - z), D = Math.hypot(cam.position.x - x, cam.position.z - z), l = free ? len : Math.min(Math.max(len * .55, D * .6), 1100), ww = w * Math.max(1, D / 1200); q.setFromAxisAngle(Y, a); m4.compose(P.set(x + Math.sin(a) * l * .5, .3, z + Math.cos(a) * l * .5), q, S.set(ww, 1, l)); mesh.setMatrixAt(i, m4); });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
