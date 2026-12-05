// 场所构建器：每个场所返回 { id, group, anchor（标签位置）, hub（数据流端点）, update? }
// 首批/第二批亮灯；第三批用暗色剪影 + "施工中"脚手架（status: 'soon'）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { C, rng, canvas, tex, neon, glowTex, signTex, lightPool, box, cyl, edges, fbox } from './kit.js';

const dark = new THREE.MeshStandardMaterial({ color: '#141a26', roughness: .7, metalness: .3 });
const stone = new THREE.MeshStandardMaterial({ color: '#1d2333', roughness: .55, metalness: .2 });
const metal = new THREE.MeshStandardMaterial({ color: '#232a3a', roughness: .35, metalness: .8 });
const silhouette = new THREE.MeshStandardMaterial({ color: '#0b0f18', roughness: .9, metalness: .1 });
const glow = (col, k = 1.6) => new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(col).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
// 画质档位：低档（手机）去掉装饰性光晕精灵、减少灯笼数量与面数
let LOW = false;
export function setPlaceQuality(q) { LOW = q === 'low'; }
function sprite(col, s, x, y, z, k) { if (LOW) { const o = new THREE.Object3D(); o.position.set(x, y, z); return o; } const sp = new THREE.Sprite(glow(col, k)); sp.scale.set(s, s, 1); sp.position.set(x, y, z); sp.userData.dynamic = true; return sp; }
function panel(t, w, h, k = 1.3) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1, 1, 1).multiplyScalar(k), transparent: true })); }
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
const boxGeo = (w, h, d) => new RoundedBoxGeometry(w, h, d, 2, .12);

