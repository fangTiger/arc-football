// 造币厂 mint 室内场景（场所精细化第一个样板，设计见 docs/plans/2026-12-05-city-venues-detail-design.md §3.2）
// 钱从哪里来、到哪里去：
// - 铸造：冲压机落下，飞出一串新币，硬币数 = ⌈log10(金额)⌉×2（上限 20），沿“跨链桥 / 金库 / 其他”传送带出厂；
// - 销毁：硬币从墙洞沿传送带进来，爬上斜坡掉进熔炉，冒一股蓝焰，火焰高度按 log10(金额)；
// - 中间是指针式“净发行表”（本班次铸造 − 销毁，可正可负），左边班次黑板，每 10 分钟换班、汽笛；
// - 工人小人复用球员的人形骨骼（同一套关节层级 + 项目 src/render/pose.js 的步态），换成工装、反光背心、安全帽；
// - 旁边一个 EURC 小炉子。
// 画面数字全是示意数据。时间轴是确定性的：同一个 τ（进场后秒数）永远是同一帧，截图和录像可复现。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { computePose } from '/app/render/pose.js';

// ---------- 尺寸（米）：厂房 60 × 46 × 17，原点在地面中心，后墙 z = -22 ----------
const HW = 30, BACK = -22, FRONT = 24, ROOF = 17;
const BELT_Y = 1.0, BELT_V = 2.4;                 // 传送带面高度、带速
const PRESS = new THREE.Vector3(-13, 0, -4.5);    // 冲压机
const FURN = new THREE.Vector3(13.2, 0, -8);      // 熔炉（坩埚式，炉口高 5.6 米）
const EURC = new THREE.Vector3(21, 0, -2.5);      // EURC 小炉子
const HOLES = { bridge: -8, vault: -1.5, other: 4.5 }; // 后墙三个墙洞的 x
const CROSS = { z: -.8, x0: -9.6, x1: 5.6 };      // 主传送带（沿 +x 走）
const LIP = new THREE.Vector3(FURN.x - 2.75, 5.95, FURN.z + .4); // 斜坡传送带顶端（坩埚边）
const CHUTE = [new THREE.Vector3(PRESS.x + 1.8, 2.5, PRESS.z + 2.9), new THREE.Vector3(PRESS.x + 3.5, BELT_Y + .06, CROSS.z)]; // 冲压机出币槽：上口、落到主传送带的位置
// 原因（= 传送带去向）：[中文, 英文, 颜色, { 铸造原因, 销毁原因 }]
// 铸造：CCTP MintAndWithdraw → 跨链入城；GatewayMinter AttestationUsed → 金库调拨
// 销毁：CCTP DepositForBurn → 跨链出城；GatewayWallet GatewayBurned → 金库转出
const REASON = { bridge: ['跨链桥', 'BRIDGE', '#4aa8ff', { mint: '跨链入城', burn: '跨链出城' }], vault: ['金库', 'VAULT', '#e8b04a', { mint: '金库调拨', burn: '金库转出' }], other: ['其他', 'OTHER', '#9aa3ad', { mint: '其他', burn: '其他' }] };
const SHIFT_LEN = 600;                            // 班次 10 分钟

/** 确定性时间轴（τ = 进场后秒数）。负数是预演：开场时传送带上已经有在路上的硬币 */
export const TIMELINE = [
  { t: -14, kind: 'burn', amount: 12500, reason: 'other', quiet: true },
  { t: -9, kind: 'mint', amount: 42000, reason: 'vault', quiet: true },
  { t: -4.5, kind: 'mint', amount: 9800, reason: 'other', quiet: true },
  { t: 2.0, kind: 'mint', amount: 250000, reason: 'bridge', to: '0x7a3f…c41e', minter: '未知铸造方 #2', tx: '0x9c1e…7b20', block: 34469388 },
  { t: 7.2, kind: 'burn', amount: 180000, reason: 'vault', from: '0x51d0…a9f3', tx: '0x3b8a…e612', block: 34469397 },
  { t: 11.0, kind: 'shift' },
];
export const EVENT_AT = { mint: 2.0, burn: 7.2, shift: 11.0 };
/** 硬币数 = ⌈log10(金额)⌉×2，上限 20 */
export const coinCount = (a) => Math.min(20, Math.ceil(Math.log10(Math.max(10, a))) * 2);
/** 火焰高度（米）按 log10(金额) */
export const flameHeight = (a) => 1.15 * Math.log10(Math.max(10, a));

