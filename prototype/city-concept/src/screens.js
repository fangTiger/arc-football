// 金融区 LED 屏（v7.1）：用几块真实尺度的媒体屏“替换”一部分窗灯，屏上只放中性的链上数据（USDC / EURC / 区块高度 / 计数 / 汇率）
// - 不放任何公司标志、品牌图形；数字与 HUD 一致（1,284 万、1.0821、2.4/分、#34,469,021）
// - 所有屏的文字画在一张 2048×1024 的 CanvasTexture 图集上（带 mipmap + 各向异性过滤），所有屏合成一个网格：1 次绘制
// - 着色器：近看时按 LED 像素量化采样 + 方形灯珠点阵，中景每 4 行 LED 一道扫描暗缝，远看自动退化成平滑贴图（不闪烁）；背面是深色屏体
// - 屏是不透明的，盖住的立面区域不再透出窗灯；亮度只比窗灯略高（深底 + 白 / 青 / 金字），泛光克制
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, tex } from './kit.js';
import { FIN_PARTS } from './cbd.js';

const AW = 2048, AH = 1024;
// 图集分区（像素，左上角为原点）；分区之间留 ≥16 像素间隙，避免 mipmap 串色
const R = { strip: [8, 0, 128, 1024], block: [160, 8, 1024, 744], fx: [1216, 320, 824, 392], mint: [1216, 8, 768, 288] };
const GOLD = '#e8b04a', CYAN = '#8fe3ff', WHITE = '#eef4ff', BG = '#050b16';
const SANS = '-apple-system,"PingFang SC",sans-serif', MONO = 'ui-monospace,Menlo,monospace';

