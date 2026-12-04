// 共享工具：画布贴图、霓虹材质、程序化窗户立面、静态合批（正式实现可直接复用到 src/city/kit.js）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const C = {
  teal: '#2fb7a8', orange: '#f08a24', cyan: '#7fe3ff', gold: '#ffd166', euro: '#3d7bff',
  finance: '#e8b04a', harbor: '#3fa9f5', market: '#e0559b', lantern: '#ffcf6b', civic: '#7fd6a0',
};
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

/** 发光材质：颜色乘以强度（>1 才会被泛光拾取） */
const neonCache = new Map();
export function neon(color, k = 2.2, opts = {}) {
  const key = color + k + JSON.stringify(opts);
  if (!neonCache.has(key)) neonCache.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), ...opts }));
  return neonCache.get(key);
}
export const lineNeon = (color, k = 2.4, opacity = 1) => new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: opacity < 1, opacity });

/**
 * 程序化窗户立面（v2）
 * - 窗格用楼的局部坐标，开间数取整，窗洞对齐每一面墙；
 * - 亮灭三级：楼的入住档（10% 全暗 / 75% 普通 / 15% 加班，v3 起全暗从 20% 降到 10%）→ 楼层是否亮 → 每层连续 2–5 扇成组点亮，组内约 10% 空缺；
 * - v3：楼顶压暗到接近立面；城区色楼顶描边只留在 h≥44 的高楼；高楼加楼冠灯带，幕墙顶部渐亮 .02；
 * - 窗灯自发光低于泛光阈值（0.78），同组亮度浮动 ±9%；每栋楼固定 1 种色温，每个城区最多 2 种，城区色只混入 15%；
 * - LOD：按 fwidth 估算窗格像素尺寸，≥3px 保留窗形，1.5–3px 过渡为楼层微光，<1.5px 只剩低亮立面；
 * - 楼型：0 住宅小竖窗 / 1 办公横条窗 + 玻璃幕墙 / 2 仓库不开窗 / 3 底商 + 小窗 / 4 无窗（地标自带灯光）。
 * 实例化时每栋楼的数据放在 aInfo = (楼型, 城区, 色温档, 入住率覆盖 <0 表示用城区值)；非实例化时用 uInfo。
 */