// ---------- 小工具 ----------
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function cvs(w, h, draw, srgb = true, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); }
  t.userData.redraw = (fn) => { fn(g, w, h); t.needsUpdate = true; }; return t;
}
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const sgn = (n) => (n >= 0 ? '+' : '−') + fmt(Math.abs(n));
const STD = (o) => new THREE.MeshStandardMaterial(o);
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m; }
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// ---------- 贴图（全部程序生成，没有外部素材） ----------
function concrete() { // 16 米一块：水泥地、伸缩缝、油渍、磨损，粗糙度贴图里湿的地方更光滑
  const r = rng(11), blot = [];
  for (let i = 0; i < 90; i++) blot.push([r() * 1024, r() * 1024, 20 + r() * 160, r()]);
  const map = cvs(1024, 1024, (g, w, h) => {
    g.fillStyle = '#6d6b66'; g.fillRect(0, 0, w, h);
    for (const [x, y, s, k] of blot) { const gr = g.createRadialGradient(x, y, 0, x, y, s); const a = k < .5 ? `rgba(30,28,25,${.05 + k * .22})` : `rgba(150,146,138,${(k - .5) * .14})`; gr.addColorStop(0, a); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2); }
    const id = g.getImageData(0, 0, w, h), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - .5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(id, 0, 0);
    g.strokeStyle = 'rgba(20,18,16,.55)'; g.lineWidth = 3; for (const p of [0, 512]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
    g.strokeStyle = 'rgba(25,22,20,.35)'; g.lineWidth = 1.2; for (let i = 0; i < 14; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - .5) * 40; y += (r() - .3) * 30; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 10; i++) { const x = r() * w, y = r() * h, s = 30 + r() * 80; g.fillStyle = `rgba(12,10,8,${.18 + r() * .2})`; g.beginPath(); g.ellipse(x, y, s, s * (.4 + r() * .5), r() * 3, 0, 7); g.fill(); }
  }, true, [60 / 16, 46 / 16]);
  const rough = cvs(512, 512, (g, w, h) => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h); const r2 = rng(5); for (let i = 0; i < 26; i++) { const x = r2() * w, y = r2() * h, s = 30 + r2() * 110; const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, 'rgba(40,40,40,.75)'); gr.addColorStop(1, 'rgba(40,40,40,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s); } }, false, [60 / 16, 46 / 16]);
  return { map, rough };
}
function brick() {
  const r = rng(3);
  return cvs(1024, 512, (g, w, h) => {
    g.fillStyle = '#231d1a'; g.fillRect(0, 0, w, h); const bw = 64, bh = 24;
    for (let y = 0, row = 0; y < h; y += bh, row++) for (let x = -(row % 2) * bw / 2; x < w; x += bw) { const k = .7 + r() * .45; g.fillStyle = `rgb(${88 * k | 0},${50 * k | 0},${38 * k | 0})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4); }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.15)'); gr.addColorStop(.75, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${r() * .18})`; g.fillRect(r() * w, r() * h * .3, 4 + r() * 10, 60 + r() * 200); } // 雨痕水渍
  }, true, [60 / 16, 1]);
}
function corrugated() {
  return cvs(256, 256, (g, w, h) => { for (let x = 0; x < w; x++) { const v = 52 + 22 * Math.sin(x / w * Math.PI * 16); g.fillStyle = `rgb(${v * .78 | 0},${v * .86 | 0},${v | 0})`; g.fillRect(x, 0, 1, h); } const r = rng(9); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(70,40,20,${r() * .15})`; g.fillRect(r() * w, r() * h, 3, 20 + r() * 80); } }, true, [24, 1]);
}
function hazard() { return cvs(256, 64, (g, w, h) => { g.fillStyle = '#16140f'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6a21e'; for (let x = -h; x < w + h; x += 48) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 24, h); g.lineTo(x + 24 + h, 0); g.lineTo(x + h, 0); g.fill(); } }, true, [4, 1]); }
function coinFace() { // 中性图案：同心环 + 一圈点 + “USDC”字样，没有任何机构标志
  return cvs(256, 256, (g) => {
    const gr = g.createRadialGradient(110, 100, 10, 128, 128, 128); gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(.7, '#c5ccd4'); gr.addColorStop(1, '#8d97a2'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(70,80,95,.7)'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke();
    g.fillStyle = 'rgba(70,80,95,.65)'; for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; g.beginPath(); g.arc(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102, 2.4, 0, 7); g.fill(); }
    g.fillStyle = '#3d4a5c'; g.font = '800 58px "Helvetica Neue",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('USDC', 128, 132);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText('USDC', 126, 129);
  });
}
function milled() { return cvs(256, 16, (g, w, h) => { for (let x = 0; x < w; x += 4) { g.fillStyle = x % 8 ? '#9aa4ae' : '#5d6670'; g.fillRect(x, 0, 4, h); } }, true, [6, 1]); }
function beltTex() { return cvs(64, 256, (g, w, h) => { g.fillStyle = '#1c1d1f'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { g.fillStyle = '#2b2c2f'; g.fillRect(0, y, w, 5); } }, true, [1, 8]); }
const CN = '-apple-system,"PingFang SC","Hiragino Sans GB",sans-serif';
/** 净发行表盘：左红（回收）右绿（发行），±200 万满刻度，背光 */
function dialFace() {
  return cvs(1024, 1024, (g) => {
    const c = 512; g.fillStyle = '#efe6d2'; g.beginPath(); g.arc(c, c, 500, 0, 7); g.fill();
    const gr = g.createRadialGradient(c, c, 200, c, c, 500); gr.addColorStop(0, 'rgba(255,248,230,0)'); gr.addColorStop(1, 'rgba(90,70,40,.35)'); g.fillStyle = gr; g.beginPath(); g.arc(c, c, 500, 0, 7); g.fill();
    const A0 = -Math.PI / 2 - 2.36, A1 = -Math.PI / 2 + 2.36, R = 400;
    g.lineWidth = 44; g.strokeStyle = 'rgba(200,60,50,.85)'; g.beginPath(); g.arc(c, c, R, A0, -Math.PI / 2 - .02); g.stroke();
    g.strokeStyle = 'rgba(40,150,80,.85)'; g.beginPath(); g.arc(c, c, R, -Math.PI / 2 + .02, A1); g.stroke();
    g.strokeStyle = '#1b1712'; g.fillStyle = '#1b1712'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = -20; i <= 20; i++) { const a = -Math.PI / 2 + i / 20 * 2.36, l = i % 5 ? 26 : 56; g.lineWidth = i % 5 ? 4 : 9; g.beginPath(); g.moveTo(c + Math.cos(a) * (R - 30), c + Math.sin(a) * (R - 30)); g.lineTo(c + Math.cos(a) * (R - 30 - l), c + Math.sin(a) * (R - 30 - l)); g.stroke(); }
    g.font = `700 54px "Helvetica Neue",Arial`; [[-20, '−200万'], [-10, '−100万'], [0, '0'], [10, '+100万'], [20, '+200万']].forEach(([i, s]) => { const a = -Math.PI / 2 + i / 20 * 2.36; g.font = `700 ${i ? 40 : 60}px ${CN}`; g.fillText(s, c + Math.cos(a) * 270, c + Math.sin(a) * 270); });
    g.font = `800 66px ${CN}`; g.fillText('净发行', c, c + 170); g.font = `600 34px ${CN}`; g.fillStyle = '#5b5143'; g.fillText('本班次 · USDC', c, c + 232);
    g.fillStyle = 'rgba(200,60,50,.95)'; g.font = `700 40px ${CN}`; g.fillText('回收', c - 300, c + 330); g.fillStyle = 'rgba(40,150,80,.95)'; g.fillText('发行', c + 300, c + 330);
  });
}
/** 读数牌：七段风格的数字（班次净发行） */
function readout(tex, net) { tex.userData.redraw((g, w, h) => { g.fillStyle = '#0b0d0c'; g.fillRect(0, 0, w, h); g.font = `700 92px "SF Mono",Menlo,monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = net >= 0 ? '#59f08f' : '#ff6b5e'; g.shadowColor = g.fillStyle; g.shadowBlur = 18; g.fillText(sgn(net), w / 2, h / 2 + 4); }); }
/** 班次黑板：粉笔字 */
function drawBoard(g, w, h, s) {
  g.fillStyle = '#1d2a24'; g.fillRect(0, 0, w, h);
  const r = rng(s.no); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(220,230,220,${r() * .05})`; g.fillRect(r() * w, r() * h, 20 + r() * 120, 2 + r() * 8); } // 擦过的粉笔灰
  g.fillStyle = 'rgba(240,244,236,.92)'; g.textBaseline = 'top'; g.font = `700 64px ${CN}`; g.fillText(`第 ${s.no} 班`, 50, 40);
  g.font = `500 40px ${CN}`; g.fillStyle = 'rgba(236,240,232,.75)'; g.fillText(s.span, 330, 58);
  g.strokeStyle = 'rgba(240,244,236,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(50, 128); g.lineTo(w - 50, 132); g.stroke();
  const row = (y, k, v, c) => { g.font = `600 46px ${CN}`; g.fillStyle = 'rgba(236,240,232,.85)'; g.fillText(k, 60, y); g.font = `700 54px ${CN}`; g.fillStyle = c; g.fillText(v, 330, y - 4); };
  row(160, '铸造', `${s.mintN} 笔  ${fmt(s.mint)}`, 'rgba(250,250,240,.95)');
  row(240, '销毁', `${s.burnN} 笔  ${fmt(s.burn)}`, 'rgba(250,250,240,.95)');
  row(320, '净发行', sgn(s.mint - s.burn), s.mint >= s.burn ? 'rgba(150,240,170,.95)' : 'rgba(255,160,150,.95)');
  g.font = `500 34px ${CN}`; g.fillStyle = 'rgba(236,240,232,.6)'; g.fillText(s.note, 60, 412);
  // 正字记次（每 5 笔一个“正”）
  g.font = `600 44px ${CN}`; g.fillStyle = 'rgba(240,244,236,.7)'; g.fillText('正'.repeat(Math.min(9, Math.floor(s.mintN / 5))), w - 470, 170);
}
/** 墙洞上方的灯箱 */
function holeSign(k) { const [zh, en, col] = REASON[k]; return cvs(512, 160, (g, w, h) => { g.fillStyle = '#0c0f14'; g.fillRect(0, 0, w, h); g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = col; g.font = `800 76px ${CN}`; g.textBaseline = 'middle'; g.fillText('⇄ ' + zh, 34, 66); g.font = `600 30px "Helvetica Neue",Arial`; g.fillStyle = 'rgba(230,236,244,.8)'; g.fillText(en, 40, 124); }); }
/** LED 走字条：大额铸销 */
function ledTex() { return cvs(2048, 96, () => {}, true); }
function drawLed(tex, items) { tex.userData.redraw((g, w, h) => { g.fillStyle = '#050607'; g.fillRect(0, 0, w, h); g.font = `700 60px ${CN}`; g.textBaseline = 'middle'; let x = 30; for (const [s, c] of items) { g.fillStyle = c; g.fillText(s, x, h / 2 + 3); x += g.measureText(s).width + 90; } }); }

// ---------- 着色器 ----------
const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vn(p); p *= 2.03; a *= .5; } return s; }`;
/** 火焰：开口圆柱 + 加色混合；uC0 根部（近白）、uC1 中段、uK 亮度 */
function flameMat(c0, c1) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uK: { value: 0 }, uC0: { value: new THREE.Color(c0) }, uC1: { value: new THREE.Color(c1) } },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uK; uniform vec3 uC0, uC1; varying vec2 vUv; varying vec3 vN, vV; ${NOISE}
      void main(){ float y = vUv.y, n = fbm(vec2(vUv.x * 6., y * 2.2 - uT * 2.6)), n2 = fbm(vec2(vUv.x * 11. + 3., y * 4. - uT * 4.1));
        float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.), .8);
        float body = smoothstep(1., .15 + .5 * n, y + .25 * n2) * smoothstep(0., .06, y);
        vec3 c = mix(uC0, uC1, smoothstep(0., .55, y + .2 * n)) * (1. + 1.5 * (1. - smoothstep(0., .25, y)));
        gl_FragColor = vec4(c * body * edge * uK * (.6 + .8 * n2), 1.); }` });
}
/** 熔液表面：橙红缓慢翻涌 */
function moltenMat(k = 1) {
  return new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: k } }, vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uT, uK; varying vec2 vP; ${NOISE} void main(){ float n = fbm(vP * 1.6 + vec2(uT * .15, -uT * .1)), crust = smoothstep(.55, .75, fbm(vP * 3. - uT * .05));
      vec3 c = mix(vec3(1.6, .55, .12), vec3(2.6, 1.5, .5), n) * (1. - .75 * crust); gl_FragColor = vec4(c * uK, 1.); }` });
}
/** 点粒子：火花（加色）和蒸汽（普通混合）共用；aA = 透明度/亮度，aS = 尺寸（米） */
function pointsMat(kind) {
  const spark = kind === 'spark';
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: spark ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 800 }, uC: { value: new THREE.Color(spark ? '#ffd9a0' : '#b3a593') } },
    vertexShader: `attribute float aA, aS; varying float vA, vS; uniform float uScale; void main(){ vA = aA; vS = aS; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = max(1.5, aS * uScale / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: spark
      ? `uniform vec3 uC; varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (vA <= 0.) discard; vec3 c = mix(vec3(2.4, .7, .15), vec3(3.2, 2.6, 1.6), vA); gl_FragColor = vec4(c * vA * exp(-r * r * 5.), 1.); }`
      : `uniform vec3 uC; varying float vA, vS; ${NOISE} void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; if (vA <= 0.) discard; float n = fbm(q * 4. + vS * 7.);
          gl_FragColor = vec4(uC, vA * (1. - smoothstep(.2, 1., r + .35 * n)) * .7); }` });
}
/** 高天车灯下的光锥（很淡的体积感） */
function coneMat() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: .05 } },
    vertexShader: `varying float vY; varying vec3 vN, vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uK; varying float vY; varying vec3 vN, vV; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.); gl_FragColor = vec4(vec3(1., .62, .3) * uK * e * pow(vY, 1.6), 1.); }` });
}

// ---------- 厂房：墙、地、屋架、天车、灯、杂物 ----------
/** 竖直墙面：一块平面，UV 按世界坐标（米 / su, 米 / sv）铺，贴图不拉伸；n = 朝向（'+z' | '-z' | '+x' | '-x'） */
function wallPlane(a0, a1, y0, y1, c, n, mat, su = 16, sv = 7) {
  const g = new THREE.PlaneGeometry(a1 - a0, y1 - y0), uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + (a0 + a1) / 2) / su, (p.getY(i) + (y0 + y1) / 2) / sv);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
  const mid = (a0 + a1) / 2, my = (y0 + y1) / 2;
  if (n === '+z') m.position.set(mid, my, c); if (n === '-z') { m.position.set(mid, my, c); m.rotation.y = Math.PI; }
  if (n === '+x') { m.position.set(c, my, mid); m.rotation.y = Math.PI / 2; } if (n === '-x') { m.position.set(c, my, mid); m.rotation.y = -Math.PI / 2; }
  return m;
}
function inst(geo, mat, list, cast = true) { // list: [x, y, z, ry, sx, sy, sz, color?]
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach((L, i) => { o.position.set(L[0], L[1], L[2]); o.rotation.set(0, L[3] || 0, 0); o.scale.set(L[4] ?? 1, L[5] ?? 1, L[6] ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (L[7]) m.setColorAt(i, c.set(L[7])); });
  m.castShadow = cast; m.receiveShadow = true; return m;
}
function buildHall(scene) {
  const R = {};
  const { map, rough } = concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, FRONT - BACK).rotateX(-Math.PI / 2).translate(0, 0, (FRONT + BACK) / 2), STD({ map, roughnessMap: rough, roughness: .92, metalness: .05, envMapIntensity: .6 }));
  floor.receiveShadow = true; scene.add(floor);
  const B = brick(); B.repeat.set(1, 1); const brickM = STD({ map: B, roughness: .95 });
  const corr = corrugated(); corr.repeat.set(1, 1); const corrM = STD({ map: corr, roughness: .62, metalness: .45 });
  const winTex = cvs(512, 128, (g, w, h) => { g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h); const r = rng(4); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${170 + r() * 60 | 0},90,${r() * .5})`; g.fillRect(r() * w, h * .55 + r() * h * .4, 2 + r() * 4, 2); } g.fillStyle = '#15181c'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 6, h); g.fillRect(0, 0, w, 6); g.fillRect(0, h / 2 - 3, w, 6); g.fillRect(0, h - 6, w, 6); });
  const winM = new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: winTex, emissive: new THREE.Color('#ffffff').multiplyScalar(.25), roughness: .2, metalness: .3 }); // 高窗：外面是城市夜色（远处零星窗灯）
  const walls = new THREE.Group();
  // 后墙（三个墙洞 3.4 × 3.2 米）
  const hx = Object.values(HOLES), hw = 1.7, hh = 3.2;
  let x0 = -HW; for (const x of hx) { walls.add(wallPlane(x0, x - hw, 0, 7, BACK, '+z', brickM, 16, 8)); walls.add(wallPlane(x - hw, x + hw, hh, 7, BACK, '+z', brickM, 16, 8)); x0 = x + hw; }
  walls.add(wallPlane(x0, HW, 0, 7, BACK, '+z', brickM, 16, 8));
  for (const [c, n, L] of [[BACK, '+z', HW], [-HW, '+x', null], [HW, '-x', null], [FRONT, '-z', HW]]) {
    const a0 = L ? -HW : BACK, a1 = L ? HW : FRONT, cc = n === '-z' ? FRONT : c;
    if (n !== '+z') walls.add(wallPlane(a0, a1, 0, 7, cc, n, brickM, 16, 8));
    walls.add(wallPlane(a0, a1, 7, 11.4, cc, n, corrM, 2.5, 4.4));
    walls.add(wallPlane(a0, a1, 11.4, 14, cc, n, winM, 8, 2.6));
    walls.add(wallPlane(a0, a1, 14, ROOF, cc, n, corrM, 2.5, 3));
  }
  // 墙洞里：深色通道 + 透明门帘条
  const tunnelM = STD({ color: '#0a0a0b', roughness: 1 });
  for (const x of hx) { const t = mesh(BOX(3.4, 3.2, 4), tunnelM, x, 1.6, BACK - 2.1, false); t.material = tunnelM; walls.add(t); }
  scene.add(walls);
  const roofM = STD({ color: '#141518', roughness: .8, metalness: .4 });
  scene.add(mesh(new THREE.PlaneGeometry(2 * HW, FRONT - BACK).rotateX(Math.PI / 2).translate(0, ROOF, (FRONT + BACK) / 2), roofM, 0, 0, 0, false));
  // 钢柱 + 屋架（桁架实例化）
  const steelPaint = STD({ color: '#2f3944', roughness: .55, metalness: .5 });
  const cols = []; for (let z = BACK + .6; z <= FRONT; z += 7.5) { cols.push([-HW + .45, 8, z], [HW - .45, 8, z]); }
  for (const x of [-22.5, -15, -4.85, 1.5, 9, 15, 22.5]) cols.push([x, 8, BACK + .45]); // 后墙立柱避开三个墙洞和标牌
  scene.add(inst(BOX(.7, 16, .7), steelPaint, cols));
  const tg = []; tg.push(BOX(60, .35, .3).translate(0, 14.6, 0), BOX(60, .35, .3).translate(0, 16.6, 0));
  for (let x = -27; x <= 27; x += 3) { tg.push(BOX(.18, 2, .18).translate(x, 15.6, 0)); const d = BOX(.14, 3.6, .14); d.rotateZ((x / 3) % 2 ? .98 : -.98); d.translate(x + 1.5, 15.6, 0); tg.push(d); }
  const truss = mergeGeometries(tg); scene.add(inst(truss, steelPaint, [-18, -10.5, -3, 4.5, 12, 19.5].map((z) => [0, 0, z]), false));
  // 天车（黄色桥架、小车、吊钩）
  const yellow = STD({ color: '#c99418', roughness: .5, metalness: .35 });
  const crane = new THREE.Group(); crane.add(mesh(BOX(58.4, 1.1, .9), yellow, 0, 12.8, 2), mesh(BOX(1.4, .9, 3.2), yellow, -28.6, 12.8, 2), mesh(BOX(1.4, .9, 3.2), yellow, 28.6, 12.8, 2), mesh(BOX(2.4, 1.2, 2.2), steelPaint, -4, 13.9, 2));
  crane.position.set(0, 1.2, -17); // 天车停在后跨（不挡总览镜头），吊钩挂在两台机器之间
  const darkSteel = STD({ color: '#24272b', roughness: .45, metalness: .8 });
  for (const dz of [-.3, .3]) crane.add(mesh(new THREE.CylinderGeometry(.03, .03, 7.4), darkSteel, -4, 9.6, 2 + dz, false));
  crane.add(mesh(BOX(.9, 1.1, .7), yellow, -4, 5.6, 2), mesh(new THREE.TorusGeometry(.42, .1, 8, 18, Math.PI * 1.4), darkSteel, -4, 4.6, 2));
  scene.add(crane, mesh(BOX(.4, .5, 46), darkSteel, -28.8, 12.1, 1, false), mesh(BOX(.4, .5, 46), darkSteel, 28.8, 12.1, 1, false));
  // 高天车灯：灯罩 + 发光灯面 + 很淡的光锥；6 盏真实点光源负责照明
  const lamps = []; for (const z of [-12, -1, 10]) for (const x of [-22, -11, 0, 11, 22]) lamps.push([x, 13.9, z]);
  scene.add(inst(new THREE.CylinderGeometry(.32, .85, .8, 20, 1, true), darkSteel, lamps, false));
  scene.add(inst(new THREE.CircleGeometry(.78, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb46a').multiplyScalar(6) }), lamps.map((l) => [l[0], l[1] - .38, l[2]]), false));
    const sod = '#ffa652';
  for (const z of [-10, 8]) for (const x of [-18, 0, 18]) { const L = new THREE.PointLight(sod, 170, 46, 2); L.position.set(x, 13.2, z); scene.add(L); }
  const key = new THREE.SpotLight('#ffb36b', 450, 60, 1.05, .75, 2); key.position.set(-2, 16.4, 8); key.target.position.set(0, 0, -6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .03; key.shadow.camera.near = 4; key.shadow.camera.far = 40; scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight('#3a4a68', '#1c140d', .15));
  // 地面标线：黄色人行通道 + 冲压机周围的警示斑马线
  const lineM = STD({ color: '#b9891c', roughness: .75, polygonOffset: true, polygonOffsetFactor: -2 });
  const lg = []; for (const z of [3.4, 4.4]) lg.push(new THREE.PlaneGeometry(56, .14).rotateX(-Math.PI / 2).translate(0, .012, z));
  for (const x of [-27.5, 27.5]) lg.push(new THREE.PlaneGeometry(.14, 40).rotateX(-Math.PI / 2).translate(x, .012, 1));
  scene.add(mesh(mergeGeometries(lg), lineM, 0, 0, 0, false));
  const hz = hazard(), hzM = STD({ map: hz, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }), hg = [];
  for (const [w, d, x, z, r] of [[10, .5, PRESS.x, PRESS.z + 4, 0], [10, .5, PRESS.x, PRESS.z - 4, 0], [8.5, .5, PRESS.x - 5, PRESS.z, Math.PI / 2], [8.5, .5, PRESS.x + 5, PRESS.z, Math.PI / 2],
    [9, .5, FURN.x, FURN.z + 4.6, 0], [9, .5, FURN.x - 4.5, FURN.z, Math.PI / 2]]) hg.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(r).translate(x, .013, z));
  scene.add(mesh(mergeGeometries(hg), hzM, 0, 0, 0, false));
  // 杂物：木箱、钱袋托盘、气瓶、护栏立柱、工具柜
  const crateM = STD({ color: '#ffffff', roughness: .85 }), r = rng(21), crates = [];
  for (let i = 0; i < 16; i++) { const s = .9 + r() * .7, side = i < 8 ? -1 : 1, z = -18 + (i % 8) * 2.1 + r(); crates.push([side * (26.6 - r() * 1.2), s / 2 + (i % 3 === 0 ? s : 0), z, r() * .3, s, s, s, ['#5d4630', '#4a3a2a', '#394047', '#5a4a33'][i % 4]]); }
  for (let i = 0; i < 6; i++) crates.push([-6 + i * 1.3 - 14, .55, 15 + (i % 2) * 1.2, 0, 1.2, 1.1, 1.2, '#41505a']);
  scene.add(inst(BOX(1, 1, 1), crateM, crates));
  const bagM = STD({ color: '#8a7656', roughness: .95 }), bags = [];
  for (let p = 0; p < 3; p++) for (let i = 0; i < 9; i++) bags.push([-25 + p * 3.2 + (i % 3) * .75, .55 + Math.floor(i / 3) * .05 + (i % 2) * .1, -13 + Math.floor(i / 3) * .75, r() * 3, .5, .42, .5]);
  scene.add(inst(new THREE.SphereGeometry(1, 12, 8), bagM, bags));
  scene.add(inst(BOX(2.6, .18, 2.6), STD({ color: '#5a4630', roughness: .9 }), [[-24.2, .09, -12.25], [-21, .09, -12.25], [-17.8, .09, -12.25]]));
  const cylM = STD({ color: '#ffffff', roughness: .4, metalness: .5 }), gas = [];
  for (let i = 0; i < 7; i++) gas.push([27.6 - (i % 2) * .5, .8, 10 + i * .55, 0, 1, 1, 1, ['#2c5e3a', '#7b1f1f', '#2b3c66'][i % 3]]);
  scene.add(inst(new THREE.CylinderGeometry(.22, .22, 1.6, 12), cylM, gas));
  const posts = []; for (let i = 0; i < 9; i++) posts.push([-11 + i * 2.75, .55, 2.2]);
  scene.add(inst(new THREE.CylinderGeometry(.09, .09, 1.1, 8), yellow, posts));
  scene.add(mesh(BOX(22, .08, .08), yellow, 0, 1.0, 2.2), mesh(BOX(22, .08, .08), yellow, 0, .55, 2.2));
  // 工作台 + 砂轮（火花源）
  const bench = new THREE.Group(); bench.add(mesh(BOX(1.2, .9, 3.2), STD({ color: '#3a3f44', roughness: .6, metalness: .5 }), -26.8, .45, 6), mesh(new THREE.CylinderGeometry(.28, .28, .1, 20).rotateX(Math.PI / 2), darkSteel, -26.5, 1.25, 5.2), mesh(BOX(.5, .35, .4), STD({ color: '#6b1d1d', roughness: .5 }), -26.5, 1.05, 5.5), mesh(BOX(1, 1.8, .6), STD({ color: '#7a2020', roughness: .5, metalness: .3 }), -26.9, .9, 8.4));
  scene.add(bench); R.grinder = new THREE.Vector3(-26.2, 1.25, 5.2);
  // 管道：沿后墙一排保温管，接到熔炉排烟罩
  const pipeM = STD({ color: '#a7adb3', roughness: .45, metalness: .8 }), redM = STD({ color: '#7d1c17', roughness: .5, metalness: .3 });
  const tube = (pts, r, m) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0), 64, r, 10), m, 0, 0, 0, false);
  scene.add(tube([[-29, 15.2, -21.2], [-4, 15.2, -21.2], [10, 15.2, -21.2], [14, 15.2, -18], [15, 15.2, -12]], .32, pipeM));
  scene.add(tube([[-29, 9.4, -21.3], [29, 9.4, -21.3]], .14, redM), tube([[5.5, 9.4, -21.3], [5.5, 12.3, -21.2]], .12, pipeM)); // 汽笛的供汽立管（接在红色蒸汽管上）
  R.whistle = mesh(new THREE.CylinderGeometry(.16, .22, .8, 12), STD({ color: '#b08a3c', roughness: .35, metalness: .9 }), 5.5, 12.65, -21.2, false); scene.add(R.whistle);
  // 两盏琥珀色旋转警示灯（换班时转）
  R.beacons = []; for (const x of [-7.5, 4.5]) {
    const b = new THREE.Group(); b.position.set(x, 8.4, BACK + .35);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3a2a10' }));
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(5, .8).translate(2.5, 0, 0), new THREE.MeshBasicMaterial({ color: '#ffae3a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = .12; b.add(dome, beam, mesh(BOX(.7, .16, .7), darkSteel, 0, -.06, 0, false)); scene.add(b); R.beacons.push({ dome, beam });
  }
  R.mats = { steelPaint, darkSteel, yellow, pipeM };
  return R;
}

// ---------- 机器：冲压机、熔炉、EURC 小炉、传送带、净发行表、黑板、灯箱、LED ----------
function buildMachines(scene, R) {
  const M = {}, { darkSteel, yellow } = R.mats;
  const paint = STD({ color: '#3b4a44', roughness: .5, metalness: .45 }), steel = STD({ color: '#8b9198', roughness: .32, metalness: .9 });
  // ---- 冲压机（正面朝 +z） ----
  const P = new THREE.Group(); P.position.copy(PRESS); scene.add(P);
  P.add(mesh(BOX(7.4, 1.4, 5.2), darkSteel, 0, .7, 0), mesh(BOX(4.6, .6, 3.4), steel, 0, 1.7, 0), mesh(BOX(1.7, .5, 1.7), steel, 0, 2.25, 0));
  for (const x of [-2.9, 2.9]) P.add(mesh(BOX(1.3, 8.6, 3.6), paint, x, 5.7, 0), mesh(new THREE.CylinderGeometry(.16, .16, 8.2, 10), steel, x * 1.28, 5.5, 1.5));
  P.add(mesh(BOX(7.6, 2.5, 4.4), paint, 0, 11.25, 0), mesh(BOX(2.6, 1.4, 2), darkSteel, 0, 13.2, -.4));
  const hzS = STD({ map: hazard(), roughness: .7 }); hzS.map.repeat.set(6, 1); P.add(mesh(new THREE.PlaneGeometry(7.6, .5), hzS, 0, 10.3, 2.21, false), mesh(new THREE.PlaneGeometry(7.4, .4), hzS, 0, 1.2, 2.61, false));
  const plate = cvs(512, 128, (g, w, h) => { g.fillStyle = '#1a1d1f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8b9198'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#d9dde0'; g.font = `800 58px ${CN}`; g.textBaseline = 'middle'; g.fillText('冲压 № 1', 30, 64); g.font = `600 30px "Helvetica Neue",Arial`; g.fillStyle = '#9aa3ab'; g.fillText('MINT PRESS · 800 t', 270, 66); });
  P.add(mesh(new THREE.PlaneGeometry(3.2, .8), STD({ map: plate, roughness: .4, metalness: .6 }), 0, 11.6, 2.22, false));
  M.ram = new THREE.Group(); M.ram.add(mesh(BOX(3.7, 1.9, 2.9), steel, 0, 0, 0), mesh(BOX(1.3, .7, 1.3), darkSteel, 0, -1.25, 0)); P.add(M.ram); M.ramTop = 8.5; M.ramLow = 4.0; M.ram.position.y = M.ramTop;
  M.fly = new THREE.Group(); M.fly.position.set(-4.3, 11, 0); P.add(M.fly);
  M.fly.add(mesh(new THREE.TorusGeometry(2.2, .28, 10, 40).rotateY(Math.PI / 2), darkSteel, 0, 0, 0), mesh(new THREE.CylinderGeometry(.5, .5, .7, 16).rotateZ(Math.PI / 2), steel, 0, 0, 0));
  for (let i = 0; i < 6; i++) { const sp = mesh(BOX(.14, 4.3, .22), darkSteel, 0, 0, 0); sp.rotation.x = i / 6 * Math.PI; M.fly.add(sp); }
  P.add(mesh(new THREE.CylinderGeometry(.28, .28, 6.5, 10), STD({ color: '#3d3f42', roughness: .4, metalness: .7 }), 2.6, 9.7, -1.9));
  // 指示灯（红 / 绿）与工作灯
  M.lamps = [new THREE.MeshBasicMaterial({ color: '#40ff7a' }), new THREE.MeshBasicMaterial({ color: '#ff3a2a' })];
  P.add(mesh(new THREE.SphereGeometry(.12, 10, 8), M.lamps[0], 2.95, 7.6, 1.85, false), mesh(new THREE.SphereGeometry(.12, 10, 8), M.lamps[1], 2.95, 7.25, 1.85, false));
  const work = new THREE.PointLight('#ffd7a8', 25, 9, 2); work.position.set(0, 6.6, 1.6); P.add(work);
  M.flash = new THREE.PointLight('#ffcf8a', 0, 16, 2); M.flash.position.set(0, 2.8, 1); P.add(M.flash);
  // 操作台 + 出币槽
  const panelT = cvs(256, 128, (g, w, h) => { g.fillStyle = '#26292c'; g.fillRect(0, 0, w, h); [['#2bd36a', 40], ['#ffbf2a', 100], ['#e2382c', 160]].forEach(([c, x]) => { g.fillStyle = c; g.beginPath(); g.arc(x, 50, 18, 0, 7); g.fill(); }); g.fillStyle = '#9fd8ff'; g.fillRect(30, 84, 190, 26); });
  scene.add(mesh(BOX(.7, 1.15, .6), darkSteel, PRESS.x - 4.3, .58, PRESS.z + 3.8), mesh(new THREE.PlaneGeometry(.66, .4).rotateX(-.7), STD({ map: panelT, emissiveMap: panelT, emissive: '#ffffff', emissiveIntensity: .6, roughness: .4 }), PRESS.x - 4.3, 1.22, PRESS.z + 3.98, false));
  const [c0, c1] = CHUTE, dir = c1.clone().sub(c0), len = dir.length();
  const chute = mesh(BOX(1.1, .12, len + .4), STD({ color: '#4a4f55', roughness: .42, metalness: .85 }), (c0.x + c1.x) / 2, (c0.y + c1.y) / 2 - .1, (c0.z + c1.z) / 2); chute.lookAt(c1.x, c1.y - .1, c1.z); scene.add(chute);
  // ---- 熔炉（坩埚 + 排烟罩） ----
  const F = new THREE.Group(); F.position.copy(FURN); scene.add(F);
  const refr = brick(); refr.repeat.set(3, 1.2); const refrM = STD({ map: refr, color: '#c9b8a8', roughness: .95 });
  F.add(mesh(BOX(7.2, .8, 7.2), darkSteel, 0, .4, 0), mesh(new THREE.CylinderGeometry(3.0, 2.7, 4.8, 48, 1), refrM, 0, 3.2, 0));
  for (const y of [1.4, 3.1, 4.8]) F.add(mesh(new THREE.TorusGeometry(3.0 - (5.6 - y) * .06 + .05, .12, 8, 48).rotateX(Math.PI / 2), darkSteel, 0, y, 0, false));
  F.add(mesh(new THREE.TorusGeometry(2.85, .26, 10, 48).rotateX(Math.PI / 2), STD({ color: '#3a1d10', emissive: '#ff5a14', emissiveIntensity: 1.6, roughness: .6 }), 0, 5.6, 0, false));
  M.molten = moltenMat(1); F.add(mesh(new THREE.CircleGeometry(2.7, 40).rotateX(-Math.PI / 2), M.molten, 0, 5.45, 0, false));
  F.add(mesh(new THREE.CylinderGeometry(1.4, 4.0, 2.4, 40, 1, true), STD({ color: '#202225', roughness: .55, metalness: .7, side: THREE.DoubleSide }), 0, 13.0, 0, false), mesh(new THREE.CylinderGeometry(1.15, 1.15, 3.2, 24, 1, true), darkSteel, 0, 15.6, 0, false));
  // 出铁口（正面朝 +z 的小口子，常亮橙光）
  F.add(mesh(new THREE.CircleGeometry(.42, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a22').multiplyScalar(3) }), 0, 1.7, 2.82, false), mesh(BOX(.5, .25, 1.4), darkSteel, 0, 1.4, 3.4));
  M.fireL = new THREE.PointLight('#ff7a2a', 140, 26, 2); M.fireL.position.set(0, 7.6, 0); F.add(M.fireL);
  M.blueL = new THREE.PointLight('#4a86ff', 0, 40, 2); M.blueL.position.set(0, 8.5, 1); F.add(M.blueL);
  const mouthL = new THREE.PointLight('#ff6a1a', 15, 7, 2); mouthL.position.set(0, 1.7, 3.6); F.add(mouthL);
  const fg = new THREE.CylinderGeometry(.35, 2.5, 1, 40, 12, true).translate(0, .5, 0);
  M.flameIdle = mesh(fg, flameMat('#fff0c8', '#ff4d0a'), 0, 5.45, 0, false); M.flameIdle.scale.set(.9, 1.3, .9); M.flameIdle.material.uniforms.uK.value = .55; F.add(M.flameIdle);
  M.flameBlue = mesh(fg, flameMat('#e9f7ff', '#1d4dff'), 0, 5.45, 0, false); M.flameBlue.visible = false; F.add(M.flameBlue);
  M.flameCore = mesh(fg, flameMat('#ffffff', '#4fb2ff'), 0, 5.45, 0, false); M.flameCore.visible = false; F.add(M.flameCore);
  const fsign = cvs(512, 128, (g, w, h) => { g.fillStyle = '#1a1d1f'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9dde0'; g.font = `800 58px ${CN}`; g.textBaseline = 'middle'; g.fillText('熔炉 USDC', 30, 64); g.font = `600 28px "Helvetica Neue",Arial`; g.fillStyle = '#9aa3ab'; g.fillText('BURN · 1,600 °C', 330, 66); });
  F.add(mesh(new THREE.PlaneGeometry(2.6, .65), STD({ map: fsign, roughness: .4, metalness: .6 }), 0, .45, 3.62, false));
  // ---- EURC 小炉子 ----
  const E = new THREE.Group(); E.position.copy(EURC); scene.add(E);
  E.add(mesh(BOX(3.2, .5, 3.2), darkSteel, 0, .25, 0), mesh(new THREE.CylinderGeometry(1.35, 1.2, 2.6, 32), refrM, 0, 1.8, 0));
  E.add(mesh(new THREE.TorusGeometry(1.36, .1, 8, 32).rotateX(Math.PI / 2), STD({ color: '#c9a23a', roughness: .35, metalness: .9 }), 0, 2.4, 0, false), mesh(new THREE.TorusGeometry(1.3, .1, 8, 32).rotateX(Math.PI / 2), STD({ color: '#2b54c9', roughness: .35, metalness: .7 }), 0, 1.2, 0, false));
  M.moltenE = moltenMat(.8); E.add(mesh(new THREE.CircleGeometry(1.2, 28).rotateX(-Math.PI / 2), M.moltenE, 0, 3.05, 0, false));
  M.flameE = mesh(new THREE.CylinderGeometry(.15, 1.0, 1, 24, 8, true).translate(0, .5, 0), flameMat('#fff3d0', '#3a6cff'), 0, 3.05, 0, false); M.flameE.scale.y = 1.2; M.flameE.material.uniforms.uK.value = .5; E.add(M.flameE);
  const eL = new THREE.PointLight('#ff9a4a', 25, 10, 2); eL.position.set(0, 4, 0); E.add(eL);
  const esign = cvs(512, 128, (g, w, h) => { g.fillStyle = '#121a33'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9a23a'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#f0d58a'; g.font = `800 56px ${CN}`; g.textBaseline = 'middle'; g.fillText('EURC 小炉', 30, 64); g.font = `600 26px "Helvetica Neue",Arial`; g.fillStyle = '#9fb2e8'; g.fillText('同规则 · 示意', 330, 66); });
  E.add(mesh(new THREE.PlaneGeometry(2.2, .55), STD({ map: esign, emissiveMap: esign, emissive: '#ffffff', emissiveIntensity: .35, roughness: .5 }), 0, .9, 1.62, false));
  // ---- 传送带：一张合并网格画全部带面，带面贴图沿行进方向滚动 ----
  const lanes = [{ a: [CROSS.x0, CROSS.z], b: [CROSS.x1 + .6, CROSS.z], w: 1.3 }];
  for (const [k, x] of Object.entries(HOLES)) lanes.push({ a: [x - .55, CROSS.z - .65], b: [x - .55, BACK - 1], w: .9, k, out: true }, { a: [x + .55, BACK - 1], b: [x + .55, CROSS.z - .65], w: .9, k });
  const tops = [], rails = [], legs = [];
  const lane = (a, b, w, y0, y1) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz, y1 - y0), g = new THREE.PlaneGeometry(w, L).rotateX(-Math.PI / 2), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * L / 2); // v 沿行进方向，每 2 米一格
    const m4 = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(-dx, -(y1 - y0), -dz), new THREE.Vector3(0, 1, 0)); g.applyMatrix4(m4); g.translate((a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2); tops.push(g);
    const n = new THREE.Vector3(-dz, 0, dx).normalize();
    for (const s of [-1, 1]) { const r = BOX(.12, .3, L); r.applyMatrix4(m4); r.translate((a[0] + b[0]) / 2 + n.x * s * (w / 2 + .06), (y0 + y1) / 2 + .05, (a[1] + b[1]) / 2 + n.z * s * (w / 2 + .06)); rails.push(r); }
    const k = Math.max(2, Math.round(L / 2.5)); for (let i = 0; i <= k; i++) { const u = i / k, x = a[0] + dx * u, z = a[1] + dz * u, y = y0 + (y1 - y0) * u; for (const s of [-1, 1]) legs.push(BOX(.1, y - .05, .1).translate(x + n.x * s * w / 2, (y - .05) / 2, z + n.z * s * w / 2)); }
  };
  for (const l of lanes) lane(l.a, l.b, l.w, BELT_Y, BELT_Y);
  lane([CROSS.x1 + .2, CROSS.z - .2], [LIP.x, LIP.z], 1.1, BELT_Y, LIP.y - .05);
  M.belt = beltTex(); M.belt.repeat.set(1, 1);
  scene.add(mesh(mergeGeometries(tops), STD({ map: M.belt, roughness: .85, metalness: .1 }), 0, 0, 0, false));
  scene.add(mesh(mergeGeometries(rails), yellow, 0, 0, 0, false), mesh(mergeGeometries(legs), darkSteel, 0, 0, 0, false));
  // ---- 墙洞灯箱 + LED 走字条 + 净发行表 ----
  for (const [k, x] of Object.entries(HOLES)) { const t = holeSign(k); scene.add(mesh(new THREE.PlaneGeometry(2.9, .9), STD({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .9, roughness: .5 }), x, 4.15, BACK + .06, false)); }
  M.led = ledTex(); M.led.wrapS = THREE.RepeatWrapping; M.led.repeat.set(.6, 1);
  scene.add(mesh(new THREE.PlaneGeometry(22, 1.0), new THREE.MeshBasicMaterial({ map: M.led, color: new THREE.Color(1.6, 1.6, 1.6) }), -1, 6.2, BACK + .06, false), mesh(BOX(22.4, 1.3, .2), darkSteel, -1, 6.2, BACK + .01, false));
  const G = new THREE.Group(); G.position.set(-1.5, 10.6, BACK + .4); scene.add(G); M.gauge = G;
  const face = dialFace(); G.add(mesh(new THREE.CircleGeometry(3.3, 64), STD({ map: face, emissiveMap: face, emissive: '#ffe9c4', emissiveIntensity: .3, roughness: .5 }), 0, 0, .02, false));
  G.add(mesh(new THREE.TorusGeometry(3.38, .22, 12, 64), steel, 0, 0, .05, false), mesh(new THREE.CylinderGeometry(3.55, 3.55, .3, 48).rotateX(Math.PI / 2), darkSteel, 0, 0, -.14, false));
  M.needle = new THREE.Group(); M.needle.position.z = .2; G.add(M.needle);
  M.needle.add(mesh(BOX(.12, 2.9, .05).translate(0, 1.2, 0), new THREE.MeshStandardMaterial({ color: '#b01a14', roughness: .4, metalness: .3 }), 0, 0, 0, false), mesh(new THREE.CylinderGeometry(.24, .24, .16, 20).rotateX(Math.PI / 2), steel, 0, 0, .05, false));
  M.read = cvs(512, 128, () => {}); G.add(mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshBasicMaterial({ map: M.read }), 0, -1.55, .06, false));
  // ---- 班次黑板（带轮子的立架，正对镜头） ----
  const BB = new THREE.Group(); BB.position.set(-4.6, 0, -11.2); BB.rotation.y = .1; scene.add(BB);
  M.board = cvs(1024, 512, () => {}); BB.add(mesh(new THREE.PlaneGeometry(4.6, 2.3), STD({ map: M.board, roughness: .9 }), 0, 3.2, .06, false));
  const wood = STD({ color: '#5a3c22', roughness: .7 }); BB.add(mesh(BOX(4.9, 2.6, .1), wood, 0, 3.2, 0), mesh(BOX(.12, 4.4, .12), darkSteel, -2.2, 2.2, -.1), mesh(BOX(.12, 4.4, .12), darkSteel, 2.2, 2.2, -.1), mesh(BOX(4.8, .1, .5), darkSteel, 0, .18, -.1));
  const bl = new THREE.PointLight('#ffd6a0', 10, 6, 2); bl.position.set(0, 5.2, 1.6); BB.add(bl, mesh(BOX(1.6, .14, .3), darkSteel, 0, 4.6, .3, false));
  M.wipe = mesh(new THREE.PlaneGeometry(.9, 2.3), new THREE.MeshBasicMaterial({ color: '#c9d1c9', transparent: true, opacity: 0, depthWrite: false }), 0, 3.2, .08, false); BB.add(M.wipe);
  return M;
}

// ---------- 工人：球员的人形骨骼（同样的关节层级和比例），换成工装、反光背心、安全帽；步态用项目的 computePose ----------
const torsoG = new THREE.LatheGeometry([[.17, 0], [.16, .12], [.21, .4], [.25, .54], [.22, .59], [.085, .64]].map((p) => new THREE.Vector2(...p)), 12).rotateY(Math.PI / 2).scale(.64, 1, 1);
const WPARTS = {
  torso: { geo: torsoG, per: 1, mat: 'suit' },
  vest: { geo: torsoG.clone().scale(1.09, .62, 1.1).translate(0, .2, 0), per: 1, mat: 'vest' },
  neck: { geo: new THREE.CylinderGeometry(.065, .07, .12, 8), per: 1, mat: 'skin' },
  head: { geo: new THREE.SphereGeometry(.125, 12, 8).scale(1, 1.12, 1), per: 1, mat: 'skin' },
  hat: { geo: mergeGeometries([new THREE.SphereGeometry(.148, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, .9, 1), new THREE.CylinderGeometry(.19, .19, .02, 16).translate(.03, .005, 0)]), per: 1, mat: 'hat' },
  upper: { geo: new THREE.CapsuleGeometry(.068, .22, 2, 8).translate(0, -.15, 0), per: 2, mat: 'suit' },
  fore: { geo: new THREE.CapsuleGeometry(.056, .2, 2, 8).translate(0, -.13, 0), per: 2, mat: 'suit' },
  hand: { geo: new THREE.SphereGeometry(.065, 8, 6).scale(.7, 1.2, 1), per: 2, mat: 'glove' },
  waist: { geo: new THREE.CylinderGeometry(.18, .2, .18, 12).scale(.72, 1, 1), per: 1, mat: 'suit' },
  thigh: { geo: new THREE.CapsuleGeometry(.088, .28, 2, 8).translate(0, -.21, 0), per: 2, mat: 'suit' },
  shin: { geo: new THREE.CylinderGeometry(.078, .068, .36, 10).translate(0, -.2, 0), per: 2, mat: 'suit' },
  boot: { geo: new THREE.BoxGeometry(.26, .1, .12).translate(.05, -.02, 0), per: 2, mat: 'boot' },
};
function workerRig() { // 与 src/render/players.js 的 buildRig 同一套关节与尺寸（SCALE 1.32 → 工人按 1.25）
  const pv = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const sl = (p, part, x = 0, y = 0, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.userData.part = part; p.add(o); return o; };
  const root = new THREE.Group(), body = pv(root, 0, 0, 0), hips = pv(body, 0, .95, 0), chest = pv(hips, 0, 0, 0);
  sl(chest, 'torso'); sl(chest, 'vest'); sl(hips, 'waist', 0, .02, 0); sl(chest, 'neck', 0, .67, 0);
  const neck = pv(chest, 0, .72, 0), head = sl(neck, 'head', 0, .11, 0); sl(head, 'hat', 0, .06, 0);
  const L = {};
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const sh = pv(chest, 0, .54, s * .25); sl(sh, 'upper'); const el = pv(sh, 0, -.3, 0); sl(el, 'fore'); const hand = sl(el, 'hand', 0, -.29, 0);
    const hp = pv(hips, 0, -.02, s * .11); sl(hp, 'thigh'); const kn = pv(hp, 0, -.42, 0); sl(kn, 'shin'); const ank = pv(kn, 0, -.40, 0); sl(ank, 'boot');
    Object.assign(L, { ['sh' + side]: sh, ['el' + side]: el, ['hp' + side]: hp, ['kn' + side]: kn, ['ank' + side]: ank, ['hand' + side]: hand });
  }
  body.scale.setScalar(1.25);
  const slots = []; root.traverse((o) => { if (o.userData.part) slots.push(o); });
  return { root, body, hips, chest, neck, slots, ...L };
}
/** 5 个工人：推车、冲压操作工、熔炉工（拿耙子）、巡检员（拿平板）、砂轮工 */
function buildWorkers(scene, R) {
  const W = [
    { kind: 'cart', hat: '#e2b21c', skin: '#d9a77f' }, { kind: 'op', hat: '#f2f2ee', skin: '#8a5a3b' }, { kind: 'furn', hat: '#e2b21c', skin: '#f1c7a5' },
    { kind: 'walk', hat: '#3b7dd8', skin: '#b07a52' }, { kind: 'grind', hat: '#e2b21c', skin: '#e6b590' }];
  W.forEach((w, i) => { Object.assign(w, workerRig(), { phase: i * 1.7, idleSeed: i * 1.3, act: null, n: i, prev: null }); scene.add(w.root); });
  const mats = { suit: STD({ color: '#ffffff', roughness: .8 }), vest: STD({ color: '#ffffff', roughness: .6 }), skin: STD({ color: '#ffffff', roughness: .6 }), hat: STD({ color: '#ffffff', roughness: .35, metalness: .1 }), glove: STD({ color: '#3a3a36', roughness: .8 }), boot: STD({ color: '#1b1b1c', roughness: .6 }) };
  mats.vest.onBeforeCompile = (sh) => { // 反光条：背心上下两道银色窄带
    sh.vertexShader = 'varying float vLy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLy = position.y;');
    sh.fragmentShader = 'varying float vLy;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float band = step(abs(vLy - .33), .022) + step(abs(vLy - .45), .022); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.25), clamp(band, 0., 1.));');
  };
  const inst = {}, col = new THREE.Color(), N = W.length;
  for (const [name, d] of Object.entries(WPARTS)) {
    const m = new THREE.InstancedMesh(d.geo, mats[d.mat], N * d.per); m.castShadow = true; m.frustumCulled = false;
    for (let k = 0; k < N * d.per; k++) { const w = W[Math.floor(k / d.per)]; col.set(d.mat === 'suit' ? (w.kind === 'walk' ? '#3c4450' : '#25344a') : d.mat === 'vest' ? (w.kind === 'walk' ? '#c8e03a' : '#ff6a1c') : d.mat === 'skin' ? w.skin : d.mat === 'hat' ? w.hat : '#ffffff'); m.setColorAt(k, col); }
    scene.add(m); inst[name] = { m, per: d.per };
  }
  for (const w of W) { const c = {}; for (const o of w.slots) { const p = o.userData.part; c[p] = (c[p] ?? -1) + 1; o.userData.k = w.n * inst[p].per + c[p]; } }
  // 道具：小推车（跟着推车工）、耙子（熔炉工右手）、平板（巡检员右手）
  const { darkSteel, yellow } = R.mats;
  const cart = new THREE.Group(); cart.add(mesh(BOX(1.5, .32, .95), yellow, 0, .62, 0), mesh(BOX(.06, .5, .9), darkSteel, -.78, .95, 0), mesh(BOX(.06, .06, .9), darkSteel, -.95, 1.15, 0));
  for (const [x, z] of [[-.55, -.42], [-.55, .42], [.55, -.42], [.55, .42]]) cart.add(mesh(new THREE.CylinderGeometry(.14, .14, .08, 14).rotateX(Math.PI / 2), darkSteel, x, .14, z));
  for (const [x, z, s] of [[-.3, -.2, .3], [.25, -.15, .28], [0, .22, .3], [.45, .25, .26]]) cart.add(mesh(new THREE.SphereGeometry(s, 10, 8).scale(1, .8, 1), STD({ color: '#8a7656', roughness: .95 }), x, .95, z));
  scene.add(cart);
  const rake = mesh(new THREE.CylinderGeometry(.025, .025, 2.6, 6).translate(0, -1.0, 0), darkSteel, 0, 0, 0); rake.rotation.z = .5; W[2].handR.add(rake);
  const pad = mesh(BOX(.04, .26, .2), STD({ color: '#111', emissive: '#4ad0ff', emissiveIntensity: .8 }), .05, -.05, 0); W[3].handR.add(pad);
  const m4 = new THREE.Matrix4();
  // 位置脚本（τ 的确定性函数）：往返走 + 两端停留
  const shuttle = (t, a, b, v, pause) => { const L = Math.abs(b - a), T = L / v, cyc = 2 * (T + pause), u = ((t % cyc) + cyc) % cyc; if (u < T) return [a + (b - a) * u / T, 1]; if (u < T + pause) return [b, 0]; if (u < 2 * T + pause) return [b + (a - b) * (u - T - pause) / T, -1]; return [a, 0]; };
  function update(t, dt, flame) {
    for (const w of W) {
      let x, z, face, speed = 0, q;
      if (w.kind === 'cart') { const [p, d] = shuttle(t + 3, -6, 8, 1.15, 1.6); x = p; z = 7.4; speed = d ? 1.15 : 0; face = d >= 0 ? (w.lastFace = d > 0 ? 0 : d < 0 ? Math.PI : w.lastFace ?? 0) : w.lastFace; if (d < 0) face = Math.PI; if (d > 0) face = 0; w.lastFace = face; }
      if (w.kind === 'op') { x = PRESS.x - 4.3; z = PRESS.z + 4.55; face = Math.PI / 2; }
      if (w.kind === 'furn') { const back = flame > .3 ? .7 * Math.min(1, flame) : 0; x = FURN.x - 4.8 - back * .7; z = FURN.z + 4.8 + back * .7; face = .78; }
      if (w.kind === 'walk') { const [p, d] = shuttle(t + 5, -24, -9, 1.0, 2.2); x = p; z = -15.2; speed = d ? 1 : 0; face = d > 0 ? 0 : d < 0 ? Math.PI : (w.lastFace ?? 0); w.lastFace = face; }
      if (w.kind === 'grind') { x = -25.75; z = 5.2; face = Math.PI; }
      w.root.position.set(x, 0, z); w.root.rotation.y = face;
      q = computePose(w, dt, t, speed * 2.2, {});
      if (w.kind === 'cart') Object.assign(q, { shL: 1.15, shR: 1.15, elL: .45, elR: .45, shXL: -.05, shXR: .05, lean: q.lean - .15 });
      if (w.kind === 'op') Object.assign(q, { shR: .75 + .05 * Math.sin(t * 2.3), elR: .7, shL: .1, elL: .25, neckYaw: .35 });
      if (w.kind === 'furn') Object.assign(q, flame > .3 ? { shL: 1.9, shR: 1.6, elL: 1.4, elR: 1.2, lean: .1 } : { shL: .9, elL: .45, shR: .6, elR: .9, lean: -.22 });
      if (w.kind === 'walk') Object.assign(q, { shR: .55, elR: 1.45 });
      if (w.kind === 'grind') Object.assign(q, { lean: -.42, shL: .95, shR: .95, elL: .75, elR: .75, neckPitch: .3 });
      for (const k of ['hpL', 'hpR', 'knL', 'knR', 'ankL', 'ankR', 'shL', 'shR', 'elL', 'elR']) w[k].rotation.z = q[k];
      w.shL.rotation.x = q.shXL; w.shR.rotation.x = q.shXR; w.hips.rotation.y = q.hipYaw; w.chest.rotation.y = q.chestYaw; w.hips.rotation.z = q.lean;
      w.body.position.y = q.bodyY; w.neck.rotation.y = q.neckYaw; w.neck.rotation.z = -q.lean * .6 + (q.neckPitch ?? .05);
      w.root.updateMatrixWorld(true);
      for (const o of w.slots) inst[o.userData.part].m.setMatrixAt(o.userData.k, m4.copy(o.matrixWorld));
      if (w.kind === 'cart') { cart.position.set(x + Math.cos(face) * 1.25, 0, z - Math.sin(face) * 1.25); cart.rotation.y = face; }
    }
    for (const I of Object.values(inst)) I.m.instanceMatrix.needsUpdate = true;
  }
  return { update };
}

// ---------- 硬币、火花、蒸汽：都是 τ 的解析函数（不积分），任意时刻可直接求值，截图与录像逐帧一致 ----------
function hr(a, b) { let s = (Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663)) >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function path(pts) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1])); return { pts, cum, L: cum[cum.length - 1],
  at(s, out) { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const u = Math.min(1, Math.max(0, (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1))); return out.lerpVectors(pts[i - 1], pts[i], u); } }; }
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function planCoins() {
  const C = [], F = []; // C：硬币描述；F：熔炉事件（火焰）
  const sink = V3(FURN.x - .2, 5.4, FURN.z + .1);
  TIMELINE.forEach((e, ei) => {
    if (e.kind === 'mint') {
      const n = coinCount(e.amount), ti = e.t + .25, hx = HOLES[e.reason] - .55, P = path([CHUTE[1].clone(), V3(hx, BELT_Y + .06, CROSS.z), V3(hx, BELT_Y + .06, BACK - 1.2)]);
      for (let i = 0; i < n; i++) { const r = hr(ei, i), tl = ti + i * .03, fd = .5 + r() * .3;
        const p0 = V3(PRESS.x + (r() - .5) * .9, 2.7, PRESS.z + (r() - .5) * .9), p2 = CHUTE[0].clone().add(V3((r() - .5) * .5, 0, (r() - .5) * .5));
        const p1 = p0.clone().lerp(p2, .5).add(V3((r() - .2) * 1.8, 2.0 + r() * 2.8, 2.6 + r() * 2.6)); // 往镜头方向（+z）抛出，再落回右侧出币槽
        C.push({ kind: 'mint', tl, fd, p0, p1, p2, tc: tl + fd, tb: Math.max(tl + fd + .45, ti + 1.05 + i * .3), k: i, P, axis: V3(r() - .5, r() - .5, r() - .5).normalize(), spin: 14 + r() * 16, yaw: r() * 6.28 }); }
    }
    if (e.kind === 'burn') {
      const n = coinCount(e.amount), hx = HOLES[e.reason] + .55, P = path([V3(hx, BELT_Y + .06, BACK - 1.2), V3(hx, BELT_Y + .06, CROSS.z), V3(CROSS.x1, BELT_Y + .06, CROSS.z), V3(CROSS.x1 + .4, BELT_Y + .1, CROSS.z - .2), LIP.clone()]);
      const ts0 = e.t - .45 - P.L / BELT_V;
      for (let i = 0; i < n; i++) { const r = hr(ei + 50, i); C.push({ kind: 'burn', ts: ts0 + i * .3, P, td: e.t + i * .3, sink: sink.clone().add(V3((r() - .5) * 1.2, 0, (r() - .5) * 1.2)), axis: V3(r() - .5, r() - .5, r() - .5).normalize(), spin: 8 + r() * 8, yaw: r() * 6.28 }); }
      F.push({ t: e.t, end: e.t + (n - 1) * .3 + .9, h: flameHeight(e.amount), n, sink });
    }
  });
  return { C, F };
}
function buildCoins(scene) {
  const N = 160, geo = new THREE.CylinderGeometry(.33, .33, .07, 28); // 示意化的大硬币（直径 0.66 米），远景里也认得出
  { // 端盖 UV 改成平面投影：正面、反面从外侧看“USDC”都正读（默认端盖 UV 有一面是镜像）
    const P = geo.attributes.position, Nn = geo.attributes.normal, U = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) { const ny = Nn.getY(i); if (Math.abs(ny) < .5) continue; U.setXY(i, (ny > 0 ? 1 : -1) * P.getX(i) / .66 + .5, -P.getZ(i) / .66 + .5); } }
  const faceM = STD({ map: coinFace(), roughness: .3, metalness: .75, envMapIntensity: 3 }), edgeM = STD({ map: milled(), roughness: .32, metalness: .85, envMapIntensity: 3 });
  const m = new THREE.InstancedMesh(geo, [edgeM, faceM, faceM], N); m.castShadow = true; m.frustumCulled = false; scene.add(m);
  const { C, F } = planCoins(), o = new THREE.Object3D(), q = new THREE.Quaternion(), p = new THREE.Vector3(), up = V3(0, 1, 0);
  function update(t) {
    let n = 0;
    for (const c of C) {
      let ok = true; o.quaternion.identity();
      if (c.kind === 'mint') {
        if (t < c.tl) ok = false;
        else if (t < c.tc) { const u = (t - c.tl) / c.fd, a = 1 - u; p.set(0, 0, 0).addScaledVector(c.p0, a * a).addScaledVector(c.p1, 2 * a * u).addScaledVector(c.p2, u * u); o.quaternion.setFromAxisAngle(c.axis, c.spin * (t - c.tl)); }
        else if (t < c.tc + .45) { const u = (t - c.tc) / .45; p.lerpVectors(c.p2, CHUTE[1], u * u); p.y += .06; o.rotation.set(.5, c.yaw, 0); o.quaternion.setFromEuler(o.rotation); }
        else if (t < c.tb) { p.copy(CHUTE[1]).add(V3(-.25 + (c.k % 3) * .25, .07 * Math.floor(c.k / 3) % .4, ((c.k * 7) % 5 - 2) * .12)); o.quaternion.setFromAxisAngle(up, c.yaw); }
        else { const s = (t - c.tb) * BELT_V; if (s > c.P.L) ok = false; else { c.P.at(s, p); o.quaternion.setFromAxisAngle(up, c.yaw); } }
      } else {
        if (t < c.ts) ok = false;
        else { const s = (t - c.ts) * BELT_V; if (s < c.P.L) { c.P.at(s, p); o.quaternion.setFromAxisAngle(up, c.yaw); }
          else { const u = (s - c.P.L) / BELT_V / .45; if (u > 1) ok = false; else { p.lerpVectors(LIP, c.sink, u); p.y += Math.sin(u * Math.PI) * .7; o.quaternion.setFromAxisAngle(c.axis, c.spin * u); } } }
      }
      if (!ok || n >= N) continue;
      o.position.copy(p); o.scale.setScalar(1); o.updateMatrix(); m.setMatrixAt(n++, o.matrix);
    }
    m.count = n; m.instanceMatrix.needsUpdate = true;
  }
  /** 熔炉火焰强度（0–1+）与目标高度 */
  function flame(t) { let k = 0, h = 0; for (const f of F) { if (t < f.t - .1 || t > f.end + .6) continue; let v = THREE.MathUtils.smoothstep(t, f.t - .05, f.t + .35) * (1 - THREE.MathUtils.smoothstep(t, f.end - .7, f.end + .5));
    for (let i = 0; i < f.n; i++) { const d = t - (f.t + i * .3); if (d > 0 && d < .5) v += .25 * Math.exp(-d * 7); } if (v > k) { k = v; h = f.h; } } return { k, h }; }
  return { update, flame, plan: { C, F } };
}
/** 粒子（火花 / 蒸汽）：每帧按发射序号重新求值 */
function buildParticles(scene, kind, N) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), aA = new Float32Array(N), aS = new Float32Array(N);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(aA, 1)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  const pts = new THREE.Points(g, pointsMat(kind)); pts.name = kind; pts.frustumCulled = false; pts.renderOrder = kind === 'spark' ? 6 : 5; scene.add(pts);
  let n = 0;
  return { pts, begin() { n = 0; }, add(x, y, z, a, s) { if (n >= N) return; pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z; aA[n] = a; aS[n] = s; n++; },
    end() { g.setDrawRange(0, n); g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = g.attributes.aS.needsUpdate = true; } };
}
/** 带一次地面反弹的抛体 */
function ballistic(p0, v, t, g, out) {
  let y = p0[1] + v[1] * t - .5 * g * t * t;
  if (g > 0 && y < .02) { const th = (v[1] + Math.sqrt(Math.max(0, v[1] * v[1] + 2 * g * (p0[1] - .02)))) / g; const vb = -(v[1] - g * th) * .32, tt = t - th;
    out.set(p0[0] + v[0] * th + v[0] * .5 * tt, .02 + Math.max(0, vb * tt - .5 * g * tt * tt), p0[2] + v[2] * th + v[2] * .5 * tt); return out; }
  return out.set(p0[0] + v[0] * t, y, p0[2] + v[2] * t);
}