function atlas() {
  const [c, g] = canvas(AW, AH);
  g.fillStyle = '#000'; g.fillRect(0, 0, AW, AH);
  const panel = ([x, y, w, h]) => { g.fillStyle = BG; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(143,227,255,.18)'; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, w - 12, h - 12); };
  const tri = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 1.1, y + r * .8); g.lineTo(x - r * 1.1, y + r * .8); g.fill(); }; // 实心上三角（字体里的 ▲ 在部分字体下像警告符号）
  const txt = (s, x, y, font, col, align = 'center', blur = 6) => { g.font = font; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.shadowColor = col; g.shadowBlur = blur; g.fillText(s, x, y); g.shadowBlur = 0; };
  // ① 竖条（9 × 72 米，滚动）：一屏正好是一个循环——USDC · 10 分钟流转 1,284 万
  { const [x, y, w] = R.strip; panel(R.strip);
    const cells = [['USDC', `700 38px ${MONO}`, CYAN], ['10', `700 70px ${MONO}`, WHITE], ['分', `600 84px ${SANS}`, WHITE], ['钟', `600 84px ${SANS}`, WHITE],
      ['流', `600 84px ${SANS}`, WHITE], ['转', `600 84px ${SANS}`, WHITE], ['1,284', `700 34px ${MONO}`, GOLD], ['万', `600 84px ${SANS}`, GOLD]];
    cells.forEach(([s, f, col], i) => { txt(s, x + w / 2, y + i * 128 + 64, f, col); g.fillStyle = 'rgba(143,227,255,.25)'; g.fillRect(x + 40, y + i * 128 + 126, w - 80, 2); });
    g.fillStyle = 'rgba(143,227,255,.5)'; g.fillRect(x + 10, y, 3, 1024); g.fillRect(x + w - 13, y, 3, 1024); }
  // ② 塔冠横屏（22 × 16 米）：最新区块高度 + 大额转账提示
  { const [x, y, w, h] = R.block; panel(R.block);
    txt('最新区块', x + 70, y + 120, `600 76px ${SANS}`, CYAN, 'left');
    g.fillStyle = CYAN; g.beginPath(); g.arc(x + w - 100, y + 120, 18, 0, 7); g.fill();
    txt('#34,469,021', x + w / 2, y + 330, `700 140px ${MONO}`, WHITE);
    g.fillStyle = 'rgba(143,227,255,.22)'; g.fillRect(x + 70, y + 470, w - 140, 4);
    txt('大额转账', x + 70, y + 600, `600 80px ${SANS}`, GOLD, 'left'); tri(x + 430, y + 600, 26, GOLD); txt('186,400 USDC', x + w - 70, y + 600, `600 64px ${MONO}`, 'rgba(238,244,255,.8)', 'right'); }
  // ③ 裙楼转角弧形屏（弧长约 24 米 × 高 11 米，包住转角 180°）：EURC/USDC 汇率 + 小走势线，内容居中（两端在侧面）
  { const [x, y, w, h] = R.fx; panel(R.fx);
    txt('EURC / USDC', x + w / 2 - 20, y + 62, `600 44px ${MONO}`, CYAN, 'right'); tri(x + w / 2 + 40, y + 62, 14, GOLD); txt('0.0004', x + w / 2 + 64, y + 62, `600 42px ${MONO}`, GOLD, 'left');
    txt('1.0821', x + w / 2, y + 190, `700 170px ${MONO}`, GOLD, 'center', 10);
    const pts = [.62, .55, .58, .47, .5, .41, .44, .36, .4, .3, .33, .24, .27, .2], X0 = x + 150, X1 = x + w - 150, Y0 = y + 290, Y1 = y + 360;
    g.strokeStyle = 'rgba(143,227,255,.18)'; g.lineWidth = 2; g.beginPath(); g.moveTo(X0, Y1); g.lineTo(X1, Y1); g.stroke();
    g.strokeStyle = CYAN; g.lineWidth = 7; g.lineJoin = 'round'; g.shadowColor = CYAN; g.shadowBlur = 8; g.beginPath();
    pts.forEach((v, i) => { const px = X0 + (X1 - X0) * i / (pts.length - 1), py = Y0 + (Y1 - Y0) * v * 1.4; i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); g.shadowBlur = 0; }
  // ④ 小横屏（16 × 6 米）：铸造速率
  { const [x, y, w, h] = R.mint; panel(R.mint);
    txt('USDC', x + 56, y + 70, `700 40px ${MONO}`, CYAN, 'left');
    txt('铸造', x + 56, y + 180, `600 88px ${SANS}`, WHITE, 'left'); txt('2.4', x + 300, y + 180, `700 116px ${MONO}`, GOLD, 'left'); txt('/分', x + 500, y + 184, `600 76px ${SANS}`, WHITE, 'left'); }
  const t = tex(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 16;
  return t;
}

/** 一块屏的几何：pts(u, v) → 世界坐标；segs 段（平面 1 段，弧面多段）；rect = 图集分区；led = [横向 LED 数, 纵向 LED 数, 亮度, 是否滚动] */
function screenGeo(pts, segs, rect, led) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) for (const v of [0, 1]) { const u = i / segs, p = pts(u, v); pos.push(p.x, p.y, p.z); uv.push(u, v); }
  for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); } // 从外面看逆时针 = 正面
  const g = new THREE.BufferGeometry(), n = pos.length / 3, [x, y, w, h] = rect;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.setAttribute('aRect', new THREE.Float32BufferAttribute(new Array(n).fill([x / AW, 1 - (y + h) / AH, w / AW, h / AH]).flat(), 4));
  g.setAttribute('aLed', new THREE.Float32BufferAttribute(new Array(n).fill(led).flat(), 4));
  return g;
}
/** 贴在楼面上的平面屏：P = 楼体记录，face = 'x' | 'z'（局部 +x / +z 面），c = 屏中心沿立面的偏移（米），y0 / W / H 屏底高度、宽、高 */
function faceScreen(P, face, c, y0, W, H, rect, led, sg = 1) {
  const cs = Math.cos(P.rot), sn = Math.sin(P.rot), ax = new THREE.Vector3(cs, 0, -sn), az = new THREE.Vector3(sn, 0, cs);
  const n = (face === 'x' ? ax : az).multiplyScalar(sg), half = face === 'x' ? P.w / 2 : P.d / 2, right = new THREE.Vector3(n.z, 0, -n.x); // 站在楼外看，右手方向
  const o = new THREE.Vector3(P.x, 0, P.z).addScaledVector(n, half + .35).addScaledVector(right, c);
  return screenGeo((u, v) => o.clone().addScaledVector(right, (u - .5) * W).setY(y0 + v * H), 1, rect, led);
}
/** 裙楼转角的弧形屏：半圆柱面包住转角（圆心在转角内侧 r 处，弧顶贴着转角外 0.4 米），两端以 45° 收进两侧立面，像把转角做成圆角后整面是屏 */
function cornerScreen(P, su, sv, r, span, y0, H, rect, led) {
  const cs = Math.cos(P.rot), sn = Math.sin(P.rot), ax = new THREE.Vector3(cs, 0, -sn), az = new THREE.Vector3(sn, 0, cs);
  const corner = new THREE.Vector3(P.x, 0, P.z).addScaledVector(ax, su * P.w / 2).addScaledVector(az, sv * P.d / 2);
  const dg = ax.clone().multiplyScalar(su).addScaledVector(az, sv).normalize(), rt = new THREE.Vector3(dg.z, 0, -dg.x);
  const ctr = corner.clone().addScaledVector(dg, -r); r += .4;
  return screenGeo((u, v) => { const a = (u - .5) * span; return ctr.clone().addScaledVector(dg, Math.cos(a) * r).addScaledVector(rt, Math.sin(a) * r).setY(y0 + v * H); }, 20, rect, led);
}
/** v8.1 转角屏：沿两个立面各包 a 米、在楼角折过去的屏（跨两个立面）。su / sv = ±1 选哪个楼角；从楼角的对角方向看，两翼各缩 cos45°，画面是连续的 */
function wrapScreen(P, su, sv, a, y0, H, rect, led) {
  const cs = Math.cos(P.rot), sn = Math.sin(P.rot), ax = new THREE.Vector3(cs, 0, -sn), az = new THREE.Vector3(sn, 0, cs), g = .35;
  const corner = new THREE.Vector3(P.x, 0, P.z).addScaledVector(ax, su * (P.w / 2 + g)).addScaledVector(az, sv * (P.d / 2 + g));
  // 站在楼角外看：左翼在 z 面上（沿 -ax*su 退 a 米），右翼在 x 面上（沿 -az*sv 退 a 米）；su*sv < 0 时左右互换，保证正面朝外、文字不镜像
  let L = ax.clone().multiplyScalar(-su * a), Rr = az.clone().multiplyScalar(-sv * a); if (su * sv < 0) [L, Rr] = [Rr, L];
  return screenGeo((u, v) => (u < .5 ? corner.clone().addScaledVector(L, 1 - u * 2) : corner.clone().addScaledVector(Rr, u * 2 - 1)).setY(y0 + v * H), 2, rect, led);
}
// 按坐标找宿主楼：只认 15 米以内的部件（低画质下楼群不同，找不到就不建这块屏，不会贴到别的楼上）
const near = (x, z, f = () => true) => { const b = FIN_PARTS.reduce((b, p) => (f(p) && (!b || Math.hypot(p.x - x, p.z - z) < Math.hypot(b.x - x, b.z - z)) ? p : b), null); return b && Math.hypot(b.x - x, b.z - z) < 15 ? b : null; };