const lumN = (hex) => { const c = new THREE.Color(hex); const l = c.r * .2126 + c.g * .7152 + c.b * .0722; return c.multiplyScalar(1 / l); };
// 城区序号：0 中心 / 1 金融 / 2 港口 / 3 市集 / 4 市政
export const DISTRICT_INDEX = { center: 0, finance: 1, harbor: 2, market: 3, civic: 4 };
export const FACADE_U = {
  uOcc: { value: [.44, .36, .3, .56, .44] }, // 各城区平均入住率（v3：0.3–0.6，随热度变化；此处是示意热度）
  uDist: { value: ['#9fb2d8', '#e8b04a', '#3fa9f5', '#e0559b', '#7fd6a0'].map(lumN) },
  uTemps: { value: ['#ffd3a1', '#ffe6c6', '#ffe2bd', '#e9eeff', '#f3efe6', '#ffc58f', '#ffc48a', '#ffd4a6', '#ffd09a', '#ffe3bf'].map(lumN) },
  uGlow: { value: .6 },
};
export function facade({ base = '#1a2232', metal = .45, rough = .55, style = 0, district = 0, temp = 0, occ = -1, size = null, seed = Math.random() } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: base, roughness: rough, metalness: metal });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, FACADE_U, { uSize: { value: new THREE.Vector3(...(size || [1, 1, 1])) }, uInfo: { value: new THREE.Vector4(style, district, temp, occ) }, uSeed: { value: seed } });
    sh.vertexShader = `varying vec3 vLoc; varying vec3 vSz; varying vec3 vNl; varying vec4 vInf; varying float vSeed;
      uniform vec3 uSize; uniform vec4 uInfo; uniform float uSeed;
      #ifdef USE_INSTANCING
        attribute vec4 aInfo;
      #endif
      float hsv(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vSz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLoc = (position + vec3(.5, 0., .5)) * vSz; vInf = aInfo; vSeed = hsv(instanceMatrix[3].xz * .0137 + 3.1);
      #else
        vSz = uSize; vLoc = position + uSize * .5; vInf = uInfo; vSeed = uSeed;
      #endif
      vNl = normal;`);
    sh.fragmentShader = `varying vec3 vLoc; varying vec3 vSz; varying vec3 vNl; varying vec4 vInf; varying float vSeed;
      uniform float uOcc[5]; uniform vec3 uDist[5]; uniform vec3 uTemps[10]; uniform float uGlow;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float box1(float a, float b, float x, float w){ return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }
` + sh.fragmentShader
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if (abs(vInf.x - 1.) < .5) { roughnessFactor = .2; metalnessFactor = .85; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        int st = int(vInf.x + .5), di = int(vInf.y + .5);
        vec3 dcol = uDist[di];
        float hf = clamp(vLoc.y / max(vSz.y, 1.), 0., 1.);
        totalEmissiveRadiance += vec3(.011, .017, .03) * (.3 + hf); // 立面底色：深蓝灰，自下而上微亮
        if (vNl.y > .5) {
          // 楼顶：压暗到接近立面（半球光对朝上面的贡献太强，会让楼顶比立面亮一截）
          diffuseColor.rgb *= .3;
          // 楼顶细描边：一像素宽的城区色线，只留在 h≥44 的高楼上
          float de = min(min(vLoc.x, vSz.x - vLoc.x), min(vLoc.z, vSz.z - vLoc.z));
          float line = 1. - smoothstep(.6, 1.6, de / max(fwidth(de), 1e-4));
          totalEmissiveRadiance += dcol * (di == 3 ? .045 : .12) * line * step(44., vSz.y); // 市集区几乎不描边，避免像调试线框
        } else if (abs(vNl.y) < .5 && st != 2 && st != 4) {
          bool sx = abs(vNl.x) > .5;
          float along = sx ? vLoc.z : vLoc.x, faceW = sx ? vSz.z : vSz.x;
          float face = sx ? (vNl.x > 0. ? 0. : 1.) : (vNl.z > 0. ? 2. : 3.);
          float bayT = st == 1 ? 1.6 : 3.;
          float flH = st == 1 ? 3.8 : 3.2, g0 = st == 3 ? 0. : 1.4;
          float nb = max(1., floor(faceW / bayT + .5)), bay = faceW / nb;
          float nf = floor((vSz.y - g0 - .9) / flH);
          float gx = along / bay, gy = (vLoc.y - g0) / flH;
          vec2 cell = floor(vec2(gx, gy)), f = fract(vec2(gx, gy));
          float inside = step(0., gy) * step(cell.y, nf - 1.);
          vec4 R = st == 1 ? vec4(.09, .91, .22, .78) : vec4(.34, .66, .24, .8);
          bool shop = st == 3 && cell.y < .5;
          if (shop) R = vec4(.06, .94, .06, .62);
          float wx = fwidth(gx), wy = fwidth(gy);
          float m = box1(R.x, R.y, f.x, wx) * box1(R.z, R.w, f.y, wy);
          float area = (R.y - R.x) * (R.w - R.z);
          // 三级亮灭
          float occ = vInf.w >= 0. ? vInf.w : uOcc[di];
          float tier = hh(vec2(vSeed * 17.3, 1.7));
          float fr = tier < .1 ? 0. : (tier > .85 ? min(.9, occ * 2.2) : occ);
          float floorOn = step(hh(vec2(vSeed * 5.1, cell.y * 1.37 + 2.)), fr);
          if (shop) floorOn = step(hh(vec2(vSeed, 9.)), .7);
          float Lr = (st == 1 ? 3. : 2.) + floor(hh(vec2(vSeed + 1.3, cell.y)) * (st == 1 ? 6. : 4.));
          float P = Lr + 1. + floor(hh(vec2(vSeed + 2.7, cell.y)) * 3.);
          float idx = cell.x + face * 37. + floor(hh(vec2(vSeed + 3.9, cell.y)) * P);
          float run = floor(idx / P);
          float inRun = step(mod(idx, P), Lr - .5);
          float runOn = step(hh(vec2(run * .731 + vSeed * 13., cell.y + 4.)), .8);
          float hole = step(.1, hh(cell * vec2(1.31, 2.17) + face * 7. + vSeed * 31.));
          float on = floorOn * inRun * runOn * hole;
          float br = 1. + (hh(vec2(run + vSeed * 7., cell.y * 3.1)) - .5) * .18;
          // 窗内细节：吸顶灯（上亮下暗）+ 约 30% 拉了半截百叶
          float wy0 = clamp((f.y - R.z) / (R.w - R.z), 0., 1.);
          float blind = step(hh(cell * 3.7 + vSeed * 17. + face), .3);
          float inner = mix(.72, 1.04, wy0) * mix(1., mix(1., .4, step(.55, wy0)), blind);
          // LOD：窗格像素尺寸
          float cpx = min(1. / max(wx, 1e-4), 1. / max(wy, 1e-4));
          float sShape = smoothstep(1.5, 3., cpx), sCell = smoothstep(1., 1.5, cpx);
          float mask = mix(area, m, sShape);
          float onv = mix(fr * .42 * .88, on * br * mix(.88, inner, sShape), sCell);
          vec3 tint = mix(uTemps[di * 2 + int(vInf.z + .5)], dcol, .15);
          totalEmissiveRadiance += tint * uGlow * mask * onv * inside;
          diffuseColor.rgb *= 1. - m * sShape * .3 * inside;
          if (st == 1) totalEmissiveRadiance += vec3(.02, .034, .06) * hf * hf; // 幕墙：顶部渐亮（天光 + 城市光反射）
          // 楼冠灯带：h>44 的高楼顶部一圈细暖白灯带（像素宽恒定，低于泛光阈值）
          float top = vSz.y - vLoc.y;
          float crown = (1. - smoothstep(.5, 1.5, abs(top - 1.6) / max(fwidth(vLoc.y), 1e-4))) * step(44., vSz.y);
          totalEmissiveRadiance += mix(uTemps[di * 2], vec3(1.), .4) * .72 * crown;
        }
      }`);
  };
  return m;
}
/** 带窗立面的盒子（非实例化）：不参与静态合批，保持局部坐标 */
export function fbox(w, h, d, opts, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facade({ ...opts, size: [w, h, d] }));
  m.position.set(x, y + h / 2, z); m.userData.dynamic = true; return m;
}

/** 文字/标牌贴图 */
export function signTex(lines, { w = 1024, h = 256, bg = 'rgba(6,10,20,.92)', border = '#7fe3ff', font = '700 120px -apple-system,"PingFang SC",sans-serif', glow = 18, align = 'center' } = {}) {
  const [c, g] = canvas(w, h);
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  if (border) { g.strokeStyle = border; g.lineWidth = h * 0.04; g.shadowColor = border; g.shadowBlur = glow; g.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1); }
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((ln, i) => {
    const o = typeof ln === 'string' ? { text: ln } : ln;
    g.font = o.font || font; g.fillStyle = o.color || '#f2f5fb'; g.textAlign = o.align || align; g.textBaseline = 'middle';
    g.shadowColor = o.glow || o.color || '#ffffff'; g.shadowBlur = o.blur ?? glow;
    g.fillText(o.text, o.x ?? (align === 'center' ? w / 2 : h * .25), o.y ?? (h * (i + 1) / (L.length + 1)));
  });
  return tex(c);
}

/** 径向光斑（地面光池、灯笼、烟花粒子） */
let glowT;
export function glowTex() {
  if (glowT) return glowT;
  const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (glowT = tex(c, false));
}
/** 地面光池：加色混合的贴地圆片，模拟场所灯光洒在地面 */
export function lightPool(color, r, k = 0.9) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.15; m.renderOrder = 1; m.userData.dynamic = true; return m;
}

/** 静态合批：把组内（非 dynamic）网格按材质合并成一次绘制 */
export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map(), drop = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dynamic || Array.isArray(o.material)) return;
    for (let p = o.parent; p && p !== group; p = p.parent) if (p.userData.dynamic) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(g); drop.push(o);
  });
  for (const o of drop) o.parent.remove(o);
  for (const [mat, geos] of buckets) { const m = new THREE.Mesh(mergeGeometries(geos), mat); group.add(m); }
  return group;
}

/** 便捷构件 */
export function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); return m; }
export function cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 16) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y + h / 2, z); return m; }
export function edges(mesh, color, k = 2.2, opacity = 1) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 30), lineNeon(color, k, opacity)); l.position.copy(mesh.position); l.rotation.copy(mesh.rotation); l.scale.copy(mesh.scale); return l; }

/** 水面波纹法线贴图（多组正弦叠加的高度场求导，可平铺） */
export function rippleNormal(size = 256) {
  const [c, g] = canvas(size, size), img = g.createImageData(size, size), H = (x, y) => {
    let h = 0; for (const [kx, ky, a] of [[3, 1, 1], [1, 4, .7], [5, -2, .5], [-2, 7, .35], [9, 5, .2]]) h += a * Math.sin((kx * x + ky * y) / size * Math.PI * 2);
    return h; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), n = Math.hypot(dx, dy, 2), i = (y * size + x) * 4;
    img.data[i] = (-dx / n * .5 + .5) * 255; img.data[i + 1] = (-dy / n * .5 + .5) * 255; img.data[i + 2] = (2 / n * .5 + .5) * 255; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); const t = tex(c, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