// ---------- 镜头：导演机位（τ 的函数），截图用固定机位 ----------
export const SHOTS = {
  overview: { pos: [4.2, 12.6, 22.6], tgt: [3.4, 3.6, -8], fov: 58 },
  press: { pos: [-4.4, 4.3, 6.8], tgt: [-13.8, 3.1, -3.4], fov: 44 },
  furnace: { pos: [1.6, 7.6, 8.8], tgt: [12.0, 7.0, -7.6], fov: 50 },
  shift: { pos: [-1.0, 5.4, 7.5], tgt: [-1.8, 7.4, -15], fov: 54 },
  entry: { pos: [0, 2.8, 23.4], tgt: [0, 3.6, 0], fov: 60 },
};
const DIRECTOR = [[0, 'entry'], [1.2, 'overview'], [1.25, 'overview'], [1.95, 'press'], [4.5, 'press', [.6, .1, .4]], [5.5, 'furnace'], [9.4, 'furnace', [-.5, .2, .5]], [10.5, 'shift'], [15, 'shift', [.8, .1, -.6]]];
const ss = (u) => u * u * u * (u * (u * 6 - 15) + 10);
function directorPose(t, out) {
  let i = 0; while (i < DIRECTOR.length - 2 && DIRECTOR[i + 1][0] <= t) i++;
  const [t0, a, da = [0, 0, 0]] = DIRECTOR[i], [t1, b, db = [0, 0, 0]] = DIRECTOR[i + 1], u = ss(THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1));
  const A = SHOTS[a], B = SHOTS[b];
  for (let k = 0; k < 3; k++) { out.pos[k] = A.pos[k] + da[k] + (B.pos[k] + db[k] - A.pos[k] - da[k]) * u; out.tgt[k] = A.tgt[k] + (B.tgt[k] - A.tgt[k]) * u; }
  out.fov = A.fov + (B.fov - A.fov) * u; return out;
}

