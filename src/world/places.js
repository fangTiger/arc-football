import { lang, t } from './i18n-city-common.js';
import { createLighthouseBeam } from '../venue/lighthouse/beam.js';
// 场所构建器：每个场所返回 { id, group, anchor（标签位置）, hub（数据流端点）, update? }
// 首批/第二批亮灯；第三批用暗色剪影 + "施工中"脚手架（status: 'soon'）
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C, rng, canvas, tex, neon, glowTex, signTex, lightPool, box, cyl, boxOutline, fbox, prism, torus, disk } from './kit.js';

const dark = new THREE.MeshStandardMaterial({ color: '#141a26', roughness: .7, metalness: .3 });
const stone = new THREE.MeshStandardMaterial({ color: '#1d2333', roughness: .55, metalness: .2 });
const metal = new THREE.MeshStandardMaterial({ color: '#232a3a', roughness: .35, metalness: .8 });
const silhouette = new THREE.MeshStandardMaterial({ color: '#0b0f18', roughness: .9, metalness: .1 });
const glow = (col, k = 1.6) => new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(col).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
// 画质档位：低档（手机）去掉装饰性光晕精灵、减少灯笼数量与面数
let LOW = false;
export function setPlaceQuality(q) { LOW = q === 'low'; }
function sprite(col, s, x, y, z, k) { if (LOW) { const o = new THREE.Object3D(); o.position.set(x, y, z); return o; } const sp = new THREE.Sprite(glow(col, k)); sp.scale.set(s, s, 1); sp.position.set(x, y, z); sp.userData.dynamic = true; return sp; }
function panel(t, w, h, k = 1.3) {
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color().setScalar(k), transparent: true }));
  sign.userData.sign = k;
  sign.userData.dynamic = true;
  return sign;
}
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
const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);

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
  const ped = new THREE.Mesh(prism([[-28, 0], [28, 0], [0, 7]], 3), stone);
  ped.position.set(0, 21, 14); g.add(ped);
  g.add(box(56, .35, 3.4, neon(C.gold, 1.3), 0, 21, 15.6));
  // 屋顶汇率大屏（蓝金翻牌）
  const [c, x] = canvas(1600, 760);
  function setRate(title, rate, detail) {
    x.fillStyle = '#04070f'; x.fillRect(0, 0, 1600, 760);
    x.strokeStyle = C.gold; x.lineWidth = 10; x.strokeRect(14, 14, 1572, 732);
    x.textAlign = 'center'; x.font = '700 72px sans-serif'; x.fillStyle = '#9fb8ff';
    x.fillText(title, 800, 130, 1460);
    x.font = '600 58px monospace'; x.fillText('EURC / USDC', 800, 240);
    x.fillStyle = C.gold; x.font = '800 200px monospace'; x.fillText(rate, 800, 510, 1460);
    x.font = '600 50px sans-serif'; x.fillText(detail, 800, 665, 1460);
    scr.needsUpdate = true;
  }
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
  // 两块近景招牌共用图集和一次绘制，保持地图总览的绘制预算。
  const [signArt, ink] = canvas(1024, 512);
  const labels = [
    signTex([
      { text: () => t('citySignFx'), font: '700 104px Georgia,"Songti SC",serif', y: 83, color: '#ffe6ab' },
      { text: () => lang() === 'zh' ? 'NIGHT EXCHANGE' : '', font: '700 52px Georgia,serif', y: 178, color: '#e6c995' },
    ], { w: 1024, h: 256, border: '#b38d57', bg: '#112322', glow: 4 }),
    signTex([{ text: () => t('citySignEuro'), color: '#9fb8ff', font: '700 112px system-ui,sans-serif' }],
      { w: 1024, h: 256, border: C.euro }),
  ];
  const surfaces = [[22, 5.5, 0, 16.32, 17.25], [11, 2.75, 34, 9.5, 13.3]].map(([w, h, x, y, z], i) => {
    const surface = new THREE.PlaneGeometry(w, h).translate(x, y, z);
    const uv = surface.attributes.uv;
    for (let n = 0; n < uv.count; n++) uv.setY(n, .5 * (1 - i) + (uv.getY(n) * 254 + 1) / 512);
    return surface;
  });
  const atlas = tex(signArt);
  atlas.userData.localize = () => {
    labels.forEach((label, i) => {
      label.userData.localize();
      ink.clearRect(0, i * 256, 1024, 256);
      ink.drawImage(label.image, 0, i * 256);
    });
    atlas.needsUpdate = true;
  };
  atlas.userData.localize();
  const signs = panel(atlas, 1, 1, 1.10);
  signs.geometry.dispose();
  signs.geometry = mergeGeometries(surfaces);
  surfaces.forEach(surface => surface.dispose());
  g.add(signs);
  g.add(lightPool(C.gold, 56, .28), lightPool(C.euro, 26, .3).translateX(34));
  const [hintCanvas, hintInk] = canvas(1024, 224);
  const hint = panel(tex(hintCanvas), 22, 4.8, 1.5);
  hint.position.set(0, 11, 17.5);
  hint.visible = false;
  g.add(hint);
  let printedHint;
  return { group: g, anchor: V(0, 250, -6), hub: V(0, 30, 6), beamTarget: V(0, 239, -6), setRate,
    approvalHint(text, strength) {
      hint.visible = strength > 0;
      if (!hint.visible) return;
      if (text !== printedHint) {
        printedHint = text;
        const art = signTex([{ text, color: '#fff4b6', font: text.length > 16 ? '700 47px system-ui,sans-serif' : '700 115px system-ui,sans-serif' }],
          { w: 1024, h: 224, border: C.gold, bg: '#372619' });
        hintInk.drawImage(art.image, 0, 0);
        art.dispose();
        hint.material.map.needsUpdate = true;
      }
      hint.material.color.setScalar(1 + strength * .9);
    },
  };
}
function mintFacade(group) {
  const [surface, ctx] = canvas(512, 160);
  ctx.fillStyle = '#242330';
  ctx.fillRect(0, 0, 512, 160);
  // 把檐下暖光、墙脚洗墙灯和高窗一起烘进四面共用的立面贴图。
  const wash = ctx.createLinearGradient(0, 0, 0, 160);
  wash.addColorStop(0, '#694638');
  wash.addColorStop(.38, '#3c3031');
  wash.addColorStop(.76, '#31252a');
  wash.addColorStop(1, '#625041');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 512, 160);
  for (let x = 32; x < 512; x += 64) {
    const pool = ctx.createRadialGradient(x, 160, 2, x, 155, 72);
    pool.addColorStop(0, '#ffbd79');
    pool.addColorStop(.27, '#b16d46b0');
    pool.addColorStop(1, '#76472f00');
    ctx.fillStyle = pool;
    ctx.fillRect(x - 40, 80, 80, 80);
  }
  ctx.fillStyle = '#28212a70';
  for (let y = 3; y < 160; y += 7) {
    ctx.fillRect(0, y, 512, 1);
    for (let x = y % 2 ? 0 : 12; x < 512; x += 24) ctx.fillRect(x, y, 1, 7);
  }
  const glass = ctx.createLinearGradient(0, 18, 0, 58);
  glass.addColorStop(0, '#ffe4b3');
  glass.addColorStop(.55, '#ffb267');
  glass.addColorStop(1, '#c67b50');
  for (let x = 8; x < 512; x += 64) {
    ctx.fillStyle = '#211c24';
    ctx.fillRect(x - 3, 14, 54, 47);
    ctx.fillStyle = glass;
    ctx.fillRect(x, 18, 48, 40);
    ctx.fillStyle = '#6d4938';
    ctx.fillRect(x + 15, 18, 2, 40);
    ctx.fillRect(x + 31, 18, 2, 40);
    ctx.fillRect(x, 36, 48, 2);
  }
  const mat = new THREE.MeshBasicMaterial({ map: tex(surface) });
  for (const direction of [1, -1]) {
    const front = new THREE.Mesh(new THREE.PlaneGeometry(46, 14), mat);
    front.position.set(0, 7, direction * 14.02);
    front.rotation.y = direction < 0 ? Math.PI : 0;
    const side = new THREE.Mesh(new THREE.PlaneGeometry(28, 14), mat);
    side.position.set(direction * 23.02, 7, 0);
    side.rotation.y = direction * Math.PI / 2;
    group.add(front, side);
  }
}

