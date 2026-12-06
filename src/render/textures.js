// 程序生成的贴图：草皮颜色/法线、球网、号码、LED 文字（全部 canvas 生成，不下载外部资源）
import * as THREE from 'three';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

// 伪随机（可复现）
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** 草皮颜色贴图：割草条纹 + 斑驳 + 标线。场地 105×68，贴图覆盖 120×80 */
export function* pitchColor() {
  const W = 2400, H = 1600, [c, g] = canvas(W, H), sx = W / 120, X = (x) => (x + 60) * sx, Z = (z) => (z + 40) * sx, r = rng(7);
  g.fillStyle = '#17451d'; g.fillRect(0, 0, W, H);
  // 割草条纹：只沿长轴分段，固有明暗差保持很弱
  for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#226326' : '#205d24'; g.fillRect(X(-52.5) + (i * 105 * sx) / 20, Z(-34) - 2 * sx, (105 * sx) / 20 + 1, 72 * sx); }
  for (let i = 0; i < 90000; i++) {
    if (i && i % 6000 === 0) yield;
    g.fillStyle = r() < 0.5 ? 'rgba(8,30,8,.12)' : 'rgba(120,170,80,.07)';
    g.fillRect(r() * W, r() * H, 2 + r() * 3, 2 + r() * 3);
  }
  // 夜场光照不均：四座灯塔方向更亮
  for (const [cx, cz] of [[-40, -26], [40, -26], [-40, 26], [40, 26]]) { const gr = g.createRadialGradient(X(cx), Z(cz), 0, X(cx), Z(cz), 45 * sx); gr.addColorStop(0, 'rgba(255,255,230,.07)'); gr.addColorStop(1, 'rgba(255,255,230,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // 球门区草皮磨损
  for (const s of [-1, 1]) { const gr = g.createRadialGradient(X(s * 49), Z(0), 0, X(s * 49), Z(0), 7 * sx); gr.addColorStop(0, 'rgba(90,80,40,.28)'); gr.addColorStop(1, 'rgba(90,80,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  for (const x of [-41.5, 0, 41.5]) { const gr = g.createRadialGradient(X(x), Z(0), 0, X(x), Z(0), (x === 0 ? 3 : 1.8) * sx); gr.addColorStop(0, 'rgba(112,94,45,.34)'); gr.addColorStop(1, 'rgba(112,94,45,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // 标线
  g.strokeStyle = 'rgba(245,250,245,.92)'; g.lineWidth = 0.12 * sx; g.fillStyle = 'rgba(245,250,245,.92)';
  g.strokeRect(X(-52.5), Z(-34), 105 * sx, 68 * sx);
  g.beginPath(); g.moveTo(X(0), Z(-34)); g.lineTo(X(0), Z(34)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 9.15 * sx, 0, 7); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 0.3 * sx, 0, 7); g.fill();
  for (const s of [-1, 1]) {
    const gx = s * 52.5;
    g.strokeRect(Math.min(X(gx), X(gx - s * 16.5)), Z(-20.16), 16.5 * sx, 40.32 * sx);
    g.strokeRect(Math.min(X(gx), X(gx - s * 5.5)), Z(-9.16), 5.5 * sx, 18.32 * sx);
    g.beginPath(); g.arc(X(gx - s * 11), Z(0), 0.22 * sx, 0, 7); g.fill();
    // 禁区弧
    g.beginPath(); const a = Math.acos(5.5 / 9.15); s < 0 ? g.arc(X(gx - s * 11), Z(0), 9.15 * sx, -a, a) : g.arc(X(gx - s * 11), Z(0), 9.15 * sx, Math.PI - a, Math.PI + a); g.stroke();
    // 角球弧
    for (const zz of [-34, 34]) { g.beginPath(); g.arc(X(gx), Z(zz), 1 * sx, 0, 7); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** 草叶法线贴图（可平铺） */
export function grassNormal() {
  const N = 256, [c, g] = canvas(N, N), r = rng(11), img = g.createImageData(N, N), h = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) h[i] = r();
  for (let k = 0; k < 2; k++) for (let i = 0; i < N * N; i++) h[i] = (h[i] + h[(i + 1) % (N * N)] + h[(i + N) % (N * N)]) / 3;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = h[y * N + ((x + 1) % N)] - h[i], dy = h[((y + 1) % N) * N + x] - h[i];
    img.data[i * 4] = 128 + dx * 900; img.data[i * 4 + 1] = 128 + dy * 900; img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 27); return t;
}

/** 球网贴图：透明底 + 白色网格 */
export function netTexture() {
  const [c, g] = canvas(256, 256);
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3;
  for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/** 世界空间细节草色：周期边界由重复采样处理，远处由着色器淡出。 */
export function grassDetail() {
  const [c, g] = canvas(256, 256), r = rng(31);
  g.fillStyle = '#cbd4bf'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14000; i++) { const v = 150 + Math.floor(r() * 106); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * 256, r() * 256, 1, 2 + r() * 4); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/** 包厢窗格的暖色灯光，留出随机熄灭的窗。 */
export function suiteWindows() {
  const [c, g] = canvas(1024, 64), r = rng(81); g.fillStyle = '#111724'; g.fillRect(0, 0, 1024, 64);
  for (let x = 0; x < 1024; x += 32) { g.fillStyle = r() < .25 ? '#202737' : ['#9b784a', '#c1a476', '#d0bb92'][Math.floor(r() * 3)]; g.fillRect(x + 3, 6, 26, 50); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