// ---------- 班次统计（示意数据）：τ = 0 对应 21:49:49 ----------
const T0 = 21 * 3600 + 49 * 60 + 49;
const hms = (s) => [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, Math.floor(s) % 60].map((v) => String(v).padStart(2, '0')).join(':');
function shiftState(t) {
  const clock = T0 + t, mint = TIMELINE[3], burn = TIMELINE[4];
  if (t >= EVENT_AT.shift) return { no: 143, span: '21:50–22:00', mintN: 0, mint: 0, burnN: 0, burn: 0, remain: 22 * 3600 - clock, clock, page: 1284600 + 250000 - 180000, note: '上一班：净发行 +722,200 · 最大一炉 180,000' };
  const m = t >= mint.t + .25, b = t >= burn.t;
  return { no: 142, span: '21:40–21:50', mintN: 23 + m, mint: 1612400 + (m ? mint.amount : 0), burnN: 17 + b, burn: 960200 + (b ? burn.amount : 0), remain: 21 * 3600 + 50 * 60 - clock, clock, page: 1284600 + (m ? mint.amount : 0) - (b ? burn.amount : 0), note: '换班时汽笛响 · 黑板擦掉重记' };
}

/**
 * 造币厂场景。
 * @param renderer 共用的 WebGLRenderer（编译着色器、生成环境贴图）
 * @returns {{ scene, camera, update(dt, opts), stats(), hud }}
 */
