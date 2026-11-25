// 看台拼图（Tifo）：远端看台常驻一条循环滚动的 "USDC" 长条；两端球门后看台拼出队色条纹，按节奏举起/放下
// 图案先用 Canvas 2D 高分辨率绘制，再缩到"每张卡约 0.5 米"的格子分辨率；卡片缝、亮度抖动、翻卡、按格滚动都在着色器里做
import * as THREE from 'three';
import { TEAM } from '../config.js';

const CARD = 0.5, ROWS = 10, ROW_D = 1.6, ROW_H = 0.9; // 与 stadium.js 看台尺寸一致
const SLOPE = ROWS * Math.hypot(ROW_D, ROW_H);          // 斜面长度约 18.4 米
const TILT = -Math.atan2(ROW_D, ROW_H);                 // 让平面贴合看台斜面
const AUTO_EVERY = 150, AUTO_HOLD = 20;                 // 两端拼图：平时每 150 秒举一次，每次 20 秒
const STRIP_X = 2;                                      // 远端循环长条是面板宽度的 2 倍
const SCROLL_SPEED = 8;                                 // 远端滚动速度：每秒移动 8 张卡（约 37 秒一圈）

const FONT = (px) => `900 ${px}px -apple-system,"Helvetica Neue",Arial,sans-serif`;

/** 通用硬币图标（不是任何官方标识） */
function coin(g, x, y, r) {
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2a63d8'; g.beginPath(); g.arc(x, y, r * 0.84, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = r * 0.09; g.beginPath(); g.arc(x, y, r * 0.6, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ffffff'; g.font = FONT(r * 1.05); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, y + r * 0.05);
}

/** 远端看台循环长条：蓝底，"硬币 USDC(× 合作方)"、ARC、"硬币 USDC"、LIVE 等距排开，首尾无缝衔接 */
function drawFarStrip(W, H, partner) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b2a70'); bg.addColorStop(1, '#1d5bd0');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, 8); g.fillRect(0, H - 8, W, 8);
  g.textBaseline = 'middle';
  // 量尺寸
  const px = 150, r = 62, gap = 26; g.font = FONT(px); const tw = g.measureText('USDC').width;
  const xw = partner ? g.measureText('×').width * 0.6 + gap * 2 : 0;
  const lh = 140, lw = partner ? Math.min(260, lh * partner.naturalWidth / partner.naturalHeight) : 0;
  const usdcW = r * 2 + gap + tw + xw + lw;
  g.font = FONT(110); const arcW = g.measureText('ARC').width, liveW = g.measureText('LIVE').width;
  const items = [['usdc', usdcW], ['word', arcW, 'ARC', '#7fe3ff'], ['usdc', usdcW], ['word', liveW, 'LIVE', '#ffd166']];
  const sum = items.reduce((a, it) => a + it[1], 0), s = Math.min(1, (W * 0.86) / sum), pad = (W - sum * s) / items.length;
  // 逐项绘制；每段间隔中心放一个分隔点（最后一个落在接缝处，左右各画一半）
  let x = pad / 2;
  for (const [kind, w, text, color] of items) {
    g.save(); g.translate(x + (w * s) / 2, H / 2); g.scale(s, s);
    if (kind === 'usdc') {
      let cx = -w / 2; coin(g, cx + r, 0, r); cx += r * 2 + gap;
      g.font = FONT(px); g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.fillText('USDC', cx, 6); cx += tw;
      if (partner) {
        g.font = FONT(90); g.fillStyle = 'rgba(255,255,255,.75)'; g.textAlign = 'center'; g.fillText('×', cx + xw / 2, 4); cx += xw;
        const ph = (lw * partner.naturalHeight) / partner.naturalWidth; g.drawImage(partner, cx, -ph / 2, lw, ph); // 保持比例
      }
    } else { g.font = FONT(110); g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, 0, 4); }
    g.restore();
    x += w * s + pad;
    g.fillStyle = 'rgba(255,255,255,.45)';
    for (const dx of [x - pad / 2, x - pad / 2 - W]) { g.beginPath(); g.arc(dx, H / 2, 14, 0, Math.PI * 2); g.fill(); }
  }
  return c;
}

/** 整张自定义拼图：cover 方式铺满面板（不滚动） */
function drawCustom(W, H, img) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
  g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); return c;
}

/** 球门后看台：队色与白色竖条纹，中间队色底 ARC */
function drawEnd(W, H, team) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const col = TEAM[team].color, n = 12;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#e9edf5' : col; g.fillRect((i * W) / n, 0, W / n + 1, H); }
  const bw = W * 0.42, bh = H * 0.7;
  g.fillStyle = col; g.fillRect((W - bw) / 2, (H - bh) / 2, bw, bh);
  g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect((W - bw) / 2, (H - bh) / 2, bw, bh);
  g.fillStyle = '#ffffff'; g.font = FONT(110); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ARC', W / 2, H / 2 + 4);
  return c;
}

/** 高分辨率图案 → 卡片格分辨率贴图（每个像素 = 一张卡） */
function toCards(hi, cols, rows) {
  const c = document.createElement('canvas'); c.width = cols; c.height = rows; const g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(hi, 0, 0, cols, rows);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; // 着色器按格中心采样，不需要 mipmap
  return tex;
}