// ---------------- 金融区 ----------------
function fx() {
  const g = new THREE.Group();
  g.add(box(58, 5, 40, stone, 0, 0, 0));
  // 入口退台：三级宽台阶 + 中间平台，逐级后退
  for (let i = 0; i < 3; i++) g.add(box(62 - i * 3, 1.25, 4, stone, 0, i * 1.25, 27 - i * 3));
  g.add(box(56, .2, 9, new THREE.MeshStandardMaterial({ color: '#2a3245', roughness: .35, metalness: .3 }), 0, 5, 17));
  g.add(fbox(50, 18, 30, { base: '#141b2a', style: 1, district: 1, temp: 0, occ: .45, seed: .31 }, 0, 5, -2));
  const colM = new THREE.MeshStandardMaterial({ color: '#cfd6e4', roughness: .35, metalness: .1, emissive: '#3d5a9c', emissiveIntensity: .12 });
  for (let i = 0; i < 9; i++) {
    const x = -22 + i * 5.5;
    g.add(box(3.4, 1.1, 3.4, stone, x, 5, 15)); g.add(box(2.8, .5, 2.8, colM, x, 6.1, 15)); // 立柱底座（方础 + 圆盘）
    g.add(cyl(1.1, 1.3, 14.4, colM, x, 6.6, 15, 12));
    g.add(box(3, .7, 3, colM, x, 20.3, 15)); // 柱头
  }
  // 内凹入口：柱廊后方一道暖光门洞
  g.add(box(16, 11, 1.2, new THREE.MeshStandardMaterial({ color: '#0a0d14', roughness: .8 }), 0, 5, 12.6));
  g.add(box(13, 9, .3, neon('#ffd9a8', .75), 0, 5.6, 13.3));
  g.add(lightPool('#ffd9a8', 14, .35).translateZ(19));
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-28, 0), new THREE.Vector2(28, 0), new THREE.Vector2(0, 7)]), { depth: 3, bevelEnabled: false }), stone);
  ped.position.set(0, 21, 14); g.add(ped);
  g.add(box(56, .35, 3.4, neon(C.gold, 1.3), 0, 21, 15.6));
  // 屋顶汇率大屏（蓝金翻牌）
  const [c, x] = canvas(1600, 760);
  x.fillStyle = '#04070f'; x.fillRect(0, 0, 1600, 760);
  x.strokeStyle = C.gold; x.lineWidth = 10; x.shadowColor = C.gold; x.shadowBlur = 24; x.strokeRect(14, 14, 1572, 732);
  x.shadowBlur = 0; x.font = '700 64px -apple-system,"PingFang SC",sans-serif'; x.fillStyle = '#9fb8ff'; x.textAlign = 'left'; x.fillText('夜间汇兑所  NIGHT EXCHANGE', 60, 100);
  x.font = '600 52px ui-monospace,Menlo,monospace'; x.fillStyle = '#7fe3ff'; x.fillText('EURC / USDC  ·  链上成交价', 60, 190);
  const digits = '1.0821';
  for (let i = 0; i < digits.length; i++) {
    const X0 = 60 + i * 190; x.fillStyle = '#0e1630'; x.fillRect(X0, 230, 170, 260); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(X0, 358, 170, 4);
    x.font = '800 220px ui-monospace,Menlo,monospace'; x.fillStyle = C.gold; x.shadowColor = C.gold; x.shadowBlur = 30; x.textAlign = 'center'; x.fillText(digits[i], X0 + 85, 440); x.shadowBlur = 0;
  }
  x.textAlign = 'left'; x.font = '600 44px ui-monospace,Menlo,monospace';
  [['▲ 0.0004', '#ffd166'], ['高 1.0825', '#c9d4ff'], ['低 1.0816', '#c9d4ff'], ['48,200 EURC', '#9fb8ff'], ['⇄ 52,157 USDC', '#9fb8ff']].forEach(([t, col], i) => { x.fillStyle = col; x.fillText(t, 1240, 270 + i * 54); });
  const steps = [['录单', 1], ['买方交付', 1], ['卖方交付', 1], ['结算', 1]];
  steps.forEach(([s, on], i) => { const X0 = 60 + i * 380; x.fillStyle = on ? 'rgba(61,123,255,.35)' : 'rgba(255,255,255,.06)'; x.fillRect(X0, 560, 350, 120); x.strokeStyle = on ? C.euro : '#334'; x.lineWidth = 4; x.strokeRect(X0, 560, 350, 120); x.font = '700 54px -apple-system,"PingFang SC",sans-serif'; x.fillStyle = on ? '#f2f5fb' : '#667'; x.fillText(s, X0 + 30, 638); });
  // v4：汇兑所是一栋塔——柱廊是塔的入口裙楼，塔顶四面中的南北两面是汇率巨屏
  const TH = 176, TW = 40, TD = 30;
  g.add(fbox(TW, TH, TD, { base: '#121a28', style: 1, district: 1, temp: 23, occ: .52, seed: .47 }, 0, 23, -6));
  // v6：汇率巨屏嵌进塔冠——塔冠是一段 27 米高的深色结构框，两侧竖鳍、上下檐口把屏幕框住，屏幕与立面齐平，不再像外挂的一块板
  const crown = 23 + TH, scr = tex(c), CH = 27, frame = new THREE.MeshStandardMaterial({ color: '#10151e', roughness: .45, metalness: .7 });
  g.add(box(TW, CH, TD, frame, 0, crown, -6));
  for (const sgn of [1, -1]) { const sc = panel(scr, TW * .84, TW * .84 * .475, 1.15); sc.position.set(0, crown + CH / 2, -6 + sgn * (TD / 2 + .15)); if (sgn < 0) sc.rotation.y = Math.PI; g.add(sc); }
  for (const sgn of [1, -1]) { const sc = panel(scr, TD * .84, TD * .84 * .475, 1.1); sc.position.set(sgn * (TW / 2 + .75), crown + CH / 2, -6); sc.rotation.y = sgn * Math.PI / 2; g.add(sc); } // 东西两面也嵌屏（四面都看得到汇率）；v8.1：原来 0.15 米被竖鳍（伸到 0.6 米）整块挡住，从东南看塔冠只剩黑面，现在屏面放到竖鳍外侧
  for (const sx of [-1, 1]) { // 竖鳍：从塔身延伸上来，外沿一道金色细线
    g.add(box(1.6, CH + 8, TD + 3, frame, sx * (TW / 2 - .2), crown - 6, -6));
    g.add(box(.25, CH + 8, .25, neon(C.gold, 1.1), sx * (TW / 2 + .6), crown - 6, -6 + TD / 2 + 1.5), box(.25, CH + 8, .25, neon(C.gold, 1.1), sx * (TW / 2 + .6), crown - 6, -6 - TD / 2 - 1.5));
  }
  g.add(box(TW + 2.4, 1.4, TD + 3.4, frame, 0, crown + CH, -6)); g.add(box(TW + 2.6, .3, TD + 3.6, neon(C.gold, 1.2), 0, crown + CH + 1.4, -6)); // 上檐口
  g.add(box(TW + 1.2, .5, TD + 1.6, neon(C.euro, 1.2), 0, crown - .2, -6)); // 下檐口一道蓝线
  g.add(fbox(TW * .7, 11, TD * .7, { base: '#121a28', style: 5, district: 1, temp: crown + CH + 1.4, seed: .5, shp: [0, 0, 0, .6] }, 0, crown + CH + 1.4, -6)); // 冠顶格栅
  // 欧元柜台（侧亭）
  g.add(box(12, 7, 10, dark, 34, 0, 8)); g.add(box(12.4, .4, 10.4, neon(C.euro, 1.5), 34, 7, 8));
  const eu = panel(signTex([{ text: '欧元柜台 EURC', color: '#9fb8ff' }], { w: 768, h: 192, border: C.euro }), 11, 2.75); eu.position.set(34, 9.5, 13.3); g.add(eu);
  g.add(lightPool(C.gold, 56, .28), lightPool(C.euro, 26, .3).translateX(34));
  return { group: g, anchor: V(0, 250, -6), hub: V(0, 30, 6) };
}
function mint() {
  const g = new THREE.Group();
  g.add(fbox(46, 14, 28, { base: '#161c28', style: 0, district: 1, temp: 0, occ: .35, seed: .57 }, 0, 0, 0));
  for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0, 5.2, 5, 3, 1), metal); p.rotation.set(0, 0, Math.PI / 2); p.scale.set(1, 1, 5.4); p.position.set(-18 + i * 9, 16, 0); p.rotation.order = 'YXZ'; g.add(p); }
  // 锯齿屋顶的天窗：一条细暖光
  for (let i = 0; i < 5; i++) g.add(box(.3, .3, 26, neon('#ffc58f', 1.1), -18 + i * 9 + 2.2, 17.2, 0));
  for (const [cx, h] of [[-14, 42], [-6, 34]]) { g.add(cyl(2.4, 3.2, h, stone, cx, 0, -10, 14)); g.add(cyl(2.5, 2.5, .5, neon(C.orange, 1.8), cx, h - 2, -10, 14)); }
  // 熔炉窗：冲压与熔炼的火光（铸造 / 销毁）
  g.add(box(16, 6, .4, neon('#ff8a3a', 1.6), 10, 2, 14.1)); g.add(sprite('#ff8a2a', 18, 10, 5, 17, .55));
  g.add(lightPool('#ff8a2a', 26, .45).translateX(10).translateY(-14));
  // 招牌：干净的字牌，不用金币图形
  const sg = panel(signTex([{ text: '造币厂', color: '#ffe3c2', font: '700 110px -apple-system,"PingFang SC",sans-serif', glow: '#ff9a3c', blur: 10, y: 98 }, { text: 'THE MINT · MINT / BURN', color: '#c9b8a6', font: '600 46px "SF Mono",ui-monospace,Menlo,monospace', blur: 0, y: 196 }], { w: 1024, h: 280, bg: 'rgba(8,10,16,.88)', border: 'rgba(255,170,100,.7)', glow: 6 }), 22, 6, 1.05);
  sg.position.set(0, 22.5, 14.2); g.add(sg);
  return { group: g, anchor: V(0, 50, 0), hub: V(8, 18, 6) };
}
function vault() {
  const g = new THREE.Group();
  g.add(cyl(20, 22, 15, stone, 0, 0, 0, 48));
  for (const y of [4, 9, 14]) g.add(cyl(20.3, 20.3, .18, neon(C.finance, 1.4), 0, y, 0, 48));
  g.add(cyl(14, 20, 4, metal, 0, 15, 0, 48));
  const door = new THREE.Group(); door.position.set(0, 7.5, 21.6);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(6.4, .35, 10, 48), neon(C.gold, 1.35)); door.add(ring);
  // 门板：同心凹槽 + 放射铆钉（贴图 + 凹凸），中心转盘
  const [dc, dx] = canvas(512, 512); dx.fillStyle = '#7a8496'; dx.fillRect(0, 0, 512, 512);
  for (const [r0, w, a] of [[236, 14, .55], [196, 8, .45], [150, 10, .5], [104, 6, .45], [62, 8, .5]]) { dx.strokeStyle = `rgba(10,14,22,${a})`; dx.lineWidth = w; dx.beginPath(); dx.arc(256, 256, r0, 0, 7); dx.stroke(); }
  for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2; dx.fillStyle = 'rgba(220,226,236,.8)'; dx.beginPath(); dx.arc(256 + Math.cos(an) * 216, 256 + Math.sin(an) * 216, 7, 0, 7); dx.fill(); }
  for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; dx.strokeStyle = 'rgba(10,14,22,.35)'; dx.lineWidth = 4; dx.beginPath(); dx.moveTo(256 + Math.cos(an) * 110, 256 + Math.sin(an) * 110); dx.lineTo(256 + Math.cos(an) * 146, 256 + Math.sin(an) * 146); dx.stroke(); }
  const dt = tex(dc);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 1, 48), [metal, new THREE.MeshStandardMaterial({ map: dt, bumpMap: dt, bumpScale: 2.5, roughness: .4, metalness: .85 }), metal]);
  disc.rotation.x = Math.PI / 2; door.add(disc);
  for (const [rr, tt] of [[4.6, .14], [2.6, .12]]) { const gv = new THREE.Mesh(new THREE.TorusGeometry(rr, tt, 8, 64), new THREE.MeshStandardMaterial({ color: '#0d1119', roughness: .7, metalness: .6 })); gv.position.z = .52; door.add(gv); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .8, 24), metal); hub.rotation.x = Math.PI / 2; hub.position.z = .7; door.add(hub);
  for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.24, 4.4, .24), neon(C.gold, 1.1)); sp.rotation.z = i * Math.PI / 3; sp.position.z = .9; door.add(sp); } // 转盘手柄
  g.add(door); g.add(sprite(C.gold, 14, 0, 8, 23, .45));
  // 气动传送管：从金库顶部伸向远方城市
  const tubeM = new THREE.MeshStandardMaterial({ color: '#7fe3ff', transparent: true, opacity: .14, roughness: .1, metalness: .2, emissive: '#3f8fd5', emissiveIntensity: .3 });
  const caps = [];
  [[-60, 40, -120], [-90, 34, 30], [-20, 46, -150]].forEach(([x, y, z], i) => {
    const curve = new THREE.CatmullRomCurve3([V(-6 + i * 6, 19, -4), V(x * .3, y, z * .3), V(x, y * .7, z)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, .45, 8), tubeM));
    for (let k = 0; k < 2; k++) { const cap = sprite(C.gold, 2.6, 0, 0, 0, 1.5); g.add(cap); caps.push([cap, curve, k * .5 + i * .2]); }
  });
  g.add(lightPool(C.finance, 40, .3));
  return { group: g, anchor: V(0, 40, 0), hub: V(0, 20, 0), update: (t, o2 = {}) => {
    // 远景（>420）不显示胶囊：它们会正好落在灯塔光束后面，被泛光放大成一串亮点
    const far = o2.camera ? o2.camera.position.distanceTo(g.getWorldPosition(new THREE.Vector3())) > 420 : false;
    for (const [s, cv, o] of caps) { s.visible = !far; s.position.copy(cv.getPoint((t * .18 + o) % 1)); } } };
}
// ---------------- 港口区 ----------------
function port() {
  const g = new THREE.Group(), r = rng(5);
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
    g.add(sprite('#ffcf6b', 4, cx, 39, -52, 1.3)); g.add(sprite('#ff4a3a', 2.5, cx, 40, 10, 1.6));
  }
  // 停靠的巨轮
  const ship = (len, cx, cz, rot, lit) => {
    const s = new THREE.Group(); s.position.set(cx, 0, cz); s.rotation.y = rot;
    const sh = new THREE.Shape(); sh.moveTo(-len / 2, -7); sh.lineTo(len / 2 - 10, -7); sh.quadraticCurveTo(len / 2 + 4, 0, len / 2 - 10, 7); sh.lineTo(-len / 2, 7); sh.lineTo(-len / 2, -7);
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 8, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#1b2436', roughness: .5, metalness: .6 }));
    hull.rotation.x = -Math.PI / 2; hull.position.y = -2; s.add(hull);
    s.add(box(len - 4, .2, 14.2, neon('#8fe3ff', .7), -1, -.4, 0));
    const cs = new THREE.InstancedMesh(boxGeo(5.6, 2.4, 2.4), boxMat(), 120);
    let k = 0; for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) for (let h = 0; h < 2 + ((i + j) % 2); h++) { if (k >= 120) break; m4.makeTranslation(-len / 2 + 14 + i * 6.2, 7.2 + h * 2.4, -4.2 + j * 2.8); cs.setMatrixAt(k, m4); cs.setColorAt(k++, cc.set(pal[(i * 3 + j + h) % pal.length])); }
    cs.count = k; s.add(cs);
    // 船上箱垛棱边灯：每列箱垛两侧外立面的顶沿一条冷白细灯线（收尾修改：堆场不再是一整块黑）
    { const parts = []; // 船体会移动（不参与静态合批），所以先合并成一个网格，只占 1 次绘制
      for (let i = 0; i < 10; i++) for (const [j, zf] of [[0, -5.42], [3, 5.42]]) {
        const top = 7.2 + (1 + ((i + j) % 2)) * 2.4 + 1.2; parts.push(new THREE.BoxGeometry(5.4, .22, .22).translate(-len / 2 + 14 + i * 6.2, top, zf)); }
      s.add(new THREE.Mesh(mergeGeometries(parts), neon('#cfe0ff', 1.5))); }
    // 甲板灯：沿两侧舷墙一排暖白小灯 + 船首桅灯
    const dl = [];
    for (let x = -len / 2 + 3; x < len / 2 - 11; x += 5) for (const z of [-6.9, 6.9]) dl.push(x, 6.5, z);
    dl.push(len / 2 - 6, 9, 0);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dl, 3));
    const pts = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex(), color: new THREE.Color('#ffd9a0').multiplyScalar(1.3), size: 1.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.userData.dynamic = true; s.add(pts);
    s.add(fbox(8, 12, 12, { base: '#3a4352', style: 0, district: 2, temp: 0, occ: .6, metal: .3, rough: .5, seed: len * .013 }, -len / 2 + 5, 6, 0));
    s.add(cyl(.2, .2, 8, metal, -len / 2 + 5, 18, 0, 6)); s.add(sprite('#ffffff', 2.2, -len / 2 + 5, 26, 0, 1.6));
    
    return s;
  };
  // v6.1：真实尺度的船改由 ships.js 统一生成（300 m 集装箱船靠在这三台岸桥下），这里的小比例船只在单独展示场所时使用
  const sailing = ship(70, -70, -120, 0.35, false); sailing.userData.dynamic = true; sailing.visible = false; g.add(sailing);
  // 航迹（加色细长条）
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(120, 5), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color('#9fd8ff').multiplyScalar(.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  wake.rotation.set(-Math.PI / 2, 0, -0.35); wake.position.set(-10, .4, -98); wake.userData.dynamic = true; wake.visible = false; g.add(wake);
  // 泊位灯桩
  for (let i = 0; i < 7; i++) { g.add(cyl(.5, .5, 6, metal, -100 + i * 32, 2, -16, 8)); g.add(sprite('#8fe3ff', 2.4, -100 + i * 32, 8.5, -16, 1.4)); }
  g.add(lightPool('#5fa8e8', 80, .18).translateZ(-10));
  return { group: g, anchor: V(40, 44, -30), hub: V(30, 14, 0), update: (t) => { sailing.position.set(-70 - (t % 40) * .8, 0, -120 - (t % 40) * .3); } };
}
function lighthouse(target) {
  const g = new THREE.Group();
  g.add(cyl(16, 20, 4, stone, 0, -2, 0, 20));
  const [c, x] = canvas(64, 512); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#9aa1ad' : '#5a2c2e'; x.fillRect(0, i * 64, 64, 64); }
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.6, 44, 20), new THREE.MeshStandardMaterial({ map: tex(c), roughness: .5, emissive: '#1a0a0a', emissiveIntensity: .15 }));
  tower.position.y = 24; g.add(tower);
  g.add(cyl(5, 5, .8, metal, 0, 46, 0, 20)); g.add(cyl(2.6, 2.6, 4, neon('#fff1d0', 1.35), 0, 47.3, 0, 16)); g.add(cyl(.2, 3.6, 3, metal, 0, 51.8, 0, 16));
  g.add(sprite('#fff1c2', 7, 0, 49, 0, .9));
  // 光束：指向巨鲸转账的目的地（此处为金库）
  const beamM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { col: { value: new THREE.Color('#fff1c2').multiplyScalar(1.4) }, len: { value: 340 } },
    vertexShader: 'uniform float len; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY=clamp(1.+position.y/len,0.,1.); vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 col; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vec3 n=vN/max(length(vN),1e-4), v=vV/max(length(vV),1e-4); float edge=pow(clamp(abs(dot(n,v)),0.,1.),1.6); float a=clamp(pow(clamp(vY,0.,1.),3.)*.21*edge,0.,1.); gl_FragColor=vec4(col*a,a); }' }); // 归一化与钳制：避免插值后的零向量产生 NaN（泛光会把 NaN 块放大成一串亮点）
  const len = 340, beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 22, len, 32, 1, true), beamM);
  beam.geometry.translate(0, -len / 2, 0); beam.position.set(0, 49, 0); beam.userData.dynamic = true; g.add(beam);
  g.add(lightPool('#fff1c2', 30, .16));
  return { group: g, anchor: V(0, 64, 0), hub: V(0, 8, 0), aim(world) { const from = new THREE.Vector3(); beam.getWorldPosition(from); const dir = world.clone().sub(from).normalize(); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir); } };
}
// ---------------- 市集区 ----------------
function bazaar() {
  const g = new THREE.Group(), r = rng(9);
  const stallN = 36, base = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 3.2, 5), dark, stallN);
  const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(4.8, 2.6, 4, 1), new THREE.MeshStandardMaterial({ roughness: .5, emissive: '#ffffff', emissiveIntensity: .22 }), stallN);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), cc = new THREE.Color(), pal = [C.market, C.lantern, '#b84a7e'];
  const spots = [];
  for (let i = 0; i < stallN; i++) { const row = i % 4, col = Math.floor(i / 4), x = -36 + col * 9, z = -21 + row * 14 + (row > 1 ? 4 : 0); spots.push([x, z]);
    base.setMatrixAt(i, m4.makeTranslation(x, 1.6, z)); roofs.setMatrixAt(i, m4.compose(V(x, 4.5, z), q, V(1, 1, 1))); roofs.setColorAt(i, cc.set(pal[Math.floor(r() * pal.length)])); }
  g.add(base, roofs);
  // 灯笼串：悬链线上的实例化光球
  const LN = LOW ? 160 : 480, lan = new THREE.InstancedMesh(LOW ? new THREE.OctahedronGeometry(.6, 0) : new THREE.SphereGeometry(.55, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), LN);
  let k = 0;
  for (const z of [-14, -7, 7, 14, 0]) for (let s = 0; s < 4; s++) { const x0 = -40 + s * 21, x1 = x0 + 21; for (let i = 0; i <= 22 && k < LN; i += LOW ? 3 : 1) { const u = i / 22, x = x0 + (x1 - x0) * u, y = 9.5 - 2.2 * 4 * u * (1 - u); lan.setMatrixAt(k, m4.makeTranslation(x, y, z)); lan.setColorAt(k++, cc.set(r() < .7 ? C.lantern : C.market).multiplyScalar(1.15 + r() * .35)); } }
  lan.count = k; g.add(lan);
  for (const x of [-40, -19, 2, 23, 44]) for (const z of [-14, -7, 0, 7, 14]) g.add(cyl(.25, .25, 10, metal, x, 0, z, 6));
  // 牌坊
  for (const x of [-46, 46]) g.add(box(1.2, 16, 1.2, neon(C.market, 1.1), x, 0, 26));
  g.add(box(96, 2.4, 2.4, dark, 0, 16, 26));
  const sg = panel(signTex([{ text: '夜市  NIGHT BAZAAR', color: '#ffe3f0', glow: C.market, blur: 8 }], { w: 1400, h: 200, border: 'rgba(224,85,155,.8)', glow: 6 }), 40, 5.7, 1.1); sg.position.set(0, 20.5, 26.2); g.add(sg);
  g.add(lightPool(C.market, 64, .26), lightPool(C.lantern, 46, .22));
  return { group: g, anchor: V(0, 34, 0), hub: V(0, 12, 0) };
}
function vending() {
  const g = new THREE.Group();
  g.add(fbox(70, 12, 6, { base: '#1a1822', style: 3, district: 3, temp: 0, seed: .21 }, 0, 0, -10)); g.add(fbox(70, 9, 6, { base: '#1a1822', style: 3, district: 3, temp: 0, seed: .77 }, 0, 0, 12));
  const cols = [C.market, '#8fe3ff', '#f2f5fb', C.market, '#8fe3ff', C.market, '#f2f5fb', '#8fe3ff'];
  // 8 台售货机的正面画在一张图集上，正面合成一个网格（一次绘制），机身走静态合批
  const [c, x] = canvas(256 * 8, 512), fronts = [];
  cols.forEach((col, i) => {
    x.save(); x.translate(i * 256, 0);
    x.fillStyle = '#0a0d16'; x.fillRect(0, 0, 256, 512); x.fillStyle = col; x.globalAlpha = .9; x.fillRect(16, 16, 224, 300); x.globalAlpha = 1;
    for (let r = 0; r < 5; r++) for (let q = 0; q < 4; q++) { x.fillStyle = ['#ffe9f3', '#fff6c8', '#d8fbff', '#ffd0b0'][(r + q + i) % 4]; x.fillRect(30 + q * 52, 30 + r * 56, 36, 40); }
    x.font = '800 52px ui-monospace,Menlo,monospace'; x.fillStyle = '#f2f5fb'; x.textAlign = 'center'; x.fillText(['0.01', '0.006', '0.0085'][i % 3], 128, 390); x.font = '600 30px ui-monospace'; x.fillStyle = col; x.fillText('USDC', 128, 432);
    x.restore();
    g.add(box(3.6, 7, 2.6, dark, -28 + i * 8, 0, -5.6));
    const pg = new THREE.PlaneGeometry(3.6, 7), uv = pg.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 8);
    pg.translate(-28 + i * 8, 3.5, -5.6 + 1.31); fronts.push(pg);
    g.add(sprite(col, 5, -28 + i * 8, 3.5, -3, .35));
  });
  const fm = new THREE.Mesh(mergeGeometries(fronts), new THREE.MeshBasicMaterial({ map: tex(c), color: new THREE.Color(1, 1, 1).multiplyScalar(1.05) }));
  fm.userData.dynamic = true; g.add(fm);
  const sg = panel(signTex([{ text: '售货机巷 VENDING ALLEY', color: '#ffe6f2', glow: C.market, blur: 8 }], { w: 1200, h: 200, border: 'rgba(224,85,155,.8)', glow: 6 }), 30, 5, 1.1); sg.position.set(0, 15, -6.9); g.add(sg);
  g.add(lightPool(C.market, 40, .3));
  return { group: g, anchor: V(0, 28, 0), hub: V(0, 9, -4) };
}
function keys() {
  const g = new THREE.Group();
  g.add(fbox(18, 9, 14, { base: '#1a1822', style: 3, district: 3, temp: 0, seed: .44 }, 0, 0, 0)); g.add(box(18.4, .25, 14.4, neon(C.market, 1.3), 0, 9, 0));
  const sh = new THREE.Shape(); sh.absarc(0, 0, 3.2, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, 1.4, 0, Math.PI * 2, true); sh.holes.push(hole);
  const bit = new THREE.Shape(); bit.moveTo(3, -.7); bit.lineTo(14, -.7); bit.lineTo(14, -3); bit.lineTo(12.5, -3); bit.lineTo(12.5, -1.8); bit.lineTo(11, -1.8); bit.lineTo(11, -2.8); bit.lineTo(9.5, -2.8); bit.lineTo(9.5, -1.8); bit.lineTo(3, -1.8); bit.lineTo(3, .7); bit.lineTo(14, .7); bit.lineTo(14, -.7);
  const key = new THREE.Mesh(new THREE.ExtrudeGeometry([sh, bit], { depth: .8, bevelEnabled: false }), neon(C.lantern, 1.5));
  key.position.set(-7, 16, 0); key.rotation.z = .2; key.userData.dynamic = true; g.add(key); g.add(sprite(C.lantern, 10, 0, 16, 0, .35));
  const sg = panel(signTex([{ text: '钥匙铺 KEYS', color: '#fff1c8', glow: C.lantern }], { w: 768, h: 192, border: C.market }), 13, 3.25, 1.3); sg.position.set(0, 6.5, 7.1); g.add(sg);
  g.add(lightPool(C.market, 24, .3));
  return { group: g, anchor: V(0, 30, 0), hub: V(0, 10, 0), update: (t) => { key.rotation.y = Math.sin(t * .7) * .5; } };
}
// ---------------- 市政区 ----------------
function clock() {
  // v3：区块塔。塔身是一节节错位堆叠的石板（每一节 = 一个区块，节间一道细光缝），整体微微扭转；
  //     塔顶是一块向鸟瞰镜头后仰 13° 的钟面板，区块高度是塔上最醒目的读数。
  const g = new THREE.Group(), civ = C.civic;
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(46, 96), new THREE.MeshStandardMaterial({ color: '#1a2333', roughness: .45, metalness: .35 }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = .1; g.add(plaza);
  for (const [r0, k] of [[45.6, .9], [36, .5]]) { const rim = new THREE.Mesh(new THREE.RingGeometry(r0, r0 + .35, 128), neon(civ, k, { side: THREE.DoubleSide })); rim.rotation.x = -Math.PI / 2; rim.position.y = .16; g.add(rim); }
  // 广场铺地的放射细线（指向塔心）
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, l = new THREE.Mesh(new THREE.PlaneGeometry(9, .12), neon('#cfeee0', .35)); l.rotation.set(-Math.PI / 2, 0, -a); l.position.set(Math.cos(a) * 31, .17, Math.sin(a) * 31); g.add(l); }
  g.add(box(22, 1.2, 22, stone, 0, 0, 0)); g.add(box(18, 1.2, 18, stone, 0, 1.2, 0));
  const slabM = new THREE.MeshStandardMaterial({ color: '#3a4659', roughness: .42, metalness: .35 });
  const seamM = neon('#d8f5e6', .95);
  let y = 2.4;
  for (let i = 0; i < 9; i++) {
    const w = 12 - i * .35, h = 6.4, rot = i * .07;
    const sl = box(w, h, w, slabM, 0, y, 0); sl.rotation.y = rot; g.add(sl);
    const se = box(w - 1.6, .7, w - 1.6, seamM, 0, y + h, 0); se.rotation.y = rot; g.add(se);
    y += h + .7;
  }
  // 塔顶钟面板：后仰 13°，放大约 30%（22 → 22×1.3 ≈ 28.6）
  const head = new THREE.Group(); head.position.set(0, y + 15, 0); head.rotation.x = -.23; head.userData.dynamic = true; g.add(head);
  const S = 28.6;
  head.add(new THREE.Mesh(new THREE.BoxGeometry(S + 2, S + 2, 2.4), new THREE.MeshStandardMaterial({ color: '#1e2838', roughness: .35, metalness: .7 })));
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(S + 2.05, S + 2.05, 2.45)), new THREE.LineBasicMaterial({ color: new THREE.Color(civ).multiplyScalar(1.4) })); head.add(frame);
  const [c, x] = canvas(1024, 1024);
  x.fillStyle = '#06100d'; x.fillRect(0, 0, 1024, 1024);
  x.strokeStyle = 'rgba(127,214,160,.25)'; x.lineWidth = 3; x.beginPath(); x.arc(512, 512, 440, 0, 7); x.stroke();
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2 - Math.PI / 2, r0 = i % 5 ? 420 : 400; x.strokeStyle = i % 5 ? 'rgba(220,240,230,.35)' : 'rgba(234,247,239,.8)'; x.lineWidth = i % 5 ? 3 : 6; x.beginPath(); x.moveTo(512 + Math.cos(a) * r0, 512 + Math.sin(a) * r0); x.lineTo(512 + Math.cos(a) * 436, 512 + Math.sin(a) * 436); x.stroke(); }
  x.strokeStyle = civ; x.lineWidth = 14; x.lineCap = 'round'; x.shadowColor = civ; x.shadowBlur = 20; x.beginPath(); x.arc(512, 512, 466, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * .62); x.stroke(); x.shadowBlur = 0;
  x.textAlign = 'center'; x.fillStyle = 'rgba(190,230,210,.75)'; x.font = '600 44px "SF Mono",ui-monospace,Menlo,monospace'; x.fillText('B L O C K', 512, 360);
  x.fillStyle = '#f4fff9'; x.shadowColor = '#bff5d8'; x.shadowBlur = 18; x.font = '700 148px "SF Mono",ui-monospace,Menlo,monospace'; x.fillText('34,469', 512, 520); x.fillText(',021', 512, 668); x.shadowBlur = 0;
  x.fillStyle = 'rgba(190,230,210,.75)'; x.font = '500 40px "SF Mono",ui-monospace,Menlo,monospace'; x.fillText('0.54 s / block', 512, 770);
  const faceM = new THREE.MeshBasicMaterial({ map: tex(c), color: new THREE.Color(1, 1, 1).multiplyScalar(1.3) });
  for (const side of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(S, S), faceM); f.position.z = side * 1.25; if (side < 0) f.rotation.y = Math.PI; head.add(f); }
  // 支撑：塔顶到面板的两根细杆 + 顶部细针与航灯
  for (const dx of [-4, 4]) head.add(box(.5, 10, .5, metal, dx, -S / 2 - 11, 0));
  head.add(cyl(.12, .12, 14, neon('#eaf7ef', 1.5), 0, S / 2 + 1, 0, 6));
  head.add(sprite('#ff3b30', 3, 0, S / 2 + 15.4, 0, 1.6));
  g.add(lightPool(civ, 56, .16));
  return { group: g, anchor: V(0, y + 15 + S / 2 + 22, 0), hub: V(0, y + 15, 0) };
}
// 第三批（v3）：淡色全息线框剪影 + 楼层线 + "施工中"标识（不再是没有标注的黑色方碑）
const holoFill = new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fb8e8').multiplyScalar(.07), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
function soon(kind) {
  const g = new THREE.Group();
  const dims = { gold: [16, 10, 14], post: [34, 14, 22], apartments: [22, 64, 18], courier: [30, 5, 10] }[kind];
  const [w, h, d] = dims, m = box(w, h, d, holoFill); m.userData.dynamic = true; g.add(m);
  g.add(edges(m, '#a9d8ff', .7, .9));
  // 楼层线：每 4 米一圈
  const pts = [];
  for (let yy = 4; yy < h; yy += 4) { const q = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]; for (let k = 0; k < 4; k++) { const [a0, b0] = q[k], [a1, b1] = q[(k + 1) % 4]; pts.push(a0, yy, b0, a1, yy, b1); } }
  const fl = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: new THREE.Color('#a9d8ff').multiplyScalar(.35), transparent: true, opacity: .8 }));
  fl.userData.dynamic = true; g.add(fl);
  const sg = panel(signTex([{ text: '施工中 · SOON', color: '#d8ecff', font: '600 96px -apple-system,"PingFang SC",sans-serif', blur: 0 }], { w: 900, h: 200, bg: 'rgba(10,20,34,.75)', border: 'rgba(169,216,255,.7)', glow: 0 }), Math.min(w * .9, 16), Math.min(w * .9, 16) * 200 / 900, 1);
  sg.position.set(0, Math.min(h * .5, 10) + 2, d / 2 + .3); g.add(sg);
  g.add(sprite('#ffb02e', 3, w / 2, h + 1, d / 2, 1.4));
  // 工地塔吊（v4）：全息线框融进城市——像一处正在盖楼的真实工地
  const crane = new THREE.MeshStandardMaterial({ color: '#c99a3a', roughness: .6, metalness: .4, emissive: '#3a2a0c', emissiveIntensity: .5 });
  const mh = Math.max(h + 26, 40), mx = w / 2 + 5, mz = -d / 2 - 2;
  g.add(box(2, mh, 2, crane, mx, 0, mz));
  g.add(box(46, 1.4, 1.4, crane, mx - 14, mh, mz)); g.add(box(4, 3, 3, crane, mx + 8, mh - 3, mz));
  g.add(box(.15, mh * .55, .15, crane, mx - 24, mh * .45, mz));
  g.add(sprite('#ff3b30', 3.2, mx - 37, mh + 1.2, mz, 1.6)); g.add(sprite('#ffb02e', 2.6, mx, mh + 2, mz, 1.3));
  g.add(lightPool('#ffcf8a', Math.max(w, d) * .9, .22));
  return { group: g, anchor: V(0, Math.max(h, mh) + 10, 0), hub: null, soon: true };
}

export const BUILDERS = { fx, mint, vault, port, lighthouse, bazaar, vending, keys, clock,
  gold: () => soon('gold'), post: () => soon('post'), apartments: () => soon('apartments'), courier: () => soon('courier') };