export function buildMintVenue(renderer, { hudHost = document.body } = {}) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#07080a'); scene.fog = new THREE.FogExp2('#14100c', .011);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .22; pm.dispose();
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .1, 300);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  const R = buildHall(scene), M = buildMachines(scene, R), workers = buildWorkers(scene, R), coins = buildCoins(scene);
  const sparks = buildParticles(scene, 'spark', 700), steam = buildParticles(scene, 'steam', 420);
  const hud = buildHud(hudHost);
  let tau = 0, shot = null, lastBoard = null, lastRead = null, lastLed = null;
  const pose = { pos: [0, 0, 0], tgt: [0, 0, 0], fov: 50 }, tmp = new THREE.Vector3();
  const impacts = TIMELINE.filter((e) => e.kind === 'mint').map((e) => e.t + .25), shiftT = EVENT_AT.shift;
  function effects(t) {
    // 冲压：落下 0.25 秒（加速），回程 1.1 秒
    let ram = 0, flash = 0, shake = 0;
    for (const ti of impacts) { if (t > ti - .25 && t <= ti) ram = Math.max(ram, Math.pow((t - ti + .25) / .25, 2)); else if (t > ti && t < ti + 1.1) ram = Math.max(ram, 1 - ss((t - ti) / 1.1));
      if (t > ti) { flash += Math.exp(-(t - ti) * 10); shake += Math.exp(-(t - ti) * 9); } }
    M.ram.position.y = M.ramTop + (M.ramLow - M.ramTop) * ram; M.flash.intensity = 260 * flash; M.fly.rotation.x = t * 1.7;
    M.lamps[1].color.setScalar(0).setRGB(ram > .05 ? 3 : .35, .08, .05);
    // 熔炉：常亮橙焰；销毁时蓝焰升到 log 高度
    const fl = coins.flame(t), k = Math.min(1.3, fl.k);
    M.flameBlue.visible = M.flameCore.visible = k > .01; const h = fl.h * (.55 + .45 * Math.min(1, k)) * (1 + .06 * Math.sin(t * 23));
    M.flameBlue.scale.set(1, h, 1); M.flameCore.scale.set(.55, h * .62, .55);
    M.flameBlue.material.uniforms.uK.value = 1.05 * k; M.flameCore.material.uniforms.uK.value = .55 * k;
    for (const f of [M.flameBlue, M.flameCore, M.flameIdle, M.flameE]) f.material.uniforms.uT.value = t;
    M.flameIdle.material.uniforms.uK.value = .55 * (1 - .7 * Math.min(1, k));
    M.blueL.intensity = 380 * k; M.fireL.intensity = 140 * (1 + .12 * Math.sin(t * 9) + .08 * Math.sin(t * 23.7)) * (1 - .4 * Math.min(1, k));
    M.molten.uniforms.uT.value = t; M.moltenE.uniforms.uT.value = t; M.molten.uniforms.uK.value = 1 + .8 * k;
    M.belt.offset.y = (t * BELT_V / 2) % 1;
    // 净发行表：弹簧式指针（换班时归零）
    const S = shiftState(t), net = S.mint - S.burn, prev = shiftState(t - .9), target = net;
    const frac = THREE.MathUtils.clamp(target / 2e6, -1, 1); let ang = -frac * 2.36;
    const lastChange = [impacts[0], TIMELINE[4].t, shiftT].filter((x) => t >= x).pop();
    if (lastChange != null && t - lastChange < 1.6) { const d = t - lastChange; ang += Math.sin(d * 11) * Math.exp(-d * 4) * .12; }
    void prev; M.needle.rotation.z = ang;
    const rd = Math.round(net / 100) * 100; if (rd !== lastRead) { readout(M.read, net); lastRead = rd; }
    if (S.no !== lastBoard && !(t >= shiftT && t < shiftT + .45)) { M.board.userData.redraw((g, w, h) => drawBoard(g, w, h, { ...S, span: S.span })); lastBoard = S.no; }
    const wipe = t >= shiftT && t < shiftT + .9 ? (t - shiftT) / .9 : -1; M.wipe.material.opacity = wipe >= 0 ? .55 * Math.sin(wipe * Math.PI) : 0; M.wipe.position.x = -2 + 4 * Math.max(0, wipe);
    const ledKey = t >= shiftT ? 3 : t >= TIMELINE[4].t ? 2 : t >= impacts[0] ? 1 : 0;
    if (ledKey !== lastLed) { lastLed = ledKey; drawLed(M.led, [
      ...(ledKey >= 3 ? [['第 143 班开工  21:50', '#ffd27a']] : []),
      ...(ledKey >= 2 ? [['销毁 ▼ 180,000 USDC · 金库转出', '#7fb4ff']] : []),
      ...(ledKey >= 1 ? [['大额铸造 ▲ 250,000 USDC · 跨链入城', '#7dffb0']] : []),
      ['铸造 ▲ 42,000 USDC · 金库调拨', '#bfe9cc'], ['销毁 ▼ 12,500 USDC · 其他', '#a9c4ef']]); }
    M.led.offset.x = (t * .035) % 1;
    // 换班：警示灯转 3.5 秒，汽笛喷汽
    const sh = t >= shiftT && t < shiftT + 3.5;
    R.beacons.forEach((b, i) => { b.beam.material.opacity = sh ? .35 : 0; b.beam.parent.rotation.y = t * 7 + i * 2; b.dome.material.color.set(sh ? '#ffb43a' : '#3a2a10'); if (sh) b.dome.material.color.multiplyScalar(3); });
    // 火花
    sparks.begin(); const p3 = new THREE.Vector3();
    impacts.forEach((ti, ei) => { if (t < ti || t > ti + 1.4) return; for (let i = 0; i < 320; i++) { const r = hr(ei + 900, i), life = .45 + r() * .85, a = t - ti; if (a > life) continue; const th = r() * 6.28, sp = 3 + r() * 7;
      ballistic([PRESS.x + Math.cos(th) * .9, 2.55, PRESS.z + Math.sin(th) * .9], [Math.cos(th) * sp, .5 + r() * 4, Math.sin(th) * sp], a, 9.8, p3); sparks.add(p3.x, p3.y, p3.z, Math.pow(1 - a / life, .6), .07 + r() * .07); } });
    for (let k = Math.floor((t - .7) * 60); k <= t * 60; k++) { const r = hr(77, k + 100000), a = t - k / 60, life = .3 + r() * .4; if (a < 0 || a > life) continue;
      ballistic([R.grinder.x, R.grinder.y, R.grinder.z], [1.5 + r() * 3.5, .4 + r() * 1.6, (r() - .5) * 2], a, 9.8, p3); sparks.add(p3.x, p3.y, p3.z, Math.pow(1 - a / life, .7) * .9, .035 + r() * .03); }
    for (const f of coins.plan.F) { if (t < f.t || t > f.end + 1.6) continue;
      for (let k = Math.floor(f.t * 45); k <= Math.min(f.end, t) * 45; k++) { const r = hr(55, k), a = t - k / 45, life = .9 + r() * .9; if (a < 0 || a > life) continue; const rr = Math.sqrt(r()) * 2.2, th = r() * 6.28;
        ballistic([FURN.x + Math.cos(th) * rr, 5.6, FURN.z + Math.sin(th) * rr], [(r() - .5) * 1.5, 3 + r() * 5, (r() - .5) * 1.5], a, -.4, p3); sparks.add(p3.x, p3.y, p3.z, Math.pow(1 - a / life, .8) * .8, .05 + r() * .04); }
      for (let i = 0; i < f.n; i++) { const td = f.t + i * .3, a = t - td; if (a < 0 || a > .8) continue; for (let j = 0; j < 9; j++) { const r = hr(i + 300, j), life = .4 + r() * .4; if (a > life) continue;
        ballistic([f.sink.x, 5.5, f.sink.z], [(r() - .5) * 3, 2 + r() * 3.5, (r() - .5) * 3], a, 9.8, p3); sparks.add(p3.x, Math.max(5.45, p3.y), p3.z, 1 - a / life, .06); } } }
    sparks.end(); sparks.pts.material.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    // 蒸汽
    steam.begin();
    const puff = (seed, t0, o, v, life, s0, s1, al) => { const a = t - t0; if (a < 0 || a > life) return; const u = a / life;
      steam.add(o[0] + v[0] * a * (1 - u * .4), o[1] + v[1] * a * (1 - u * .3), o[2] + v[2] * a * (1 - u * .4), al * Math.sin(Math.PI * Math.min(1, u * 1.4 + .05)) * (1 - u), s0 + (s1 - s0) * Math.sqrt(u)); };
    impacts.forEach((ti, ei) => { for (let i = 0; i < 26; i++) { const r = hr(ei + 400, i), side = i % 2 ? 1 : -1;
      if (i < 12) puff(0, ti + r() * .3, [PRESS.x + 3.3, 12.6, PRESS.z - 1.2], [(r() - .5) * .8, 1.4 + r() * 1.6, (r() - .5) * .8], 2.4 + r() * 1.6, .5, 2.6, .5);
      else puff(0, ti + .02 + r() * .15, [PRESS.x + side * 2.3, 2.6, PRESS.z + .8], [side * (1.8 + r() * 1.6), .3 + r() * .6, .6 + r() * .9], 1.2 + r() * .8, .3, 1.5, .45); } });
    for (let k = Math.floor((t - 4.5) * 5); k <= t * 5; k++) { const r = hr(91, k + 5000), th = r() * 6.28; puff(0, k / 5, [FURN.x + Math.cos(th) * 2.9, 5.9, FURN.z + Math.sin(th) * 2.9], [(r() - .5) * .4, .9 + r() * .7, (r() - .5) * .4], 3 + r() * 1.5, .6, 2.6, .22); }
    for (let k = Math.floor((t - 4.5) * 3); k <= t * 3; k++) { const r = hr(92, k + 5000); puff(0, k / 3, [FURN.x - 5 + r() * 1.5, .15, FURN.z + 8 + r()], [(r() - .5) * .3, .45 + r() * .3, (r() - .5) * .3], 4.5, .6, 2.2, .14); }
    if (t > shiftT - .1 && t < shiftT + 5) for (let k = Math.floor(shiftT * 40); k <= Math.min(t, shiftT + 2.3) * 40; k++) { const r = hr(93, k); puff(0, k / 40, [R.whistle.position.x, R.whistle.position.y + .45, R.whistle.position.z + .1], [(r() - .5) * 1.2, 5 + r() * 4, .4 + r() * 1.2], 1.6 + r() * .9, .35, 2.6, .8); }
    steam.end(); steam.pts.material.uniforms.uScale.value = sparks.pts.material.uniforms.uScale.value;
    return { shake, k };
  }
  function update(dt, { t: forceT, shot: forceShot } = {}) {
    if (forceT != null) tau = forceT; else tau += dt;
    if (forceShot !== undefined) shot = forceShot;
    const t = tau, fx = effects(t);
    coins.update(t); workers.update(t, dt, fx.k);
    const P = shot ? SHOTS[shot] : directorPose(t, pose);
    camera.position.set(...P.pos); tmp.set(...P.tgt); camera.lookAt(tmp);
    if (!shot && fx.shake > .01) { camera.position.x += Math.sin(t * 61) * .06 * fx.shake; camera.position.y += Math.sin(t * 47) * .05 * fx.shake; }
    if (camera.fov !== P.fov) { camera.fov = P.fov; camera.updateProjectionMatrix(); }
    hud.update(t, camera, shot);
  }
  return { scene, camera, update, hud, get tau() { return tau; } };
}