export function createTifo(scene) {
  const panels = [];
  function panel(len, cx, cz, ry, seed) {
    const w = len - 2, cols = Math.round(w / CARD), rows = Math.round(SLOPE / CARD);
    const u = { uReveal: { value: 0 }, uCells: { value: new THREE.Vector2(cols, rows) }, uSeed: { value: seed }, uStrip: { value: cols }, uScroll: { value: 0 } };
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.07 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = 'uniform float uReveal, uSeed, uStrip, uScroll; uniform vec2 uCells;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `
          vec2 cg = vMapUv * uCells, cid = floor(cg), cf = fract(cg);
          float hsh = fract(sin(dot(cid + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
          if (cid.x / uCells.x * 0.85 + hsh * 0.15 > uReveal) discard; // 翻卡波浪：从左到右逐张举起
          // 卡片格子固定，图案按整格滚动：第 x 张卡显示长条上第 (x + 滚动格数) 列
          vec4 tcol = textureLod(map, vec2((mod(cid.x + uScroll, uStrip) + 0.5) / uStrip, (cid.y + 0.5) / uCells.y), 0.0);
          float card = mix(0.22, 1.0, step(0.07, cf.x) * step(0.07, cf.y) * step(cf.x, 0.95) * step(cf.y, 0.95)) * (0.86 + hsh * 0.26) * 0.62;
          diffuseColor *= tcol; diffuseColor.rgb *= card;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= tcol.rgb * card;');
    };
    const grp = new THREE.Object3D(); grp.position.set(cx, 0, cz); grp.rotation.y = ry;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, SLOPE), mat);
    mesh.position.set(0, ROW_H * 5.5 + 1.2 + 0.6, -0.8 - 4.5 * ROW_D); mesh.rotation.x = TILT;
    mesh.visible = false; grp.add(mesh); scene.add(grp);
    const p = {
      mesh, cols, rows, w, u, target: 0, hold: 0,
      /** 换贴图；stripCols 为贴图列数（远端循环长条是面板列数的 2 倍） */
      setCanvas(hi, stripCols = cols) { mat.map?.dispose(); mat.map = toCards(hi, stripCols, rows); u.uStrip.value = stripCols; mat.needsUpdate = true; },
      step(dt) { // 翻卡进度朝目标匀速推进
        const r = u.uReveal, v = r.value + Math.sign(p.target - r.value) * Math.min(Math.abs(p.target - r.value), dt * 0.8);
        if (v !== r.value) { r.value = v; mesh.visible = v > 0.001; }
      },
    };
    panels.push(p); return p;
  }
  const far = panel(150, 0, -45, 0, 1.7);
  const endTeal = panel(96, -66, 0, Math.PI / 2, 4.1);   // 青队守 -x 球门，主场球迷坐在这一端
  const endOrange = panel(96, 66, 0, -Math.PI / 2, 7.3);
  const ends = [endTeal, endOrange];
  const FAR_W = 1480, FAR_H = Math.round(FAR_W * SLOPE / far.w), END_W = 940, END_H = Math.round(END_W * SLOPE / endTeal.w);
  const opts = { partner: null, custom: null };
  function drawFar() {
    if (opts.custom) far.setCanvas(drawCustom(FAR_W, FAR_H, opts.custom));
    else far.setCanvas(drawFarStrip(FAR_W * STRIP_X, FAR_H, opts.partner), far.cols * STRIP_X);
  }
  drawFar();
  endTeal.setCanvas(drawEnd(END_W, END_H, 0)); endOrange.setCanvas(drawEnd(END_W, END_H, 1));

  let auto = AUTO_EVERY, startDelay = 1.5, scroll = 0;
  return {
    /** 举起两端拼图 sec 秒（已举起则延长）；远端拼图常驻，不受影响 */
    raise(sec = AUTO_HOLD) { for (const p of ends) { p.target = 1.25; p.hold = Math.max(p.hold, sec); } auto = AUTO_EVERY; },
    /** 合作方标识或整张自定义拼图（来自 site.json） */
    setImages({ partner = null, custom = null }) { Object.assign(opts, { partner, custom }); drawFar(); },
    update(dt) {
      if (startDelay > 0 && (startDelay -= dt) <= 0) { far.target = 1.25; this.raise(25); } // 开场：远端常驻，两端举 25 秒
      for (const p of ends) if (p.hold > 0 && (p.hold -= dt) <= 0) p.target = -0.05;
      if (endTeal.target <= 0 && (auto -= dt) <= 0) this.raise(AUTO_HOLD);
      // 远端按整格滚动；自定义整图不滚动
      if (!opts.custom && far.u.uReveal.value > 0.5) { scroll += dt * SCROLL_SPEED; far.u.uScroll.value = Math.floor(scroll) % far.u.uStrip.value; }
      else far.u.uScroll.value = 0;
      for (const p of panels) p.step(dt);
    },
    state: () => ({
      raised: far.target > 0, reveal: +far.u.uReveal.value.toFixed(2), scroll: Math.floor(scroll),
      ends: endTeal.target > 0, endsReveal: +endTeal.u.uReveal.value.toFixed(2), partner: !!opts.partner, custom: !!opts.custom,
    }),
    meshes: panels.map((p) => p.mesh),
  };
}