function mint() {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: '#392d2c', emissive: '#352724', emissiveIntensity: .8, roughness: .75 });
  const trim = neon('#ffc58f', 1.1);
  g.add(box(46, 14, 28, shell, 0, 0, 0));
  mintFacade(g);
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0, 5.2, 5, 3, 1), shell);
    p.rotation.set(0, 0, Math.PI / 2);
    p.scale.set(1, 1, 5.4);
    p.position.set(-18 + i * 9, 16, 0);
    p.rotation.order = 'YXZ';
    g.add(p, box(.3, .3, 26, trim, -18 + i * 9 + 2.2, 17.2, 0));
  }
  // 屋檐环形灯带、招牌灯和检修灯沿用屋顶天窗的静态合批。
  for (const side of [-1, 1]) {
    g.add(box(46.7, .38, .4, trim, 0, 13.72, side * 14.2));
    g.add(box(.4, .38, 28.4, trim, side * 23.15, 13.72, 0));
  }
  g.add(box(22, .28, .42, trim, 0, 19.36, 14.3));
  const chimneyLight = neon(C.orange, 1.1).clone();
  const smoke = [];
  const vapour = new THREE.SpriteMaterial({ map: glowTex(), color: '#877d76', depthWrite: false, transparent: true });
  for (const [i, [cx, h]] of [[-14, 42], [-6, 34]].entries()) {
    const cap = cyl(2.5, 2.5, .5, chimneyLight, cx, h - .4, -10, 14);
    g.add(cyl(2.4, 3.2, h, shell, cx, 0, -10, 14), cap);
    for (const fraction of [.43, .66, .85]) {
      const radius = 3.28 - fraction * .8;
      g.add(cyl(radius, radius, .26, trim, cx, h * fraction, -10, 14));
    }
    const puff = new THREE.Sprite(vapour.clone());
    puff.userData.dynamic = true;
    puff.position.set(cx, h, -10);
    g.add(puff);
    smoke.push({ puff, cx, h, offset: i * .5 });
  }
  // 熔炉窗：冲压与熔炼的火光（铸造 / 销毁）
  g.add(box(10, 3.6, .2, neon('#ff8a3a', 1.05), 10, 2, 14.1));
  g.add(sprite('#ff8a2a', 14, 10, 3.8, 15, .28));
  g.add(lightPool('#ff8a2a', 22, .32).translateX(10).translateY(-16));
  // 招牌：干净的字牌，不用金币图形
  const sg = panel(signTex([{ text: () => t('citySignMint'), color: '#ffe3c2', font: '700 110px -apple-system,"PingFang SC",sans-serif', glow: '#ff9a3c', blur: 10, y: 98 }, { text: () => lang() === 'zh' ? 'THE MINT' : '', color: '#c9b8a6', font: '600 46px "SF Mono",ui-monospace,Menlo,monospace', blur: 0, y: 196 }], { w: 1024, h: 280, bg: 'rgba(8,10,16,.88)', border: 'rgba(255,170,100,.7)', glow: 6 }), 22, 6, 1.05);
  sg.position.set(0, 22.5, 14.2); g.add(sg);
  return {
    group: g, anchor: V(0, 50, 0), hub: V(8, 18, 6), beamTarget: V(2, 19, 4),
    update(time, { mintHeat = 0 } = {}) {
      chimneyLight.color.set(C.orange).multiplyScalar(1.1 + mintHeat * .48);
      for (const { puff, cx, h, offset } of smoke) {
        const q = (time / 8 + offset) % 1;
        puff.position.set(cx + q * 7, h + 1 + q * 19, -10 - q * 3);
        puff.scale.setScalar(5 + q * 11);
        puff.material.opacity = .40 * Math.sin(Math.PI * q) * (1 + mintHeat * .13);
      }
    },
  };
}
function vault() {
  const g = new THREE.Group();
  g.add(cyl(20, 22, 15, stone, 0, 0, 0, 48));
  for (const y of [4, 9, 14]) g.add(cyl(20.3, 20.3, .18, neon(C.finance, 1.4), 0, y, 0, 48));
  g.add(cyl(14, 20, 4, metal, 0, 15, 0, 48));
  const door = new THREE.Group(); door.position.set(0, 7.5, 21.6);
  const ring = new THREE.Mesh(torus(6.4, .35, 10, 48), neon(C.gold, 1.35)); door.add(ring);
  // 门板：同心凹槽 + 放射铆钉（贴图 + 凹凸），中心转盘
  const [dc, dx] = canvas(512, 512); dx.fillStyle = '#7a8496'; dx.fillRect(0, 0, 512, 512);
  for (const [r0, w, a] of [[236, 14, .55], [196, 8, .45], [150, 10, .5], [104, 6, .45], [62, 8, .5]]) { dx.strokeStyle = `rgba(10,14,22,${a})`; dx.lineWidth = w; dx.beginPath(); dx.arc(256, 256, r0, 0, 7); dx.stroke(); }
  for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2; dx.fillStyle = 'rgba(220,226,236,.8)'; dx.beginPath(); dx.arc(256 + Math.cos(an) * 216, 256 + Math.sin(an) * 216, 7, 0, 7); dx.fill(); }
  for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; dx.strokeStyle = 'rgba(10,14,22,.35)'; dx.lineWidth = 4; dx.beginPath(); dx.moveTo(256 + Math.cos(an) * 110, 256 + Math.sin(an) * 110); dx.lineTo(256 + Math.cos(an) * 146, 256 + Math.sin(an) * 146); dx.stroke(); }
  const dt = tex(dc);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 1, 48), [metal, new THREE.MeshStandardMaterial({ map: dt, bumpMap: dt, bumpScale: 2.5, roughness: .4, metalness: .85 }), metal]);
  plate.rotation.x = Math.PI / 2; door.add(plate);
  // 低档把凹槽和门体金属合批，为金库招牌保留一次绘制。
  const groove = LOW ? metal : new THREE.MeshStandardMaterial({ color: '#0d1119', roughness: .7, metalness: .6 });
  for (const [radius, thickness] of [[4.6, .14], [2.6, .12]]) {
    const rim = new THREE.Mesh(torus(radius, thickness, 8, 64), groove);
    rim.position.z = .52;
    door.add(rim);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, .8, 24), metal); hub.rotation.x = Math.PI / 2; hub.position.z = .7; door.add(hub);
  for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.24, 4.4, .24), neon(C.gold, 1.1)); sp.rotation.z = i * Math.PI / 3; sp.position.z = .9; door.add(sp); } // 转盘手柄
  g.add(door); g.add(sprite(C.gold, 14, 0, 8, 23, .45));
  const sign = panel(signTex([
    { text: () => t('citySignVault'), color: '#ffe7b5', font: '750 108px system-ui,"PingFang SC",sans-serif', y: 111 },
  ], { w: 1024, h: 220, bg: '#162126', border: '#c99d60', glow: 0 }), 23, 5, 1.0);
  sign.position.set(0, 17.35, 20.25);
  g.add(sign);
  g.add(lightPool(C.finance, 40, .3));
  return { group: g, anchor: V(0, 40, 0), hub: V(0, 20, 0), beamTarget: V(0, 19, 0) };
}
// ---------------- 港口区 ----------------
export function buildHarbor() {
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
  // 泊位灯桩
  for (let i = 0; i < 7; i++) { g.add(cyl(.5, .5, 6, metal, -100 + i * 32, 2, -16, 8)); g.add(sprite('#8fe3ff', 2.4, -100 + i * 32, 8.5, -16, 1.4)); }
  g.add(lightPool('#5fa8e8', 80, .18).translateZ(-10));
  return { group: g };
}
function lighthouse() {
  const g = new THREE.Group();
  g.add(cyl(16, 20, 4, stone, 0, -2, 0, 20));
  const [c, x] = canvas(64, 512); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#9aa1ad' : '#5a2c2e'; x.fillRect(0, i * 64, 64, 64); }
  const stripes = tex(c);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.6, 44, 20), new THREE.MeshStandardMaterial({
    map: stripes, roughness: .5, emissiveMap: stripes, emissive: '#bac2d1', emissiveIntensity: .24,
  }));
  tower.position.y = 24; g.add(tower);
  const lantern = new THREE.Group();
  lantern.userData.dynamic = true;
  const beacon = cyl(2.6, 2.6, 4, neon('#fff1d0', 1.35).clone(), 0, 47.3, 0, 16);
  beacon.userData.sign = 1.35;
  beacon.userData.signColor = beacon.material.color.clone().multiplyScalar(1 / 1.35);
  lantern.add(beacon, cyl(.2, 3.6, 3, metal, 0, 51.8, 0, 16), sprite('#fff1c2', 7, 0, 49, 0, .9));
  g.add(lantern, cyl(5, 5, .8, metal, 0, 46, 0, 20), lightPool('#fff1c2', 30, .16));
  const beam = createLighthouseBeam(g);
  return { group: g, anchor: V(0, 64, 0), hub: V(0, 8, 0), beam,
    setRoomOpen(open) { lantern.visible = !open; },
    update(time, { lighthouseStart }) { beam.update(time, lighthouseStart); },
  };
}
// ---------------- 市集区 ----------------
function bazaar() {
  const g = new THREE.Group(), r = rng(9);
  const stallN = 36, base = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 3.2, 5), dark, stallN);
  const roofs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0, 4.8, 2.6, 4), new THREE.MeshStandardMaterial({ roughness: .56, emissive: '#4c152e', emissiveIntensity: .26 }), stallN);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), cc = new THREE.Color(), pal = [C.market, C.lantern, '#b84a7e'];
  const spots = [];
  for (let i = 0; i < stallN; i++) { const row = i % 4, col = Math.floor(i / 4), x = -36 + col * 9, z = -21 + row * 14 + (row > 1 ? 4 : 0); spots.push([x, z]);
    base.setMatrixAt(i, m4.makeTranslation(x, 1.6, z)); roofs.setMatrixAt(i, m4.compose(V(x, 4.5, z), q, V(1, 1, 1))); roofs.setColorAt(i, cc.set(pal[Math.floor(r() * pal.length)])); }
  g.add(base, roofs);
  // 灯笼串：悬链线上的实例化光球
  const LN = LOW ? 160 : 480, lan = new THREE.InstancedMesh(new THREE.SphereGeometry(.55, LOW ? 4 : 6, LOW ? 2 : 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), LN);
  let k = 0;
  for (const z of [-14, -7, 7, 14, 0]) for (let s = 0; s < 4; s++) { const x0 = -40 + s * 21, x1 = x0 + 21; for (let i = 0; i <= 22 && k < LN; i += LOW ? 3 : 1) { const u = i / 22, x = x0 + (x1 - x0) * u, y = 9.5 - 2.2 * 4 * u * (1 - u); lan.setMatrixAt(k, m4.makeTranslation(x, y, z)); lan.setColorAt(k++, cc.set(r() < .7 ? C.lantern : C.market).multiplyScalar(1.15 + r() * .35)); } }
  lan.count = k; g.add(lan);
  for (const x of [-40, -19, 2, 23, 44]) for (const z of [-14, -7, 0, 7, 14]) g.add(cyl(.25, .25, 10, metal, x, 0, z, 6));
  // 牌坊
  for (const x of [-46, 46]) g.add(box(1.2, 16, 1.2, neon(C.market, 1.1), x, 0, 26));
  g.add(box(96, 2.4, 2.4, dark, 0, 16, 26));
  const sg = panel(signTex([{ text: () => t('citySignBazaar'), color: '#ffe3f0', glow: C.market, blur: 8 }], { w: 1400, h: 200, border: 'rgba(224,85,155,.8)', glow: 6 }), 55, 7.85, 1.18); sg.position.set(0, 18.6, 27.3); g.add(sg);
  g.add(lightPool(C.market, 64, .26), lightPool(C.lantern, 46, .22));
  return { group: g, anchor: V(0, 34, 0), hub: V(0, 12, 0),
    activity(level) { lan.material.color.setScalar(level); },
  };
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
    x.font = '800 52px ui-monospace,Menlo,monospace'; x.fillStyle = '#f2f5fb'; x.textAlign = 'center'; x.fillText('x402', 128, 390); x.font = '600 30px ui-monospace'; x.fillStyle = col; x.fillText('USDC', 128, 432);
    x.restore();
    g.add(box(3.6, 7, 2.6, dark, -28 + i * 8, 0, -5.6));
    const pg = new THREE.PlaneGeometry(3.6, 7), uv = pg.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 8);
    pg.translate(-28 + i * 8, 3.5, -5.6 + 1.31); fronts.push(pg);
    g.add(sprite(col, 5, -28 + i * 8, 3.5, -3, .35));
  });
  const fm = new THREE.Mesh(mergeGeometries(fronts), new THREE.MeshBasicMaterial({ map: tex(c), color: new THREE.Color(1, 1, 1).multiplyScalar(1.05) }));
  fm.userData.dynamic = true; g.add(fm);
  g.add(box(54, 7.2, 1.2, dark, 0, 10.8, 16));
  for (const x of [-25.8, 25.8]) g.add(box(.45, 7.2, .24, neon(C.market, 1.5), x, 10.8, 16.66));
  const sg = panel(signTex([{ text: () => t('citySignVending'), color: '#fff0f6', glow: C.market, blur: 10 }],
    { w: 1440, h: 240, font: '700 96px system-ui, sans-serif', border: 'rgba(255,135,188,.9)', glow: 8 }), 50, 8.3, 1.32);
  sg.position.set(0, 14.55, 16.68); g.add(sg);
  g.add(lightPool(C.market, 40, .3));
  return { group: g, anchor: V(0, 28, 0), hub: V(0, 9, -4) };
}
function keys() {
  const g = new THREE.Group();
  const oak = new THREE.MeshStandardMaterial({ color: '#634235', roughness: .72 });
  g.add(fbox(18, 9, 14, { base: '#332126', style: 3, district: 3, temp: 0, seed: .44 }, 0, 0, 0));
  g.add(box(19.4, .8, 15.6, oak, 0, 9, 0));
  g.add(box(19.5, .18, .23, neon('#d4a678', .78), 0, 9.19, 7.81));
  g.add(box(18.6, .7, 3.5, oak, 0, 0, 7.55));
  for (const x of [-6.1, 5.9]) {
    g.add(box(4.7, 3.3, .25, oak, x, 1.23, 7.15), box(4.2, 2.86, .27, neon('#df9e64', .66), x, 1.45, 7.3));
    g.add(box(.22, 2.86, .33, oak, x, 1.45, 7.5), box(4.2, .19, .35, oak, x, 3, 7.5));
  }
  g.add(box(3.18, 4.24, .24, oak, 0, .58, 7.18), box(2.59, 2.31, .32, neon('#ddad76', .6), 0, 1.84, 7.34));
  const key = new THREE.Group(), keyMaterial = neon(C.lantern, 1.5);
  key.add(new THREE.Mesh(torus(2.3, .85, 6, 24), keyMaterial));
  key.add(box(11, 1.4, .8, keyMaterial, 8.2, -.7), box(1.7, 2, .8, keyMaterial, 13, -2.5), box(1.5, 1.6, .8, keyMaterial, 10.3, -2.2));
  key.position.set(-7, 16, 0); key.rotation.z = .2; key.userData.dynamic = true; g.add(key); g.add(sprite(C.lantern, 10, 0, 16, 0, .35));
  const sg = panel(signTex([
    { text: () => t('citySignKeys'), color: '#fff1c8', font: '750 92px system-ui,sans-serif', y: 64 },
    { text: () => lang() === 'zh' ? 'KEY CUTTER' : '', color: '#edbc83', font: '700 58px system-ui,sans-serif', y: 145 },
  ], { w: 768, h: 208, border: '#be8c61', bg: '#271a16', glow: 4 }), 17, 4.6, 1.24);
  sg.position.set(0, 6.8, 7.57);
  g.add(sg);
  g.add(lightPool(C.market, 24, .3));
  return { group: g, anchor: V(0, 30, 0), hub: V(0, 10, 0), activity(level) { keyMaterial.color.set(C.lantern).multiplyScalar(level * 1.5); },
    update: (t) => { key.rotation.y = Math.sin(t * .7) * .5; } };
}
// ---------------- 市政区 ----------------
function clock() {
  // v3：区块塔。塔身是一节节错位堆叠的石板（每一节 = 一个区块，节间一道细光缝），整体微微扭转；
  //     塔顶是一块向鸟瞰镜头后仰 13° 的钟面板，区块高度是塔上最醒目的读数。
  const g = new THREE.Group(), civ = C.civic;
  const plaza = new THREE.Mesh(disk(46, 96), new THREE.MeshStandardMaterial({ color: '#1a2333', roughness: .45, metalness: .35 }));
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
  const frame = new THREE.LineSegments(boxOutline(S + 2.05, S + 2.05, 2.45), new THREE.LineBasicMaterial({ color: new THREE.Color(civ).multiplyScalar(1.4) })); head.add(frame);
  const [c, x] = canvas(1024, 1024);
  x.fillStyle = '#06100d'; x.fillRect(0, 0, 1024, 1024);
  x.strokeStyle = 'rgba(127,214,160,.25)'; x.lineWidth = 3; x.beginPath(); x.arc(512, 512, 440, 0, 7); x.stroke();
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2 - Math.PI / 2, r0 = i % 5 ? 420 : 400; x.strokeStyle = i % 5 ? 'rgba(220,240,230,.35)' : 'rgba(234,247,239,.8)'; x.lineWidth = i % 5 ? 3 : 6; x.beginPath(); x.moveTo(512 + Math.cos(a) * r0, 512 + Math.sin(a) * r0); x.lineTo(512 + Math.cos(a) * 436, 512 + Math.sin(a) * 436); x.stroke(); }
  const marks = x.getImageData(0, 0, 1024, 1024);
  const faceM = new THREE.MeshBasicMaterial({ map: tex(c), color: new THREE.Color().setScalar(1.3) });
  let tick = 0;
  function setHead(height, label, seconds, animate = true) {
    if (animate) tick = (tick + 1) % 60;
    x.putImageData(marks, 0, 0);
    const a = tick * Math.PI / 30 - Math.PI / 2;
    x.strokeStyle = civ; x.lineWidth = 16; x.beginPath(); x.arc(512, 512, 466, a, a + .08); x.stroke();
    x.textAlign = 'center'; x.fillStyle = civ; x.font = '54px sans-serif'; x.fillText(label, 512, 355, 740);
    x.fillStyle = '#f4fff9'; x.font = 'bold 110px monospace'; x.fillText(height ? '#' + height.toLocaleString() : '—', 512, 565, 790);
    x.fillStyle = civ; x.font = '52px monospace'; x.fillText(seconds ?? '—', 512, 725, 720);
    faceM.map.needsUpdate = true;
  }
  for (const side of [1, -1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(S, S), faceM); f.position.z = side * 1.25; if (side < 0) f.rotation.y = Math.PI; head.add(f); }
  // 支撑：塔顶到面板的两根细杆 + 顶部细针与航灯
  for (const dx of [-4, 4]) head.add(box(.5, 10, .5, metal, dx, -S / 2 - 11, 0));
  head.add(cyl(.12, .12, 14, neon('#eaf7ef', 1.5), 0, S / 2 + 1, 0, 6));
  head.add(sprite('#ff3b30', 3, 0, S / 2 + 15.4, 0, 1.6));
  g.add(lightPool(civ, 56, .16));
  return { group: g, anchor: V(0, y + 15 + S / 2 + 22, 0), hub: V(0, y + 15, 0), setHead };
}
function gold() {
  const group = new THREE.Group(), brass = neon('#e6bb6c', .63);
  const oak = new THREE.MeshStandardMaterial({ color: '#523124', roughness: .52 });
  group.add(box(30, 1, 23, stone), box(26, 13, 18, oak, 0, 1, -1));
  group.add(box(27.5, 1.52, 19.5, metal, 0, 13.1, -.7));
  group.add(box(26.4, .24, 2, brass, 0, 12.87, 8.57));
  for (const x of [-11.2, -5.45, 5.45, 11.2]) {
    group.add(box(.36, 9.2, .41, brass, x, 1, 8.03));
  }
  for (const x of [-8.25, 8.25]) {
    group.add(box(5.58, 5.5, .32, metal, x, 2, 8.18));
    group.add(box(4.92, 4.9, .2, neon('#eabc78', .76), x, 2.3, 8.41));
    group.add(box(.16, 4.93, .38, oak, x, 2.3, 8.54));
  }
  group.add(box(8.8, 7.9, .4, dark, 0, 1.05, 8.16));
  group.add(box(7.56, 7.25, .25, neon('#b9a087', .5), 0, 1.1, 8.43));
  group.add(box(.18, 7.25, .37, oak, 0, 1.1, 8.59));
  const sign = panel(signTex([{ text: () => t('citySignGold'), color: '#ffe9ad', font: '750 104px system-ui,"PingFang SC",sans-serif', blur: 0 }],
    { w: 860, h: 186, bg: '#260f0b', border: '#b18b50', glow: 0 }), 23.2, 4.26, 1.14);
  sign.position.set(0, 10.75, 8.65);
  group.add(sign, lightPool('#ffc777', 28, .35).translateZ(10));
  return { group, anchor: V(0, 20, 0), hub: V(0, 5, 9) };
}

