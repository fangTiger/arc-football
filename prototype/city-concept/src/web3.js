// Web3 视觉语言：把"链"本身画出来（不用金币、火箭、K 线）
// 1. 账本网格地面：细网格 + 地址节点（路口）+ 沿街流动的交易光；
// 2. 出块心跳（v3）：每个块只让体育场外环闪一下（stadium.js）；全城扩散每 10 块一次（或单块交易数超过 P90），单圈、约 4 秒；
// 3. 区块带：地平线上一条持续前进的发光胶囊链，每节标出区块高度（v4 起不再画进天空；v7.1 起 HUD 也不再显示胶囊条，只留一枚出块心跳徽标）；
// 4. 哈希铭文：体育场广场外圈一圈极淡的 0x… 字符。
import * as THREE from 'three';
import { canvas, tex } from './kit.js';

export const BLOCK_TIME = 0.54; // 秒，实测平均出块间隔
export const BLOCK0 = 34469021; // 示意区块高度
/** 示意区块数据（v7.1 起 HUD 不再显示每块交易数，只保留给 blockBand() 用）。下标 0 是最旧的块（BLOCK0-12），最后一个是最新块 */
export const BLOCK_TX = [41, 37, 52, 29, 44, 38, 61, 33, 47, 40, 36, 55, 43];
/** 按区块高度取示意交易数 */
export const blockTx = (h) => BLOCK_TX[BLOCK_TX.length - 1 - (BLOCK0 - h)];

