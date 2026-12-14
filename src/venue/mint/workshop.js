// 车间设备和运输路径使用同一组锚点。静态生产线与高跨屋架分批绘制。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../render/textures.js';
import { canvasTexture, localizedCanvasTexture } from '../scene-kit.js';
import { lang, t } from '../../world/i18n-city.js';
import { formatSummaryAmount as fmt } from '../amount.js';

// ---------- 尺寸（米）：厂房 60 × 61 × 26，原点在地面中心，后墙 z = -22 ----------
const HW = 30, BACK = -22, FRONT = 39, ROOF = 26;
const BELT_Y = 1.0, BELT_V = 2.4;                 // 传送带面高度、带速
const PRESS = new THREE.Vector3(-13, 0, -4.5);    // 冲压机
const FURN = new THREE.Vector3(13.2, 0, -8);      // 熔炉（坩埚式，炉口高 5.6 米）
const EURC = new THREE.Vector3(21, 0, -2.5);      // EURC 小炉子
const HOLES = { bridge: -8, vault: -1.5, other: 4.5 }; // 后墙三个墙洞的 x
const CROSS = { z: -.8, x0: -9.6, x1: 5.6 };      // 主传送带（沿 +x 走）
const LIP = new THREE.Vector3(FURN.x - 2.75, 5.95, FURN.z + .4); // 斜坡传送带顶端（坩埚边）
const CHUTE = [new THREE.Vector3(PRESS.x + 1.8, 2.5, PRESS.z + 2.9), new THREE.Vector3(PRESS.x + 3.5, BELT_Y + .06, CROSS.z)]; // 冲压机出币槽：上口、落到主传送带的位置
const REASON = { bridge: ['跨链桥', 'BRIDGE', '#4aa8ff'], vault: ['金库', 'VAULT', '#e8b04a'], other: ['其他', 'OTHER', '#9aa3ad'] };

function cvs(w, h, draw, srgb = true, rep) {
  const { texture, redraw } = canvasTexture(w, h, draw);
  if (!srgb) texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 4;
  if (rep) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(...rep); }
  texture.userData.redraw = redraw;
  return texture;
}
function signCvs(w, h, paint) {
  const texture = localizedCanvasTexture(w, h, paint);
  texture.anisotropy = 4;
  return texture;
}

const sgn = (n) => (n >= 0 ? '+' : '−') + fmt(Math.abs(n));
const STD = (o) => new THREE.MeshStandardMaterial(o);
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = false) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m; }
const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function merge(parts) {
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return geometry;
}

// 边缘露出较亮的金属，内部保留不规则的拉丝和氧化痕迹。
function metalSurface() {
  const random = rng(57), size = 128;
  const values = new Uint8Array(size * size);
  for (let i = 0; i < values.length; i++) values[i] = random() * 90;
  function bake(rough) {
    return cvs(size, size, (ctx, w, h) => {
      const image = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const worn = Math.min(x, y, w - 1 - x, h - 1 - y) < 1 + values[i] * .05;
        const v = rough ? (worn ? 85 : 173) + values[i] * .6 : (worn ? 239 : 167) + values[i] * .15;
        image.data.set([v, v, v, 255], i * 4);
      }
      ctx.putImageData(image, 0, 0);
    }, !rough);
  }
  return { map: bake(false), roughnessMap: bake(true) };
}