function apartments() {
  const group = new THREE.Group();
  group.add(box(45, 1.4, 29, stone));
  group.add(fbox(33, 79, 21, { base: '#343e53', style: 1, district: 4, temp: 0, occ: .56, seed: .51 }, 0, 1.4, -3));
  group.add(fbox(10, 68, 17, { base: '#2e3649', style: 1, district: 4, temp: 0, occ: .45, seed: .62 }, 18, 1.4, -4.5));
  for (const x of [-15.8, -5.4, 5.4, 15.8]) group.add(box(.48, 76, .65, stone, x, 3.7, 7.64));
  group.add(box(37, .84, 22, metal, 0, 80.2, -2.7));
  for (const x of [-7.2, 8.2]) {
    group.add(cyl(2.46, 2.46, 3.8, stone, x, 81, -.8, 26));
    group.add(cyl(2, 2.63, 1.2, metal, x, 84.6, -.8, 26));
    group.add(box(.22, 7.4, .24, metal, x + 4, 81, -3));
  }
  group.add(box(34, 7.2, 5.6, metal, 0, 1.4, 9.1));
  for (const x of [-12, -6, 0, 6, 12]) group.add(box(5.16, 4.4, .22, neon('#edc498', .67), x, 2.05, 12));
  group.add(box(24, .46, 5.2, stone, 0, 6.35, 12.9));
  const sign = panel(signTex([{ text: () => t('citySignApartments'), color: '#fff1c6', font: '720 86px system-ui,"PingFang SC",sans-serif', blur: 0 }],
    { w: 1240, h: 208, bg: '#14202b', border: '#b3a487', glow: 0 }), 31.5, 5.12, 1.12);
  sign.position.set(0, 10.6, 12);
  group.add(sign, lightPool('#eec48a', 28, .29).translateZ(12));
  return { group, anchor: V(0, 91, 0), hub: V(0, 8, 14) };
}