// ---------- 场所 HUD：造币厂记分牌、流水、详情卡、换班报表（DOM） ----------
const FEED = [
  { at: -99, time: '21:46:30', kind: 'burn', amount: 8750, reason: null },
  { at: -99, time: '21:47:02', kind: 'mint', amount: 3200, reason: null, minter: '未知铸造方 #4' },
  { at: -99, time: '21:47:41', kind: 'mint', amount: 120000, reason: 'vault', minter: '未知铸造方 #1' },
  { at: -99, time: '21:48:20', kind: 'burn', amount: 64000, reason: 'bridge' },
  { at: -99, time: '21:49:35', kind: 'burn', amount: 12500, reason: 'other' },
  { at: -99, time: '21:49:40', kind: 'mint', amount: 42000, reason: 'vault', minter: '未知铸造方 #1' },
  { at: -99, time: '21:49:44', kind: 'mint', amount: 9800, reason: 'other', minter: '未知铸造方 #3' },
  { at: 2.25, time: '21:49:51', kind: 'mint', amount: 250000, reason: 'bridge', minter: '未知铸造方 #2', big: true },
  { at: 7.2, time: '21:49:56', kind: 'burn', amount: 180000, reason: 'vault', big: true },
  { at: 11.0, divider: '第 143 班 · 21:50 开工' },
];
const CARDS = [
  { from: 2.25, to: 6.9, anchor: [PRESS.x + .6, 3.2, PRESS.z + 2.2], kind: 'mint', title: '铸造 · MINT', amount: '+250,000 USDC', rows: [
    ['接收方', '0x7a3f…c41e'], ['铸造方', '未知铸造方 #2'], ['原因', '<i style="--c:#4aa8ff"></i>跨链入城 → 跨链桥带'], ['证据', '同一交易含 CCTP MintAndWithdraw 日志'],
    ['交叉校验', '✓ Mint 事件与零地址 Transfer 一致'], ['交易', '0x9c1e…7b20 · #34,469,388'], ['映射', '硬币 12 枚 = ⌈log10 250,000⌉ × 2']] },
  { from: 7.2, to: 10.7, anchor: [FURN.x - 2.2, 6.2, FURN.z + 2.4], kind: 'burn', title: '销毁 · BURN', amount: '−180,000 USDC', rows: [
    ['销毁方', '0x51d0…a9f3'], ['原因', '<i style="--c:#e8b04a"></i>金库转出 → 金库带'], ['证据', '同一交易含 Gateway GatewayBurned 日志'],
    ['交叉校验', '✓ Burn 事件与零地址 Transfer 一致'], ['交易', '0x3b8a…e612 · #34,469,397'], ['映射', '火焰 6.0 米 = 1.15 × log10 180,000']] },
];
function buildHud(host) {
  const el = document.createElement('div'); el.id = 'vn'; host.append(el);
  el.innerHTML = `
    <div class="vn-tl g"><div class="vn-crumb"><span>Arc 不夜城</span><em>›</em><span>金融区</span><em>›</em><b>造币厂</b></div>
      <h2>造币厂 <small>THE MINT</small></h2><p>钱从哪里来、到哪里去 · 冲压机落下 = 铸造，熔炉蓝焰 = 销毁</p>
      <div class="vn-chip"><i></i>USDC · EURC 铸销<em>示意数据</em></div></div>
    <div class="vn-score g">
      <div class="vn-shift"><b data-k="no"></b><span data-k="span"></span><span class="vn-left">剩余 <b data-k="remain"></b></span></div>
      <div class="vn-cell mint"><span>本班次铸造</span><b data-k="mint"></b><small data-k="mintN"></small></div>
      <div class="vn-cell burn"><span>本班次销毁</span><b data-k="burn"></b><small data-k="burnN"></small></div>
      <div class="vn-cell net"><span>净发行</span><b data-k="net"></b><small>铸造 − 销毁</small></div>
      <div class="vn-cell page"><span>本页累计净发行</span><b data-k="page"></b><small>进场以来</small></div></div>
    <aside class="vn-feed g"><h4>流水<span>本班次 · 点开看交易</span></h4><ol></ol></aside>
    <div class="vn-ln"></div><div class="vn-card g"></div>
    <div class="vn-toast"><i></i>汽笛 · 换班<b>第 142 班 → 第 143 班</b></div>
    <div class="vn-report g"><div class="k">班次报表 · SHIFT REPORT</div><h3>第 142 班 <small>21:40–21:50</small></h3>
      <div class="r"><span>铸造</span><b>24 笔 · 1,862,400</b></div><div class="r"><span>销毁</span><b>18 笔 · 1,140,200</b></div>
      <div class="r"><span>净发行</span><b class="pos">+722,200</b></div><div class="r"><span>最大一炉</span><b>180,000</b></div>
      <div class="bar"><i style="--w:41%;--c:#4aa8ff"></i><i style="--w:33%;--c:#e8b04a"></i><i style="--w:18%;--c:#9aa3ad"></i><i style="--w:8%;--c:#5a6270"></i></div>
      <div class="lg"><span style="--c:#4aa8ff">跨链桥 41%</span><span style="--c:#e8b04a">金库 33%</span><span style="--c:#9aa3ad">其他 18%</span><span style="--c:#5a6270">待识别 8%</span></div>
      <div class="r"><span>铸造方排行</span><b>#1 46% · #2 31% · 其余 23%</b></div></div>
    <div class="vn-rule">硬币数 = ⌈log10(金额)⌉ × 2（上限 20） · 火焰高度 ∝ log10(金额) · 每 10 分钟一班</div>`;
  const $ = (s) => el.querySelector(s), K = {}; el.querySelectorAll('[data-k]').forEach((n) => { K[n.dataset.k] = n; });
  const ol = $('.vn-feed ol'), card = $('.vn-card'), ln = $('.vn-ln'), toast = $('.vn-toast'), report = $('.vn-report');
  const reasonChip = (r, kind) => (r ? `<i style="--c:${REASON[r][2]}">${REASON[r][3][kind]}</i>` : '<i class="u">待识别</i>'); // 标签写原因（跨链入城 / 金库转出 …），颜色对应传送带
  const items = FEED.map((f) => { const li = document.createElement('li');
    li.innerHTML = f.divider ? `<em>${f.divider}</em>` : `<time>${f.time}</time><b class="${f.kind}">${f.kind === 'mint' ? '铸' : '销'}</b><span class="amt">${f.kind === 'mint' ? '+' : '−'}${fmt(f.amount)}</span>${reasonChip(f.reason, f.kind)}<small>${f.minter || (f.kind === 'burn' ? '销毁方 0x…' : '')}</small>`;
    if (f.divider) li.className = 'div'; if (f.big) li.classList.add('big'); ol.prepend(li); return [f, li]; });
  let lastCard = null, last = {};
  const set = (k, v) => { if (last[k] !== v) { K[k].textContent = v; last[k] = v; } };
  const v3 = new THREE.Vector3();
  return {
    el, show(on = true) { el.classList.toggle('on', on); document.body.classList.toggle('venue', on); el.style.opacity = on ? 1 : 0; },
    /** 切入 / 退出过渡里按进度淡入淡出（录像用虚拟时钟，不能靠 CSS transition） */
    fade(k) { el.style.opacity = k; },
    update(t, cam, shot) {
      const S = shiftState(t), net = S.mint - S.burn;
      set('no', `第 ${S.no} 班`); set('span', S.span); set('remain', hms(Math.max(0, S.remain)).slice(3)); set('mint', S.mint ? '+' + fmt(S.mint) : '0'); set('burn', S.burn ? '−' + fmt(S.burn) : '0');
      set('mintN', `${S.mintN} 笔`); set('burnN', `${S.burnN} 笔`); set('net', net ? sgn(net) : '0'); set('page', sgn(S.page));
      K.net.className = net >= 0 ? 'pos' : 'neg';
      let shown = 0; for (let i = items.length - 1; i >= 0; i--) { const [f, li] = items[i], on = t >= f.at && shown < 7; if (on) shown++; li.style.display = on ? '' : 'none'; li.classList.toggle('fresh', on && t - f.at < 2.5); } // 只显示最近 7 条
      // 详情卡、换班提示、班次报表的淡入淡出都按场所时间 τ 计算（截图、录像结果确定）
      const fadeIn = (a, b, d = .35) => Math.max(0, Math.min(1, (t - a) / d, (b - t) / d));
      const c = CARDS.find((x) => t >= x.from && t < x.to);
      if (c) { const k = fadeIn(c.from, c.to); card.style.opacity = k; card.style.transform = `translateY(${(1 - k) * 8}px)`; ln.style.opacity = k; }
      if (c !== lastCard) { lastCard = c; card.classList.toggle('on', !!c); ln.classList.toggle('on', !!c);
        if (c) card.innerHTML = `<div class="hd ${c.kind}"><span>${c.title}</span><b>${c.amount}</b></div>${c.rows.map(([k, v]) => `<div class="r"><span>${k}</span><b>${v}</b></div>`).join('')}<div class="ft">链上可查 · 映射规则见设计 §3.2 · 示意数据</div>`; }
      if (c) { v3.set(...c.anchor).project(cam); const ax = (v3.x + 1) / 2 * innerWidth, ay = (1 - v3.y) / 2 * innerHeight, w = 318, right = ax < innerWidth * .52;
        let cx = right ? Math.min(ax + 70, innerWidth - 360 - w) : Math.max(24, ax - 70 - w), cy = Math.min(Math.max(150, ay - 150), innerHeight - 330);
        const fixed = !!shot; if (fixed) { cx = 24; cy = shot === 'furnace' ? 210 : innerHeight - 300; } // 截图机位：详情卡固定在左侧，用引线连到场景里的位置 // 总览：详情卡放左下角，用引线连到场景里的位置
        card.style.left = cx + 'px'; card.style.top = cy + 'px';
        const ex = right && !fixed ? cx : cx + w, ey = cy + 26, dx = ax - ex, dy = ay - ey; ln.style.left = ex + 'px'; ln.style.top = ey + 'px'; ln.style.width = Math.hypot(dx, dy) + 'px'; ln.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; }
      const S0 = EVENT_AT.shift, kt = fadeIn(S0, S0 + 4.2), kr = fadeIn(S0 + .4, S0 + 9, .45);
      toast.style.opacity = kt; toast.style.transform = `translate(-50%,${(kt - 1) * 8}px)`; report.style.opacity = kr; report.style.transform = `translateX(${(kr - 1) * 14}px)`;
    } };
}