function brickNormal(map) {
  const { width, height } = map.image;
  const { data } = map.image.getContext('2d').getImageData(0, 0, width, height);
  const sample = (x, y) => data[4 * (((y + height) % height) * width + (x + width) % width)];
  return cvs(width, height, ctx => {
    const image = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const dx = (sample(x - 1, y) - sample(x + 1, y)) / 48;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) / 48;
      const n = Math.hypot(dx, dy, 1);
      image.data.set([128 + dx / n * 127, 128 + dy / n * 127, 128 + 127 / n, 255], (y * width + x) * 4);
    }
    ctx.putImageData(image, 0, 0);
  }, false, [1, 1]);
}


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
    for (let i = 0; i < 13; i++) {
      const x = r() * w, y = r() * h, size = 30 + r() * 100;
      const damp = g.createRadialGradient(x, y, 0, x, y, size);
      damp.addColorStop(0, 'rgba(17,14,12,.27)');
      damp.addColorStop(1, 'rgba(17,14,12,0)');
      g.fillStyle = damp;
      g.fillRect(x - size, y - size, size * 2, size * 2);
    }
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
function coinFace(symbol) { // 中性图案：同心环 + 一圈点 + “USDC”字样，没有任何机构标志
  return cvs(256, 256, (g) => {
    const gr = g.createRadialGradient(110, 100, 10, 128, 128, 128); gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(.7, '#c5ccd4'); gr.addColorStop(1, '#8d97a2'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(70,80,95,.7)'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke();
    g.fillStyle = 'rgba(70,80,95,.65)'; for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; g.beginPath(); g.arc(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102, 2.4, 0, 7); g.fill(); }
    g.fillStyle = '#3d4a5c'; g.font = '800 58px "Helvetica Neue",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(symbol, 128, 132);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText(symbol, 126, 129);
  });
}
function milled() { return cvs(256, 16, (g, w, h) => { for (let x = 0; x < w; x += 4) { g.fillStyle = x % 8 ? '#9aa4ae' : '#5d6670'; g.fillRect(x, 0, 4, h); } }, true, [6, 1]); }
function beltTex() { return cvs(64, 256, (g, w, h) => { g.fillStyle = '#1c1d1f'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { g.fillStyle = '#2b2c2f'; g.fillRect(0, y, w, 5); } }, true, [1, 8]); }
const CN = '-apple-system,"PingFang SC","Hiragino Sans GB",sans-serif';
/** 净发行表盘：左红（回收）右绿（发行），±200 万满刻度，背光 */
function dialFace() { return cvs(512, 512, paintDial); }
export function paintDial(g) {
  g.save(); g.scale(.5, .5);
    const c = 512; g.fillStyle = '#efe6d2'; g.beginPath(); g.arc(c, c, 500, 0, 7); g.fill();
    const gr = g.createRadialGradient(c, c, 200, c, c, 500); gr.addColorStop(0, 'rgba(255,248,230,0)'); gr.addColorStop(1, 'rgba(90,70,40,.35)'); g.fillStyle = gr; g.beginPath(); g.arc(c, c, 500, 0, 7); g.fill();
    const A0 = -Math.PI / 2 - 2.36, A1 = -Math.PI / 2 + 2.36, R = 400;
    g.lineWidth = 44; g.strokeStyle = 'rgba(200,60,50,.85)'; g.beginPath(); g.arc(c, c, R, A0, -Math.PI / 2 - .02); g.stroke();
    g.strokeStyle = 'rgba(40,150,80,.85)'; g.beginPath(); g.arc(c, c, R, -Math.PI / 2 + .02, A1); g.stroke();
    g.strokeStyle = '#1b1712'; g.fillStyle = '#1b1712'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = -20; i <= 20; i++) { const a = -Math.PI / 2 + i / 20 * 2.36, l = i % 5 ? 26 : 56; g.lineWidth = i % 5 ? 4 : 9; g.beginPath(); g.moveTo(c + Math.cos(a) * (R - 30), c + Math.sin(a) * (R - 30)); g.lineTo(c + Math.cos(a) * (R - 30 - l), c + Math.sin(a) * (R - 30 - l)); g.stroke(); }
    g.font = `700 54px "Helvetica Neue",Arial`; [[-20, '−2M'], [-10, '−1M'], [0, '0'], [10, '+1M'], [20, '+2M']].forEach(([i, s]) => { const a = -Math.PI / 2 + i / 20 * 2.36; g.font = `700 ${i ? 40 : 60}px ${CN}`; g.fillText(s, c + Math.cos(a) * 270, c + Math.sin(a) * 270); });
    g.font = `800 66px ${CN}`; g.fillText(t('mintNet'), c, c + 170); g.font = `600 34px ${CN}`; g.fillStyle = '#5b5143'; g.fillText('USDC', c, c + 232);
  g.restore();
}
/** 读数牌：七段风格的数字（班次净发行） */
export function readout(tex, net) { tex.userData.redraw((g, w, h) => { g.fillStyle = '#0b0d0c'; g.fillRect(0, 0, w, h); g.font = `700 92px "SF Mono",Menlo,monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = net >= 0 ? '#59f08f' : '#ff6b5e'; g.shadowColor = g.fillStyle; g.shadowBlur = 18; g.fillText(sgn(net), w / 2, h / 2 + 4); }); }
/** 班次黑板：粉笔字 */
export function drawBoard(g, w, h, s) {
  g.fillStyle = '#1d2a24'; g.fillRect(0, 0, w, h);
  const r = rng(s.no); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(220,230,220,${r() * .05})`; g.fillRect(r() * w, r() * h, 20 + r() * 120, 2 + r() * 8); } // 擦过的粉笔灰
  g.fillStyle = 'rgba(240,244,236,.92)'; g.textBaseline = 'top'; g.font = `700 64px ${CN}`; g.fillText(t('mintShift', { n: s.no }), 50, 40);
  g.font = `500 40px ${CN}`; g.fillStyle = 'rgba(236,240,232,.75)'; g.fillText(s.span, 330, 58);
  g.strokeStyle = 'rgba(240,244,236,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(50, 128); g.lineTo(w - 50, 132); g.stroke();
  const row = (y, k, v, c) => { g.font = `600 46px ${CN}`; g.fillStyle = 'rgba(236,240,232,.85)'; g.fillText(k, 60, y, 248); g.font = `700 54px ${CN}`; g.fillStyle = c; g.fillText(v, 330, y - 4); };
  row(160, t('mintMinted'), fmt(s.mint), 'rgba(250,250,240,.95)');
  row(240, t('mintBurned'), fmt(s.burn), 'rgba(250,250,240,.95)');
  row(320, t('mintNet'), sgn(s.mint - s.burn), s.mint >= s.burn ? 'rgba(150,240,170,.95)' : 'rgba(255,160,150,.95)');
  g.font = `500 34px ${CN}`; g.fillStyle = 'rgba(236,240,232,.6)'; g.fillText(s.note, 60, 412);

}
/** 墙洞上方的灯箱 */
function holeSign(k) { const [zh, en, col] = REASON[k]; return signCvs(512, 160, (g, w, h) => { g.fillStyle = '#0c0f14'; g.fillRect(0, 0, w, h); g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = col; g.font = `800 76px ${CN}`; g.textBaseline = 'middle'; g.fillText('⇄ ' + (lang() === 'zh' ? zh : en), 34, h / 2, w - 68); }); }
/** LED 走字条：大额铸销 */
function ledTex() { return cvs(2048, 96, () => {}, true); }
export function drawLed(tex, items) { tex.userData.redraw((g, w, h) => { g.fillStyle = '#050607'; g.fillRect(0, 0, w, h); g.font = `700 60px ${CN}`; g.textBaseline = 'middle'; let x = 30; for (const [s, c] of items) { g.fillStyle = c; g.fillText(s, x, h / 2 + 3); x += g.measureText(s).width + 90; } }); }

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
        float body = (1. - smoothstep(.12 + .63 * n, .94, y + .24 * n2)) * smoothstep(0., .08, y);
        body *= mix(.4, 1., smoothstep(.19, .70, n2));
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
  const heat = kind === 'heat';
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: spark ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 800 }, uC: { value: new THREE.Color(spark ? '#ffd9a0' : heat ? '#e2ba7c' : '#b3a593') } },
    vertexShader: `attribute float aA, aS; varying float vA, vS; uniform float uScale; void main(){ vA = aA; vS = aS; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = max(1.5, aS * uScale / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: spark
      ? `uniform vec3 uC; varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (vA <= 0.) discard; vec3 c = mix(vec3(2.4, .7, .15), vec3(3.2, 2.6, 1.6), vA); gl_FragColor = vec4(c * vA * exp(-r * r * 5.), 1.); }`
      : heat ? `uniform vec3 uC; varying float vA, vS; ${NOISE}
          void main(){ vec2 p = gl_PointCoord - .5; float wave = sin(p.y * 33. + vS * 10. + fbm(p * 7.) * 4.);
            float w = max(0., 1. - length(p * vec2(3., 1.9))); gl_FragColor = vec4(uC, .19 * vA * w * (wave + 1.)); }`
      : `uniform vec3 uC; varying float vA, vS; ${NOISE} void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; if (vA <= 0.) discard; float n = fbm(q * 4. + vS * 7.);
          gl_FragColor = vec4(uC, vA * (1. - smoothstep(.2, 1., r + .35 * n)) * .7); }` });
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
function inst(geo, mat, list, cast = false) { // list: [x, y, z, ry, sx, sy, sz, color?]
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach((L, i) => { o.position.set(L[0], L[1], L[2]); o.rotation.set(0, L[3] || 0, 0); o.scale.set(L[4] ?? 1, L[5] ?? 1, L[6] ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (L[7]) m.setColorAt(i, c.set(L[7])); });
  m.castShadow = cast; m.receiveShadow = true; return m;
}
export function buildHall(scene) {
  const R = {};
  const { map, rough } = concrete();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, FRONT - BACK).rotateX(-Math.PI / 2).translate(0, 0, (FRONT + BACK) / 2), STD({ map, roughnessMap: rough, roughness: .92, metalness: .18, envMapIntensity: 1.1 }));
  floor.receiveShadow = true; scene.add(floor);
  const B = brick(); B.repeat.set(1, 1); const brickM = STD({ map: B, normalMap: brickNormal(B), roughness: .95 });
  const corr = corrugated(); corr.repeat.set(1, 1); const corrM = STD({ map: corr, roughness: .62, metalness: .45 });
  const winTex = cvs(512, 128, (g, w, h) => { const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#607f9e'); sky.addColorStop(1, '#182a43'); g.fillStyle = sky; g.fillRect(0, 0, w, h); const r = rng(4); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,${170 + r() * 60 | 0},90,${r() * .5})`; g.fillRect(r() * w, h * .55 + r() * h * .4, 2 + r() * 4, 2); } g.fillStyle = '#15181c'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 6, h); g.fillRect(0, 0, w, 6); g.fillRect(0, h / 2 - 3, w, 6); g.fillRect(0, h - 6, w, 6); });
  const winM = new THREE.MeshStandardMaterial({ map: winTex, emissiveMap: winTex, emissive: new THREE.Color('#ffffff').multiplyScalar(.95), roughness: .2, metalness: .3 }); // 高窗：外面是城市夜色（远处零星窗灯）
  const walls = new THREE.Group();
  // 后墙（三个墙洞 3.4 × 3.2 米）
  const hx = Object.values(HOLES), hw = 1.7, hh = 3.2;
  let x0 = -HW; for (const x of hx) { walls.add(wallPlane(x0, x - hw, 0, 7, BACK, '+z', brickM, 16, 8)); walls.add(wallPlane(x - hw, x + hw, hh, 7, BACK, '+z', brickM, 16, 8)); x0 = x + hw; }
  walls.add(wallPlane(x0, HW, 0, 7, BACK, '+z', brickM, 16, 8));
  for (const [c, n, L] of [[BACK, '+z', HW], [-HW, '+x', null], [HW, '-x', null], [FRONT, '-z', HW]]) {
    const a0 = L ? -HW : BACK, a1 = L ? HW : FRONT, cc = n === '-z' ? FRONT : c;
    if (n !== '+z') walls.add(wallPlane(a0, a1, 0, 7, cc, n, brickM, 16, 8));
    walls.add(wallPlane(a0, a1, 7, 16.2, cc, n, corrM, 3.5, 5));
    walls.add(wallPlane(a0, a1, 16.2, 21.3, cc, n, winM, 8, 2.6));
    walls.add(wallPlane(a0, a1, 21.3, ROOF, cc, n, corrM, 3.5, 3));
  }
  // 墙洞里：深色通道 + 透明门帘条
  const tunnelM = STD({ color: '#0a0a0b', roughness: 1 });
  for (const x of hx) { const t = mesh(BOX(3.4, 3.2, 4), tunnelM, x, 1.6, BACK - 2.1, false); t.material = tunnelM; walls.add(t); }
  scene.add(walls);
  const roofM = STD({ color: '#141518', roughness: .8, metalness: .4 });
  scene.add(mesh(new THREE.PlaneGeometry(2 * HW, FRONT - BACK).rotateX(Math.PI / 2).translate(0, ROOF, (FRONT + BACK) / 2), roofM, 0, 0, 0, false));
  // 钢柱 + 屋架（桁架实例化）
  const wornMetal = metalSurface();
  const steelPaint = STD({ ...wornMetal, color: '#2f3944', roughness: .55, metalness: .5 });
  const cols = []; for (let z = BACK + .6; z <= FRONT; z += 7.5) { cols.push([-HW + .45, 12.45, z], [HW - .45, 12.45, z]); }
  for (const x of [-22.5, -15, -4.85, 1.5, 9, 15, 22.5]) cols.push([x, 12.45, BACK + .45]); // 后墙立柱避开三个墙洞和标牌
  scene.add(inst(BOX(.83, 24.9, .83), steelPaint, cols));
  const tg = []; tg.push(BOX(60, .35, .3).translate(0, 21.8, 0), BOX(60, .35, .3).translate(0, 25.6, 0));
  for (let x = -27; x <= 27; x += 3) { tg.push(BOX(.23, 3.8, .23).translate(x, 23.7, 0)); const d = BOX(.19, 4.9, .19); d.rotateZ((x / 3) % 2 ? .67 : -.67); d.translate(x + 1.5, 23.7, 0); tg.push(d); }
  const truss = merge(tg); scene.add(inst(truss, steelPaint, [-18, -10.5, -3, 4.5, 12, 19.5, 27, 34.5].map((z) => [0, 0, z]), false));
  // 天车（黄色桥架、小车、吊钩）
  const yellow = STD({ color: '#c99418', roughness: .5, metalness: .35 });
  const trolleyX = -6.15;
  const crane = new THREE.Group(); crane.add(mesh(BOX(58.4, 1.1, .9), yellow, 0, 12.8, 2), mesh(BOX(1.4, .9, 3.2), yellow, -28.6, 12.8, 2), mesh(BOX(1.4, .9, 3.2), yellow, 28.6, 12.8, 2), mesh(BOX(2.4, 1.2, 2.2), steelPaint, trolleyX, 13.9, 2));
  // 桥架行走范围覆盖后半线，吊钩留在设备间的净空内。
  crane.position.set(0, 7.3, -13);
  const darkSteel = STD({ ...wornMetal, color: '#3b4146', roughness: .45, metalness: .8 });
  for (const dz of [-.3, .3]) crane.add(mesh(new THREE.CylinderGeometry(.03, .03, 7.4), darkSteel, trolleyX, 9.6, 2 + dz, false));
  crane.add(mesh(BOX(.9, 1.1, .7), yellow, trolleyX, 5.6, 2), mesh(new THREE.TorusGeometry(.42, .1, 8, 18, Math.PI * 1.4), darkSteel, trolleyX, 4.6, 2));
  scene.add(crane, mesh(BOX(.4, .5, 60), darkSteel, -28.8, 19.6, 8, false), mesh(BOX(.4, .5, 60), darkSteel, 28.8, 19.6, 8, false));
  const beamMark = new THREE.MeshBasicMaterial({ color: '#6b4e27' });
  crane.add(inst(BOX(.44, .64, .09), beamMark,
    Array.from({ length: 22 }, (_, i) => [-25.5 + i * 2.4, 12.52, 2.48]), false));
  // 高天车灯及钠灯光源
  const lamps = []; for (const z of [-14, -3, 8, 19, 30]) for (const x of [-22, -11, 0, 11, 22]) lamps.push([x, 21.5, z]);
  scene.add(inst(new THREE.CylinderGeometry(.32, .85, .8, 20, 1, true), darkSteel, lamps, false));
  scene.add(inst(new THREE.CircleGeometry(.78, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc795').multiplyScalar(2.35) }), lamps.map((l) => [l[0], l[1] - .38, l[2]]), false));
  const sod = '#ffa652';
  for (const [x, z] of [[-16, -8], [4, -14], [18, 4]]) { const L = new THREE.PointLight(sod, 135, 48, 2); L.position.set(x, 13.2, z); scene.add(L); }
  const key = new THREE.SpotLight('#ffe0bf', 410, 60, 1.05, .75, 2); key.position.set(-2, 16.4, 8); key.target.position.set(0, 0, -6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .03; key.shadow.camera.near = 4; key.shadow.camera.far = 40; scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight('#a7bbd6', '#635952', .78));
  // 地面标线：黄色人行通道 + 冲压机周围的警示斑马线
  const lineM = STD({ color: '#b9891c', roughness: .75, polygonOffset: true, polygonOffsetFactor: -2 });
  const lg = []; for (const z of [3.4, 4.4]) lg.push(new THREE.PlaneGeometry(56, .14).rotateX(-Math.PI / 2).translate(0, .012, z));
  for (const x of [-27.5, 27.5]) lg.push(new THREE.PlaneGeometry(.14, 40).rotateX(-Math.PI / 2).translate(x, .012, 1));
  scene.add(mesh(merge(lg), lineM, 0, 0, 0, false));
  const hz = hazard(), hzM = STD({ map: hz, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }), hg = [];
  for (const [w, d, x, z, r] of [[10, .5, PRESS.x, PRESS.z + 4, 0], [10, .5, PRESS.x, PRESS.z - 4, 0], [8.5, .5, PRESS.x - 5, PRESS.z, Math.PI / 2], [8.5, .5, PRESS.x + 5, PRESS.z, Math.PI / 2],
    [9, .5, FURN.x, FURN.z + 4.6, 0], [9, .5, FURN.x - 4.5, FURN.z, Math.PI / 2]]) hg.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(r).translate(x, .013, z));
  scene.add(mesh(merge(hg), hzM, 0, 0, 0, false));
  // 厂房边缘的散箱、气瓶及传送带护栏
  const crateM = STD({ color: '#ffffff', roughness: .85 }), r = rng(21), crates = [];
  for (let i = 0; i < 8; i++) {
    const size = .9 + r() * .7, z = -18 + i * 2.1 + r();
    crates.push([26.6 - r() * 1.2, size / 2, z, r() * .3, size, size, size,
      ['#5d4630', '#4a3a2a', '#394047', '#5a4a33'][i % 4]]);
  }
  scene.add(inst(BOX(1, 1, 1), crateM, crates));
  const cylM = STD({ color: '#ffffff', roughness: .4, metalness: .5 }), gas = [];
  for (let i = 0; i < 7; i++) gas.push([27.6 - (i % 2) * .5, .8, 10 + i * .55, 0, 1, 1, 1, ['#2c5e3a', '#7b1f1f', '#2b3c66'][i % 3]]);
  scene.add(inst(new THREE.CylinderGeometry(.22, .22, 1.6, 12), cylM, gas));
  const posts = []; for (let i = 0; i < 9; i++) posts.push([-11 + i * 2.75, .55, 2.2]);
  scene.add(inst(new THREE.CylinderGeometry(.09, .09, 1.1, 8), yellow, posts));
  scene.add(mesh(BOX(22, .08, .08), yellow, 0, 1.0, 2.2), mesh(BOX(22, .08, .08), yellow, 0, .55, 2.2));
  // 维修工作台
  const bench = new THREE.Group(); bench.add(mesh(BOX(1.2, .9, 3.2), STD({ color: '#3a3f44', roughness: .6, metalness: .5 }), -26.8, .45, 6), mesh(new THREE.CylinderGeometry(.28, .28, .1, 20).rotateX(Math.PI / 2), darkSteel, -26.5, 1.25, 5.2), mesh(BOX(.5, .35, .4), STD({ color: '#6b1d1d', roughness: .5 }), -26.5, 1.05, 5.5), mesh(BOX(1, 1.8, .6), STD({ color: '#7a2020', roughness: .5, metalness: .3 }), -26.9, .9, 8.4));
  scene.add(bench);
  // 管道：沿后墙一排保温管，接到熔炉排烟罩
  const pipeM = STD({ color: '#a7adb3', roughness: .45, metalness: .8 }), redM = STD({ color: '#7d1c17', roughness: .5, metalness: .3 });
  const pipes = (points, radius, material) => {
    const parts = [];
    for (let i = 1; i < points.length; i++) {
      const a = new THREE.Vector3(...points[i - 1]), b = new THREE.Vector3(...points[i]);
      const direction = b.clone().sub(a), centre = a.clone().lerp(b, .5);
      const pipe = new THREE.CylinderGeometry(radius, radius, direction.length() + radius * .8, 10);
      const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      parts.push(pipe.applyQuaternion(orientation).translate(centre.x, centre.y, centre.z));
      if (i < points.length - 1) parts.push(new THREE.SphereGeometry(radius, 10, 6).translate(b.x, b.y, b.z));
    }
    return mesh(merge(parts), material);
  };
  scene.add(pipes([[-29, 15.2, -21.2], [10, 15.2, -21.2], [14, 15.2, -18], [15, 15.2, -12]], .32, pipeM));
  scene.add(pipes([[-29, 9.4, -21.3], [29, 9.4, -21.3]], .14, redM),
    pipes([[5.5, 9.4, -21.3], [5.5, 12.3, -21.2]], .12, pipeM));
  R.whistle = mesh(new THREE.CylinderGeometry(.16, .22, .8, 12), STD({ color: '#b08a3c', roughness: .35, metalness: .9 }), 5.5, 12.65, -21.2, false); scene.add(R.whistle);
  // 两盏琥珀色旋转警示灯（换班时转）
  R.beacons = []; for (const x of [-7.5, 4.5]) {
    const b = new THREE.Group(); b.position.set(x, 8.4, BACK + .35);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3a2a10' }));
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(5, .8).translate(2.5, 0, 0), new THREE.MeshBasicMaterial({ color: '#ffae3a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = .12; b.add(dome, beam, mesh(BOX(.7, .16, .7), darkSteel, 0, -.06, 0, false)); scene.add(b); R.beacons.push({ dome, beam });
  }
  R.mats = { darkSteel, yellow, wornMetal };
  R.shadow = key;
  R.crane = crane;
  return R;
}

// 高窗的冷色补光与渐隐光柱共用入射方向。光柱不写入深度。
export function addWindowLight(scene) {
  const sky = new THREE.DirectionalLight('#b3d3ff', .95);
  sky.position.set(-29, 13, -6);
  sky.target.position.set(-7, 1, 0);
  scene.add(sky, sky.target);
  const { texture } = canvasTexture(64, 128, (ctx, w, h) => {
    const fade = ctx.createRadialGradient(w / 2, h / 4, 0, w / 2, h / 4, w / 2);
    fade.addColorStop(0, 'rgba(255,255,255,.9)');
    fade.addColorStop(.58, 'rgba(255,255,255,.32)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.scale(1, 2);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h / 2);
  });
  const material = new THREE.MeshBasicMaterial({
    map: texture, color: '#8bbcff', blending: THREE.AdditiveBlending,
    opacity: .13, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const beams = [-12, -5, 2].map(z => {
    const geometry = new THREE.PlaneGeometry();
    geometry.attributes.position.setXYZ(0, -29.6, 20.6, z);
    geometry.attributes.position.setXYZ(1, -29.6, 16.5, z);
    geometry.attributes.position.setXYZ(2, -11.5, 5.5, z + 2.8);
    geometry.attributes.position.setXYZ(3, -11.5, .3, z + 2.8);
    return geometry;
  });
  scene.add(mesh(merge(beams), material, 0, 0, 0, false));
}

// ---------- 机器：冲压机、熔炉、EURC 小炉、传送带、净发行表、黑板、灯箱、LED ----------
export function buildMachines(scene, R) {
  const M = {}, { darkSteel, yellow, wornMetal } = R.mats;
  const paint = STD({ ...wornMetal, color: '#517268', roughness: .5, metalness: .45 }), steel = STD({ ...wornMetal, color: '#a2adb7', roughness: .32, metalness: .9 });
  // 两道辅线使用同一套机架、热炉和有色滚筒，主线的收据动画仍走原有机器。
  const beds = [], towers = [], crossbars = [], furnaceBeds = [], jaws = [];
  const belt = [], edges = [], rollers = [], supports = [];
  for (const z of [-19, -11, 1, 9]) {
    if (z !== 1) {
      beds.push([-22.7, .52, z, 0, 6.1, 1.05, 4.5]);
      for (const x of [-24.85, -20.55]) towers.push([x, 4.18, z, 0, .92, 7.3, 2.1]);
      crossbars.push([-22.7, 8.10, z, 0, 5.9, 1.55, 3.4]);
      jaws.push([-22.7, 4.75, z, 0, 1.8, 2.45, 1.77]);
    }
    if (z !== -11) furnaceBeds.push([22.1, 1.25, z, 0, 1, 1, 1]);
  }
  for (const x of [-19.1, 17.55]) {
    belt.push([x, .86, -4.3, 0, 1.85, .32, 34.2]);
    for (const side of [-1, 1]) edges.push([x + side * .97, 1.05, -4.3, 0, .13, .12, 34.25]);
    for (let i = 0; i < 53; i++) rollers.push([x, 1.035, -20.95 + i * .64]);
    for (const z of [-19, -12, -5, 2, 9]) supports.push([x, .42, z, 0, 1.4, .88, .22]);
  }
  for (const [items, mat] of [[beds, darkSteel], [towers, paint], [crossbars, paint], [jaws, steel],
    [belt, darkSteel], [edges, yellow], [supports, darkSteel]]) scene.add(inst(BOX(1, 1, 1), mat, items));
  scene.add(inst(new THREE.CylinderGeometry(.12, .12, 1.8, 12).rotateZ(Math.PI / 2), yellow, rollers));
  const ember = new THREE.MeshBasicMaterial({ color: '#e7964c' });
  scene.add(inst(new THREE.CylinderGeometry(2.15, 1.67, 2.5, 24, 1, true), darkSteel, furnaceBeds),
    inst(new THREE.TorusGeometry(2.18, .19, 8, 32).rotateX(-Math.PI / 2), yellow,
      furnaceBeds.map(([x, y, z]) => [x, y + 1.3, z])),
    inst(new THREE.CircleGeometry(2.04, 24).rotateX(-Math.PI / 2), ember,
      furnaceBeds.map(([x, y, z]) => [x, y + 1.18, z])));
  // ---- 冲压机（正面朝 +z） ----
  const P = new THREE.Group(); P.position.copy(PRESS); scene.add(P);
  P.add(mesh(BOX(7.4, 1.4, 5.2), darkSteel, 0, .7, 0), mesh(BOX(4.6, .6, 3.4), steel, 0, 1.7, 0), mesh(BOX(1.7, .5, 1.7), steel, 0, 2.25, 0));
  for (const x of [-2.9, 2.9]) P.add(mesh(BOX(1.3, 8.6, 3.6), paint, x, 5.7, 0), mesh(new THREE.CylinderGeometry(.16, .16, 8.2, 10), steel, x * 1.28, 5.5, 1.5));
  P.children.forEach(child => { child.castShadow = true; });
  P.add(mesh(BOX(7.6, 2.5, 4.4), paint, 0, 11.25, 0), mesh(BOX(2.6, 1.4, 2), darkSteel, 0, 13.2, -.4));
  const hzS = STD({ map: hazard(), roughness: .7 }); hzS.map.repeat.set(6, 1); P.add(mesh(new THREE.PlaneGeometry(7.6, .5), hzS, 0, 10.3, 2.21, false), mesh(new THREE.PlaneGeometry(7.4, .4), hzS, 0, 1.2, 2.61, false));
  const plate = signCvs(512, 128, (g, w, h) => { g.fillStyle = '#1a1d1f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8b9198'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#d9dde0'; g.font = `800 58px ${CN}`; g.textBaseline = 'middle'; g.fillText(lang() === 'zh' ? '冲压 № 1' : 'PRESS № 1', 30, 64, 224); g.font = `600 30px "Helvetica Neue",Arial`; g.fillStyle = '#9aa3ab'; g.fillText(lang() === 'zh' ? '额定压力 · 800 吨' : 'FORCE · 800 t', 270, 66, w - 286); });
  const pressSign = mesh(new THREE.PlaneGeometry(3.2, .8), STD({ map: plate, roughness: .4, metalness: .6 }), 0, 11.6, 2.22, false);
  P.add(pressSign);
  M.ram = new THREE.Group(); M.ram.add(mesh(BOX(3.7, 1.9, 2.9), steel, 0, 0, 0), mesh(BOX(1.3, .7, 1.3), darkSteel, 0, -1.25, 0)); P.add(M.ram); M.ramTop = 8.5; M.ramLow = 4.0; M.ram.position.y = M.ramTop; M.ram.children[0].castShadow = true;
  M.fly = new THREE.Group(); M.fly.position.set(-4.3, 11, 0); P.add(M.fly);
  M.fly.add(mesh(new THREE.TorusGeometry(2.2, .28, 10, 40).rotateY(Math.PI / 2), darkSteel, 0, 0, 0), mesh(new THREE.CylinderGeometry(.5, .5, .7, 16).rotateZ(Math.PI / 2), steel, 0, 0, 0));
  for (let i = 0; i < 6; i++) { const sp = mesh(BOX(.14, 4.3, .22), darkSteel, 0, 0, 0); sp.rotation.x = i / 6 * Math.PI; M.fly.add(sp); }
  P.add(mesh(new THREE.CylinderGeometry(.28, .28, 6.5, 10), STD({ color: '#3d3f42', roughness: .4, metalness: .7 }), 2.6, 9.7, -1.9));
  // 指示灯（红 / 绿）与工作灯
  M.lamps = [new THREE.MeshBasicMaterial({ color: '#40ff7a' }), new THREE.MeshBasicMaterial({ color: '#ff3a2a' })];
  P.add(mesh(new THREE.SphereGeometry(.12, 10, 8), M.lamps[0], 2.95, 7.6, 1.85, false), mesh(new THREE.SphereGeometry(.12, 10, 8), M.lamps[1], 2.95, 7.25, 1.85, false));
  const work = new THREE.SpotLight('#ffe2b1', 115, 19, .69, .82, 2);
  work.position.set(-.6, 8, 5.3);
  work.target.position.set(0, 3.8, 0);
  P.add(work, work.target);
  M.flash = new THREE.PointLight('#ffcf8a', 0, 16, 2); M.flash.position.set(0, 2.8, 1); P.add(M.flash);
  // 操作台 + 出币槽
  const panelT = cvs(256, 128, (g, w, h) => { g.fillStyle = '#26292c'; g.fillRect(0, 0, w, h); [['#2bd36a', 40], ['#ffbf2a', 100], ['#e2382c', 160]].forEach(([c, x]) => { g.fillStyle = c; g.beginPath(); g.arc(x, 50, 18, 0, 7); g.fill(); }); g.fillStyle = '#9fd8ff'; g.fillRect(30, 84, 190, 26); });
  scene.add(mesh(BOX(.7, 1.15, .6), darkSteel, PRESS.x - 4.3, .58, PRESS.z + 3.8), mesh(new THREE.PlaneGeometry(.66, .4).rotateX(-.7), STD({ map: panelT, emissiveMap: panelT, emissive: '#ffffff', emissiveIntensity: .6, roughness: .4 }), PRESS.x - 4.3, 1.22, PRESS.z + 3.98, false));
  const [c0, c1] = CHUTE, dir = c1.clone().sub(c0), len = dir.length();
  const chute = mesh(BOX(1.1, .12, len + .4), STD({ color: '#4a4f55', roughness: .42, metalness: .85 }), (c0.x + c1.x) / 2, (c0.y + c1.y) / 2 - .1, (c0.z + c1.z) / 2); chute.lookAt(c1.x, c1.y - .1, c1.z); scene.add(chute);
  // ---- 熔炉（坩埚 + 排烟罩） ----
  const F = new THREE.Group(); F.position.copy(FURN); scene.add(F);
  const refr = brick(); refr.repeat.set(3, 1.2); const refrM = STD({ map: refr, color: '#c9b8a8', roughness: .95 });
  F.add(mesh(BOX(7.2, .8, 7.2), darkSteel, 0, .4, 0), mesh(new THREE.CylinderGeometry(3.0, 2.7, 4.8, 32, 1, true), refrM, 0, 3.2, 0));
  F.children[1].castShadow = true;
  for (const y of [1.4, 3.1, 4.8]) F.add(mesh(new THREE.TorusGeometry(3.0 - (5.6 - y) * .06 + .05, .12, 8, 48).rotateX(Math.PI / 2), darkSteel, 0, y, 0, false));
  F.add(mesh(new THREE.TorusGeometry(2.85, .26, 10, 48).rotateX(Math.PI / 2), STD({ color: '#3a1d10', emissive: '#ff5a14', emissiveIntensity: 1.6, roughness: .6 }), 0, 5.6, 0, false));
  M.molten = moltenMat(1); F.add(mesh(new THREE.CircleGeometry(2.7, 40).rotateX(-Math.PI / 2), M.molten, 0, 5.45, 0, false));
  F.add(mesh(new THREE.CylinderGeometry(1.4, 4.0, 2.4, 40, 1, true), STD({ color: '#202225', roughness: .55, metalness: .7, side: THREE.DoubleSide }), 0, 13.0, 0, false), mesh(new THREE.CylinderGeometry(1.15, 1.15, 3.2, 24, 1, true), darkSteel, 0, 15.6, 0, false));
  // 出铁口（正面朝 +z 的小口子，常亮橙光）
  F.add(mesh(new THREE.CircleGeometry(.42, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a22').multiplyScalar(3) }), 0, 1.7, 2.82, false), mesh(BOX(.5, .25, 1.4), darkSteel, 0, 1.4, 3.4));
  M.fireL = new THREE.PointLight('#ff7a2a', 140, 26, 2); M.fireL.position.set(0, 7.6, 0); F.add(M.fireL);
  M.blueL = new THREE.PointLight('#4a86ff', 0, 40, 2); M.blueL.position.set(0, 8.5, 1); F.add(M.blueL);
  const fg = new THREE.CylinderGeometry(.35, 2.5, 1, 24, 6, true).translate(0, .5, 0);
  M.flameIdle = mesh(fg, flameMat('#fff0c8', '#ff4d0a'), 0, 5.45, 0, false); M.flameIdle.scale.set(.9, 1.3, .9); M.flameIdle.material.uniforms.uK.value = .55; F.add(M.flameIdle);
  M.flameBlue = mesh(fg, flameMat('#e9f7ff', '#1d4dff'), 0, 5.45, 0, false); M.flameBlue.visible = false; F.add(M.flameBlue);
  M.flameCore = mesh(fg, flameMat('#ffffff', '#4fb2ff'), 0, 5.45, 0, false); M.flameCore.visible = false; F.add(M.flameCore);
  const fsign = signCvs(512, 128, (g, w, h) => { g.fillStyle = '#1a1d1f'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9dde0'; g.font = `800 58px ${CN}`; g.textBaseline = 'middle'; g.fillText(lang() === 'zh' ? '熔炉 USDC' : 'USDC FURNACE', 30, 64, 284); g.font = `600 28px "Helvetica Neue",Arial`; g.fillStyle = '#9aa3ab'; g.fillText(lang() === 'zh' ? '炉温 · 1,600 °C' : 'TEMP · 1,600 °C', 330, 66, w - 346); });
  F.add(mesh(new THREE.PlaneGeometry(2.6, .65), STD({ map: fsign, roughness: .4, metalness: .6 }), 0, .45, 3.62, false));
  // ---- EURC 小炉子 ----
  const E = new THREE.Group(); E.position.copy(EURC); scene.add(E);
  E.add(mesh(BOX(3.2, .5, 3.2), darkSteel, 0, .25, 0), mesh(new THREE.CylinderGeometry(1.35, 1.2, 2.6, 24, 1, true), refrM, 0, 1.8, 0));
  E.add(mesh(new THREE.TorusGeometry(1.36, .1, 8, 32).rotateX(Math.PI / 2), STD({ color: '#c9a23a', roughness: .35, metalness: .9 }), 0, 2.4, 0, false), mesh(new THREE.TorusGeometry(1.3, .1, 8, 32).rotateX(Math.PI / 2), STD({ color: '#2b54c9', roughness: .35, metalness: .7 }), 0, 1.2, 0, false));
  M.moltenE = moltenMat(.8); E.add(mesh(new THREE.CircleGeometry(1.2, 28).rotateX(-Math.PI / 2), M.moltenE, 0, 3.05, 0, false));
  M.flameE = mesh(new THREE.CylinderGeometry(.15, 1.0, 1, 18, 5, true).translate(0, .5, 0), flameMat('#fff3d0', '#3a6cff'), 0, 3.05, 0, false); M.flameE.scale.y = 1.2; M.flameE.material.uniforms.uK.value = .5; E.add(M.flameE);
  const eL = M.eLight = new THREE.PointLight('#ff9a4a', 25, 10, 2); eL.position.set(0, 4, 0); E.add(eL);
  const esign = signCvs(512, 128, (g, w, h) => { g.fillStyle = '#121a33'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9a23a'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#f0d58a'; g.font = `800 56px ${CN}`; g.textBaseline = 'middle'; g.fillText(lang() === 'zh' ? 'EURC 小炉' : 'EURC FURNACE', 30, 64, 317); g.font = `600 26px "Helvetica Neue",Arial`; g.fillStyle = '#9fb2e8'; g.fillText(lang() === 'zh' ? '欧元' : 'EURO', 363, 66, w - 379); });
  E.add(mesh(new THREE.PlaneGeometry(2.2, .55), STD({ map: esign, emissiveMap: esign, emissive: '#ffffff', emissiveIntensity: .35, roughness: .5 }), 0, .9, 1.62, false));
  // 带面、护边与支腿分别实例化；带纹在世界空间保持等距。
  const lanes = [{ a: [CROSS.x0, CROSS.z], b: [CROSS.x1 + .6, CROSS.z], w: 1.3 }];
  for (const [facility, x] of Object.entries(HOLES)) {
    lanes.push({ a: [x - .55, CROSS.z - .65], b: [x - .55, BACK - 1], w: .9, facility },
      { a: [x + .55, BACK - 1], b: [x + .55, CROSS.z - .65], w: .9, facility });
  }
  lanes.push({ a: [CROSS.x1 + .2, CROSS.z - .2], b: [LIP.x, LIP.z], w: 1.1, endY: LIP.y - .05 },
    { a: [CROSS.x1 + .6, CROSS.z], b: [EURC.x - 1.5, CROSS.z], w: 1.03 });
  const mats = [STD({ map: beltTex(), roughness: .85 }), yellow, darkSteel];
  const parts = [new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), BOX(1, 1, 1), BOX(1, 1, 1)];
  const actor = new THREE.Object3D(), top = [], rails = [], legs = [];
  function transform(list, x, y, z, sx, sy, sz, rotation) {
    actor.position.set(x, y, z); actor.scale.set(sx, sy, sz);
    actor.quaternion.copy(rotation); actor.updateMatrix(); list.push(actor.matrix.clone());
  }
  for (const { a, b, w, endY = BELT_Y } of lanes) {
    const dx = b[0] - a[0], dz = b[1] - a[1], dy = endY - BELT_Y, length = Math.hypot(dx, dz, dy);
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, y = BELT_Y + dy / 2;
    const direction = new THREE.Vector3(dx, dy, dz);
    const normal = new THREE.Vector3(-dz, 0, dx).normalize();
    const rotation = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(new THREE.Vector3(), direction.negate(), new THREE.Vector3(0, 1, 0)));
    transform(top, x, y, z, w, 1, length, rotation);
    for (const side of [-1, 1]) {
      const offset = normal.clone().multiplyScalar((w / 2 + .06) * side);
      transform(rails, x + offset.x, y + .04, z + offset.z, .09, .22, length, rotation);
      const count = Math.max(2, Math.round(length / 2.5));
      for (let i = 0; i <= count; i++) {
        const u = i / count, h = BELT_Y + dy * u - .05;
        transform(legs, a[0] + dx * u + offset.x, h / 2, a[1] + dz * u + offset.z,
          .1, h, .1, new THREE.Quaternion());
      }
    }
  }
  M.beltTargets = new Map();
  [top, rails, legs].forEach((transforms, i) => {
    const belt = new THREE.InstancedMesh(parts[i], mats[i], transforms.length);
    transforms.forEach((matrix, index) => belt.setMatrixAt(index, matrix));
    belt.receiveShadow = true;
    scene.add(belt);
    if (i < 2) M.beltTargets.set(belt, index => lanes[Math.floor(index / (i + 1))]?.facility);
  });
  M.belt = mats[0].map;
  mats[0].onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vMapUv.y += uv.y * (length(instanceMatrix[2].xyz) * .5 - 8.);`);
  };
  // ---- 墙洞灯箱 + LED 走字条 + 净发行表 ----
  const laneSigns = Object.entries(HOLES).map(([facility, x]) => {
    const texture = holeSign(facility);
    const face = mesh(new THREE.PlaneGeometry(2.9, .9), STD({
      map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: .9, roughness: .5,
    }), x, 4.15, BACK + .06, false);
    scene.add(face);
    return [facility, face, face];
  });
  M.led = ledTex(); M.led.wrapS = THREE.RepeatWrapping; M.led.repeat.set(.6, 1);
  scene.add(mesh(new THREE.PlaneGeometry(22, 1.0), new THREE.MeshBasicMaterial({ map: M.led, color: new THREE.Color(1.6, 1.6, 1.6) }), -1, 6.2, BACK + .06, false), mesh(BOX(22.4, 1.3, .2), darkSteel, -1, 6.2, BACK + .01, false));
  const G = new THREE.Group(); G.position.set(-1.5, 10.6, BACK + 1.0); scene.add(G); 
  const face = M.dial = dialFace();
  const dial = mesh(new THREE.CircleGeometry(3.3, 64), STD({ map: face, emissiveMap: face, emissive: '#ffe9c4', emissiveIntensity: .3, roughness: .5 }), 0, 0, .02, false);
  G.add(dial);
  G.add(mesh(new THREE.TorusGeometry(3.38, .22, 12, 64), steel, 0, 0, .05, false), mesh(new THREE.CylinderGeometry(3.55, 3.55, .3, 48).rotateX(Math.PI / 2), darkSteel, 0, 0, -.14, false));
  M.needle = new THREE.Group(); M.needle.position.z = .2; G.add(M.needle);
  M.needle.add(mesh(BOX(.12, 2.9, .05).translate(0, 1.2, 0), new THREE.MeshStandardMaterial({ color: '#b01a14', roughness: .4, metalness: .3 }), 0, 0, 0, false), mesh(new THREE.CylinderGeometry(.24, .24, .16, 20).rotateX(Math.PI / 2), steel, 0, 0, .05, false));
  M.read = cvs(512, 128, () => {}); G.add(mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshBasicMaterial({ map: M.read }), 0, -1.55, .06, false));
  // ---- 班次黑板（带轮子的立架，正对镜头） ----
  const BB = new THREE.Group(); BB.position.set(-4.6, 0, -11.2); BB.rotation.y = .1; scene.add(BB);
  M.board = cvs(1024, 512, () => {});
  const boardFace = mesh(new THREE.PlaneGeometry(4.6, 2.3), STD({ map: M.board, roughness: .9 }), 0, 3.2, .06, false);
  BB.add(boardFace);
  const wood = STD({ color: '#5a3c22', roughness: .7 }); BB.add(mesh(BOX(4.9, 2.6, .1), wood, 0, 3.2, 0), mesh(BOX(.12, 4.4, .12), darkSteel, -2.2, 2.2, -.1), mesh(BOX(.12, 4.4, .12), darkSteel, 2.2, 2.2, -.1), mesh(BOX(4.8, .1, .5), darkSteel, 0, .18, -.1));
  const bl = new THREE.PointLight('#ffd6a0', 10, 6, 2); bl.position.set(0, 5.2, 1.6); BB.add(bl, mesh(BOX(1.6, .14, .3), darkSteel, 0, 4.6, .3, false));
  M.wipe = mesh(new THREE.PlaneGeometry(.9, 2.3), new THREE.MeshBasicMaterial({ color: '#c9d1c9', transparent: true, opacity: 0, depthWrite: false }), 0, 3.2, .08, false); BB.add(M.wipe);
  M.facilities = [
    ['press', P, pressSign], ['dial', G, dial], ['board', BB, boardFace],
    ['furnace', F, F.children[1]], ['furnace', E], ...laneSigns,
  ];
  return M;
}

export function buildParticles(scene, kind, N) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), aA = new Float32Array(N), aS = new Float32Array(N);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(aA, 1)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  const pts = new THREE.Points(g, pointsMat(kind)); pts.name = kind; pts.frustumCulled = false; pts.renderOrder = kind === 'spark' ? 6 : 5; scene.add(pts);
  let n = 0;
  return { pts, begin() { n = 0; }, add(x, y, z, a, s) { if (n >= N) return; pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z; aA[n] = a; aS[n] = s; n++; },
    end() { g.setDrawRange(0, n); g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = g.attributes.aS.needsUpdate = true; } };
}

export { PRESS, FURN, EURC, HOLES, CROSS, CHUTE, BACK, BELT_Y, BELT_V, coinFace, milled };