function post() {
  const group = new THREE.Group();
  const masonry = new THREE.MeshStandardMaterial({ color: '#78534c', roughness: .8, emissive: '#3b241b', emissiveIntensity: .48 });
  const limestone = new THREE.MeshStandardMaterial({ color: '#a39480', roughness: .69, emissive: '#564335', emissiveIntensity: .65 });
  const glass = neon('#ffcf8d', .84), doorway = neon('#948480', .65);
  group.add(box(38, .9, 27, stone), box(33, 14.3, 21, masonry, 0, .9, -1.8));
  group.add(box(35.5, .67, 23, limestone, 0, 15.2, -1.8));
  group.add(box(34, 1.2, 21, metal, 0, 15.87, -1.8));
  for (const x of [-12.5, -7, 7, 12.5]) {
    group.add(box(4.2, 6, .38, limestone, x, 3.25, 8.77),
      box(3.57, 5.35, .32, glass, x, 3.55, 9.02),
      box(.17, 5.36, .32, masonry, x, 3.55, 9.2),
      box(3.57, .16, .32, masonry, x, 6.1, 9.2));
  }
  group.add(box(7.2, 7.6, .38, limestone, 0, 1.3, 8.83),
    box(6.35, 7.13, .3, doorway, 0, 1.34, 9.09),
    box(.18, 7.14, .35, metal, 0, 1.34, 9.25));
  group.add(box(12, .48, 7.6, limestone, 0, 8.6, 12),
    box(11, .17, 4.65, limestone, 0, .66, 12.2));
  for (const x of [-4.85, 4.85]) {
    group.add(box(.98, 7.6, .98, limestone, x, 1.05, 14.6),
      box(1.42, .45, 1.42, limestone, x, 1.03, 14.6),
      box(1.42, .45, 1.42, limestone, x, 8.18, 14.6),
      box(.32, .52, .24, glass, x, 6.64, 15.17));
  }
  const sign = panel(signTex([
    { text: '邮局', color: '#f9dfa3', font: '760 90px system-ui,"PingFang SC",sans-serif', y: 78, blur: 0 },
    { text: 'POST OFFICE', color: '#f9dfa3', font: '700 50px system-ui,sans-serif', y: 163, blur: 0 },
  ], { w: 750, h: 220, bg: '#303533', border: '#ab9371', glow: 0 }), 15.5, 4.0, 1.05);
  sign.position.set(0, 11.8, 9);
  group.add(sign, lightPool('#ffd39b', 32, .37).translateZ(13));
  return { group, anchor: V(0, 22, 0), hub: V(0, 5, 13) };
}