/** 在金融区建 LED 屏；返回 { mesh, info, update } */
export function buildScreens(scene) {
  const geos = [], info = [];
  // ① 竖条：L 形写字楼（约 -785, -189，高 249 米）东立面，宽 9 米、高 72 米（18 层），离地 192–264 米（顶到楼顶女儿墙下；再往下会压到“金店”标签）
  const A = near(-785, -189, (p) => p.geo === 'L' && p.style === 1);
  // v8.1：加宽到 12 米、加高到 84 米。这一面朝东偏南约 12°，和默认总览镜头（从东南、方位约 43° 看过来）夹角约 33°，总览和 live 默认机位都看得到正面
  if (A && A.y + A.h > 266) { geos.push(faceScreen(A, 'x', 8, 180, 12, 84, R.strip, [48, 384, .24, 1])); info.push(['strip', A.x, A.z, '12×84 m']); }
  // ② 塔冠横屏：-566, -101 那栋塔的楼冠（v7 金融近景下方那块纯黑的盒子），朝镜头的一面，22 × 16 米，几乎占满整面
  const B = near(-566, -101, (p) => p.style === 5);
  // v8.1：塔冠四面都是屏（围成一圈）。朝镜头的 +x 面正对默认总览镜头（夹角约 3°），其余三面让 live 模式转到别的方位时也看得到内容
  if (B && B.d >= 23) { for (const [f, sg] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) geos.push(faceScreen(B, f, 0, B.y + 3.5, 22, 16, R.block, [160, 116, .2, 0], sg)); info.push(['block', B.x, B.z, '22×16 m × 4 面']); }
  // ③ 弧形屏：裙楼（-733, -333）朝东南的转角，半径 7.5 米的半圆柱（弧长约 24 米），离地 7–18 米
  const K = near(-733, -333, (p) => p.style === 6);
  if (K && K.h > 19) { geos.push(cornerScreen(K, 1, 1, 7.5, Math.PI, 7, 11, R.fx, [180, 86, .28, 0])); info.push(['fx-curve', K.x, K.z, 'r7.5 m × 180° × 11 m']); }
  // ④ 小横屏：细高塔（-725, -471，高 275 米）南立面 150 米高处，16 × 6 米（金融近景右侧、前排楼挡不到的高度）
  const M = near(-725, -471, (p) => p.geo === 'box' && p.style === 1 && p.h > 200);
  // v8.1：改成东南楼角的转角屏（两翼各 12 米、高 9 米，离地 232 米——原来的 150 米在金融近景里被前排塔楼挡住；跨东、南两个立面）。楼角的对角方向就是默认总览镜头的方向（夹角约 3°）
  if (M && M.w >= 17) { geos.push(wrapScreen(M, 1, 1, 12, 232, 9, R.mint, [96, 36, .26, 0])); info.push(['mint', M.x, M.z, '转角 2×12×9 m']); }

  const mat = new THREE.MeshBasicMaterial({ map: atlas(), side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aRect; attribute vec4 aLed; varying vec4 vRect; varying vec4 vLed; varying vec2 vQ; varying float vD;`).replace('#include <uv_vertex>', `#include <uv_vertex>
      vRect = aRect; vLed = aLed; vQ = uv;`).replace('#include <project_vertex>', `#include <project_vertex>
      vD = -mvPosition.z;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uT; varying vec4 vRect; varying vec4 vLed; varying vec2 vQ; varying float vD;`).replace('#include <map_fragment>', `
      {
        vec2 q = vQ; if (vLed.w > .5) q.y = fract(q.y - (uT - 12.5) * .03); // 竖条缓慢上滚（截图时刻 t=12.5 正好从 USDC 开始）
        vec2 nL = vLed.xy, lc = q * nL, fw = fwidth(vQ * nL);
        float res = 1. - smoothstep(.2, .45, max(fw.x, fw.y));        // 每颗 LED 占 ≥ 约 3 像素时才显出点阵
        vec2 qc = mix(q, (floor(lc) + .5) / nL, res);                 // 近看：按 LED 像素量化取色
        vec3 c = textureGrad(map, vRect.xy + qc * vRect.zw, dFdx(vQ) * vRect.zw, dFdy(vQ) * vRect.zw).rgb;
        vec2 f = abs(fract(lc) - .5);
        float dotm = 1. - smoothstep(.3, .44, max(f.x, f.y));          // 像素点阵（方形灯珠 + 黑色间隙）
        float sy = q.y * nL.y * .25, sres = 1. - smoothstep(.25, .5, fwidth(vQ.y * nL.y * .25));
        float scan = 1. - .22 * sres * smoothstep(.3, .5, abs(fract(sy) - .5)); // 扫描线：每 4 行 LED 一道暗缝（比像素点阵粗，中景就能看出是 LED 屏）
        float band = 1. - .06 * smoothstep(.0, .2, abs(fract(q.y * .5 - uT * .2) - .5) - .3); // 一条很淡的刷新带
        c *= mix(1., dotm * 1.3, res) * scan * band * vLed.z;
        // v8.1：远看（总览约 2.5 公里）时屏上的字小于一个像素，深色底会把整块屏平均成暗块。远处给底色加一层冷色面光、内容提亮 1.6 倍，
        // 让屏读成“亮着内容的屏”。屏仍是不透明地盖住那片窗，不和窗光叠加
        float far = smoothstep(500., 1600., vD);
        c = c * (1. + .6 * far) + vec3(.035, .06, .1) * far;
        diffuseColor.rgb = gl_FrontFacing ? c : vec3(.012, .014, .02); // 背面：深色屏体
      }`);
  };
  if (!geos.length) return { mesh: null, info, update() {} };
  const mesh = new THREE.Mesh(mergeGeometries(geos), mat); mesh.name = 'ledScreens';
  scene.add(mesh);
  return { mesh, info, update: (t) => { uT.value = t; } };
}
const uT = { value: 0 };