/** 账本网格地面（含心跳与交易光），一个网格、一次绘制 */
export function ledgerGround({ size = 3000, sx = 1.25 } = {}) {
  const mat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uBeat: { value: 1 } }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uT; uniform float uBeat; varying vec3 vW;
      #include <fog_pars_fragment>
      float hh(float x){ return fract(sin(x * 127.1 + 3.7) * 43758.5453); }
      float hl(float d, float w){ return 1. - smoothstep(.5, 1.5, d / max(w, 1e-4)); } // 一像素宽的线
      void main(){
        vec2 p = vW.xz;
        float rr = length(vec2(p.x / ${sx.toFixed(2)}, p.y));
        // 底色：深蓝灰，越靠近体育场越亮（城市光溢出）
        vec3 col = mix(vec3(.011, .017, .03), vec3(.006, .009, .017), smoothstep(140., 820., rr));
        col += vec3(.012, .02, .032) * exp(-rr / 170.);
        // 街道（24 单位一格）与冷灰虚线
        vec2 q = p / 24., nq = floor(q + .5), dq = abs(q - nq) * 24.;
        float road = max(1. - smoothstep(2.6, 3.4, dq.x), 1. - smoothstep(2.6, 3.4, dq.y));
        col = mix(col, col * 1.18 + vec3(.002, .003, .005), road);
        float dashZ = step(fract(p.y / 9.), .45) * hl(dq.x, fwidth(p.x)) * (1. - smoothstep(2.6, 3.4, dq.y));
        float dashX = step(fract(p.x / 9.), .45) * hl(dq.y, fwidth(p.y)) * (1. - smoothstep(2.6, 3.4, dq.x));
        col += vec3(.016, .019, .025) * max(dashZ, dashX);
        // 账本细网格（6 单位），远处按像素密度淡出，避免摩尔纹
        vec2 g6 = abs(fract(p / 6. + .5) - .5) * 6., w = fwidth(p);
        float fine = max(hl(g6.x, w.x), hl(g6.y, w.y)) * smoothstep(3., 9., 6. / max(w.x, w.y));
        // 全城心跳：每 10 个块扩散一次（正式实现里单块交易数超过 P90 也会触发），同屏最多 1 圈，寿命约 4 秒
        float per = ${(BLOCK_TIME * 10).toFixed(2)}, age = mod(uT, per), life = 4.;
        float R = 120. + age / life * 720.;
        float ring = exp(-pow((rr - R) / 9., 2.)) * (1. - smoothstep(.6 * life, life, age)) * uBeat;
        col += vec3(.02, .055, .08) * fine * (.25 + ring * 1.2); // 细网格常态增益 .25，只在扫过时短暂提亮
        col += vec3(.01, .03, .045) * ring * .25;
        // 地址节点（路口）：少数是活跃地址
        float nd = length((q - nq) * 24.), seed = hh(nq.x * 17.1 + nq.y * 3.3);
        float act = step(.86, seed);
        col += mix(vec3(.04, .06, .08), vec3(.35, .8, 1.1), act) * (1. - smoothstep(.55, 1.1, nd)) * (.6 + ring);
        // 交易光：在路口之间沿街流动（约 18% 的街道上有）
        for (int a = 0; a < 2; a++) {
          float li = a == 0 ? nq.x : nq.y, dl = a == 0 ? dq.x : dq.y, along = a == 0 ? p.y : p.x;
          float hs = hh(li * 1.7 + float(a) * 9.1);
          if (hs < .18) {
            float sp = (24. + hh(li + 4.) * 40.) * (hh(li + 8.) < .5 ? 1. : -1.);
            float head = mod(hh(li + 2.) * 900. + uT * sp, 900.) - 300.;
            float d = (along - head) * sign(sp);
            float tail = d < 0. ? exp(d / 9.) : exp(-d * 2.);
            float core = hl(dl, a == 0 ? w.x : w.y) + .35 * (1. - smoothstep(0., 1.2, dl));
            col += vec3(.25, .72, 1.) * 1.1 * tail * core * step(-60., d);
          }
        }
        gl_FragColor = vec4(col, 1.);
        #include <fog_fragment>
      }`,
  });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  g.rotation.x = -Math.PI / 2;
  return { mesh: g, update(t) { mat.uniforms.uT.value = t; } };
}

/** 区块带：一条围绕镜头的弧形发光带，胶囊 = 区块，向左持续前进；最新的块在右端 */
export function blockBand() {
  const W = 4096, H = 256, N = 13, [c, g] = canvas(W, H), step = W / N;
  g.clearRect(0, 0, W, H);
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  for (let i = 0; i < N; i++) {
    const x = i * step + 34, w = step - 68, y = 70, h = 70, newest = i === N - 1, a = 0.35 + 0.65 * Math.pow(i / (N - 1), 1.4);
    // 链：胶囊之间的细线
    if (i > 0) { g.strokeStyle = `rgba(143,227,255,${.35 * a})`; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 68, y + h / 2); g.lineTo(x, y + h / 2); g.stroke(); }
    rr(x, y, w, h, h / 2);
    g.fillStyle = newest ? 'rgba(143,227,255,.30)' : `rgba(143,227,255,${.06 * a})`; g.fill();
    g.strokeStyle = newest ? 'rgba(200,242,255,1)' : `rgba(143,227,255,${.8 * a})`; g.lineWidth = newest ? 4 : 2.5;
    if (newest) { g.shadowColor = '#8fe3ff'; g.shadowBlur = 24; }
    g.stroke(); g.shadowBlur = 0;
    g.fillStyle = newest ? '#f4fbff' : `rgba(205,236,255,${.95 * a})`; g.font = '600 38px "SF Mono",ui-monospace,Menlo,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('#' + (BLOCK0 - (N - 1 - i)).toLocaleString('en-US'), x + w / 2, y + h / 2 + 1);
    g.font = '500 24px "SF Mono",ui-monospace,Menlo,monospace'; g.fillStyle = `rgba(160,190,220,${.7 * a})`;
    g.fillText(newest ? 'NEW BLOCK · 0.54s' : `${blockTx(BLOCK0 - (N - 1 - i))} tx`, x + w / 2, y + h + 34);
  }
  const t = tex(c); t.anisotropy = 16;
  // depthTest 关闭 + 靠后的 renderOrder：近景里不会被楼挡住（它是 HUD 性质的天空图层）
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, color: new THREE.Color(1, 1, 1).multiplyScalar(1.05) });
  t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1;
  let mesh = null;
  const group = new THREE.Group();
  return {
    group,
    /** 按镜头放置：带子位于画面上沿下方 topMargin 度，水平张角 span 度 */
    place(camera, { R = 1500, span = 36, topMargin = 4, height = 2.6 } = {}) {
      const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
      const pitch = Math.asin(fwd.y) * 180 / Math.PI, elev = (pitch + camera.fov / 2 - topMargin) * Math.PI / 180;
      const yaw = Math.atan2(fwd.x, fwd.z), sp = span * Math.PI / 180;
      // 镜头朝下时，带子要在地面以上：按俯角收近距离
      if (elev < 0) R = Math.min(R, (camera.position.y - 46) / Math.tan(-elev));
      const h = R * Math.tan(height * Math.PI / 180) * 1.0;
      if (mesh) { group.remove(mesh); mesh.geometry.dispose(); }
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 96, 1, true, yaw - sp / 2, sp), mat);
      mesh.position.set(camera.position.x, camera.position.y + R * Math.tan(elev), camera.position.z);
      mesh.renderOrder = 20; group.add(mesh);
    },
    update(t) { t; },
  };
}

/** 哈希铭文：体育场广场外圈，极低透明度 */
export function hashRing(rIn = 104, rOut = 109, sx = 1.45) {
  const [c, g] = canvas(4096, 64);
  g.clearRect(0, 0, 4096, 64); g.font = '500 34px "SF Mono",ui-monospace,Menlo,monospace'; g.fillStyle = '#9fe6ff'; g.textBaseline = 'middle';
  const parts = ['0x3600…0000', 'Transfer', '0x8291…db41 → 0xd3ff…7d6b', '597.07', '#34,469,021', '0xa2f9…f626', 'TradeRecorded', '0x76cf…8b97 → 0x4cd0…bc31', '#34,469,020'];
  let x = 10, k = 0; while (x < 4096) { const s = parts[k++ % parts.length] + '   ·   '; g.fillText(s, x, 34); x += g.measureText(s).width; }
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(2, 1);
  const geo = new THREE.RingGeometry(rIn, rOut, 256, 1);
  // 把环的 uv 改成"沿圆周 / 径向"，文字沿圆周排列
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getY(i)); uv.setXY(i, (i % 257) / 256, (r - rIn) / (rOut - rIn)); }
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.scale.set(sx, 1, 1); m.position.y = .2;
  return m;
}