function arcade() {
  const group = new THREE.Group();
  const pink = neon('#ff5895', 1.7), ice = neon('#6ce8e5', 1.3), warm = neon('#ffb765', .92);
  group.add(box(39, .7, 28, stone), box(35, 13, 23, dark, 0, .7, -1),
    box(37, .6, 25, metal, 0, 13.7, -1), box(37.2, .25, .35, pink, 0, 14.35, 11.4),
    box(35, 1.2, 4.4, metal, 0, 7.5, 10.8), box(35, .15, .35, ice, 0, 7.5, 13.1));
  group.add(box(9, 6.5, .3, ice, 0, .8, 10.6), box(8.4, 6.15, .32, metal, 0, .8, 10.8));
  for (const side of [-1, 1]) {
    group.add(box(10.5, 4.7, .32, warm, 11 * side, 1.8, 10.7),
      box(.16, 4.7, .34, metal, 11 * side, 1.8, 10.9),
      box(.25, 5.4, .25, pink, 16.1 * side, 1.6, 11));
  }
  const sign = panel(signTex([
    { text: '游戏厅', color: '#ffe4ef', font: '800 87px system-ui,sans-serif', y: 78 },
    { text: 'A R C A D E', color: '#91fff2', font: '800 43px monospace', y: 154 },
  ], { w: 780, h: 226, bg: '#201127', border: '#f87bb2', glow: 9 }), 25, 6.5, 1.25);
  sign.position.set(0, 11.2, 12.1);
  group.add(sign, lightPool('#e75baf', 28, .4).translateZ(10));
  return { group, anchor: V(0, 22, 0), hub: V(0, 6, 13) };
}

function dock() {
  const group = new THREE.Group();
  const ink = '#99e5ea';
  const sign = panel(signTex([{ text: () => t('cityPlace_dock'), color: ink, blur: 0 }],
    { w: 1024, h: 200, font: '740 111px system-ui,"PingFang SC",sans-serif', bg: '#102631', border: '#55acb4', glow: 0 }), 66, 13, 1.12);
  sign.position.set(0, 22, 4.2);
  group.add(box(69, 15, 6, dark, 0, 15, 0), sign, lightPool(ink, 48, .24).translateZ(7));
  for (const x of [-29, 29]) group.add(box(2, 19, 2, metal, x, 0, 0));
  return { group, anchor: V(0, 44, 4), hub: V(0, 16, 4) };
}

function exchange() {
  const group = new THREE.Group(), ink = '#9df5ee';
  group.add(box(58, 2, 46, stone), box(54, 18, 42, dark, 0, 2, 0));
  group.add(fbox(37, 125, 30, {
    base: '#223b51', style: 1, district: 1, temp: 20, occ: .58, seed: .81,
  }, 0, 20, -2), box(37.8, 1.2, 31, metal, 0, 145, -2));
  group.add(box(54.7, 1.1, 42.7, metal, 0, 20, 0));
  const mullion = neon('#7fd9e2', .9);
  for (const side of [-1, 1]) {
    group.add(box(38, .24, .3, mullion, 0, 146.2, -2 + side * 15.4),
      box(.3, .24, 30.8, mullion, side * 18.86, 146.2, -2));
  }
  for (const x of [-18, 18]) for (const z of [-17.25, 13.25]) {
    group.add(box(.32, 126, .32, mullion, x, 20, z));
  }
  group.add(box(16, 9, 1.2, metal, 0, 2, 21.3),
    box(12, 7.7, .4, neon('#c0d8bc', .55), 0, 2.4, 22.1),
    box(.25, 7.7, .55, stone, 0, 2.4, 22.3));
  const sign = panel(signTex([{ text: () => t('cityPlace_exchange'), color: ink, blur: 0 }],
    { w: 768, h: 164, font: '720 110px system-ui,sans-serif', bg: '#0a222e', border: '#548b91' }),
  23, 4.7, 1.13);
  sign.position.set(0, 11.3, 21.8);
  group.add(sign);
  const [art, ctx] = canvas(1024, 64);
  const texture = tex(art);
  texture.wrapS = THREE.RepeatWrapping;
  const strips = [0, 1, 2, 3].map(side => {
    const short = side % 2, w = short ? 42.5 : 54.5;
    const edge = new THREE.PlaneGeometry(w, 2.65);
    const uv = edge.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 47);
    return edge.translate(0, 16.8, short ? 27.28 : 21.28).rotateY(side * Math.PI / 2);
  });
  const belt = new THREE.Mesh(mergeGeometries(strips), new THREE.MeshBasicMaterial({ map: texture }));
  strips.forEach(strip => strip.dispose());
  belt.userData.dynamic = true;
  group.add(belt);
  let rate;
  function paint() {
    ctx.fillStyle = '#081722';
    ctx.fillRect(0, 0, 1024, 64);
    ctx.fillStyle = '#477d88';
    ctx.fillRect(0, 0, 1024, 2);
    ctx.fillRect(0, 62, 1024, 2);
    ctx.fillStyle = ink;
    ctx.font = '650 38px system-ui,sans-serif';
    ctx.textBaseline = 'middle';
    for (const x of [18, 530]) ctx.fillText(
      t('cityPlace_exchange') + '  /  ' + (rate == null ? t('cityFirstSample') : t('cityNow_exchange', { n: rate })),
      x, 32, 480);
    texture.needsUpdate = true;
  }
  texture.userData.localize = paint;
  paint();
  return {
    group, anchor: V(0, 151, -2), hub: V(0, 13, 22),
    setTicker(value) { rate = value; paint(); },
    update(now, { reduced }) { texture.offset.x = reduced ? 0 : now * .16 % 1; },
  };
}

function gallery() {
  const group = new THREE.Group(), warm = neon('#ffd193', .75);
  const cladding = new THREE.MeshStandardMaterial({ color: '#4d3942', emissive: '#302536', emissiveIntensity: .48, roughness: .62 });
  group.add(box(51, 1.8, 33, stone), box(48, 16, 30, cladding, 0, 1.8),
    box(50, .9, 32, metal, 0, 17.8), box(49, .25, 32, warm, 0, 16.6),
    box(9.5, 8, 2, dark, 0, 1.8, 15), box(10.4, .2, 2, warm, 0, 9.7, 15));
  const title = panel(signTex([{ text: () => t('cityPlace_gallery'), color: '#ffe2b3' }],
    { w: 512, h: 126, font: '700 88px system-ui,sans-serif', bg: '#221a23' }), 19, 4.7, 1.05);
  title.position.set(0, 13.3, 15.1);
  group.add(title);
  for (const [i, x] of [-18, -11, 11, 18].entries()) {
    const [art, ctx] = canvas(64, 80);
    ctx.fillStyle = ['#292e56', '#4f263a', '#21463e', '#302c4d'][i];
    ctx.fillRect(0, 0, 64, 80);
    ctx.fillStyle = ['#e8ad67', '#e68679', '#90c8a9', '#a79ad9'][i];
    ctx.beginPath();
    ctx.moveTo(0, 48 - i * 8);
    ctx.lineTo(64, 16 + i * 10);
    ctx.lineTo(64, 47 + i * 8);
    ctx.lineTo(0, 70 - i * 4);
    ctx.fill();
    ctx.strokeStyle = '#f5dec4';
    ctx.beginPath();
    ctx.arc(20 + i * 8, 30 + i * 7, 13 + i * 2, 0, Math.PI * 2);
    ctx.stroke();
    group.add(box(5.3, 6.7, .55, warm, x, 4.65, 15.05));
    const image = new THREE.Mesh(new THREE.PlaneGeometry(4.85, 6.06), new THREE.MeshBasicMaterial({ map: tex(art) }));
    image.position.set(x, 8, 15.36);
    group.add(image);
  }
  return { group, anchor: V(0, 24, 3), hub: V(0, 7, 17) };
}

export const BUILDERS = { gallery, fx, mint, vault, lighthouse, bazaar, vending, keys, clock, gold, exchange, dock, apartments, post, arcade };
