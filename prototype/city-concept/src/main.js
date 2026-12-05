// 概念场景入口：?view=live（v8 默认：可操控的城市，见 live.js）|hero|aerial|harbor|finance|panorama|enter|mobile，&rec=1 录像模式（虚拟时钟，由脚本逐帧推进），&sky=A|B（A 蓝调时刻，默认；B 深夜），&t= 固定时间（截图用），&p= 进场过渡进度 0–1（只对 enter 有效），&flash=秒 在该时刻点亮光柱 3 秒
import * as THREE from 'three';
import { createEngine, MASK_LAYER, CITY_GRADE } from './engine.js';
import { buildCity, LAYOUT, DISTRICTS } from './city.js';
import { SKIES } from './atmos.js';
import { buildMatchScene } from './match-scene.js';
import { BLOCK0, BLOCK_TIME } from './web3.js';
import { initLive, OVERVIEW } from './live.js';
import { buildMintVenue } from './venue-mint.js';
import { VENUE_GRADE } from './venue-grade.js';

const qs = new URLSearchParams(location.search);
const view = qs.get('view') || 'live', fixedT = qs.has('t') ? Number(qs.get('t')) : null, skyKey = qs.get('sky') === 'B' ? 'B' : 'A';
const eng = createEngine();
// 时钟：录像模式（&rec=1）用虚拟时钟，window.__frame(dt) 推进一帧并渲染；平时用真实时间
const REC = qs.has('rec'); let vclock = 0; const now = () => (REC ? vclock * 1000 : performance.now());
const city = buildCity(eng.scene, { quality: view === 'mobile' ? 'low' : 'high', players: view === 'enter', sky: skyKey });
for (const id of (qs.get('hide') || '').split(',').filter(Boolean)) if (city.places[id]) city.places[id].group.visible = false;
window.__city = city; window.__cam = eng.camera; window.__eng = eng; window.__RC = THREE.Raycaster; window.__Q = THREE.Quaternion; window.__MB = THREE.MeshBasicMaterial; // 调试：截图脚本用来投影坐标、统计三角形、拾取楼体、画海面遮罩

// 镜头预设（v5）：pos / target / fov（three 的竖直视场角）；horizon = 地平线在画面中离顶部的比例（由它反算镜头平移量，像建筑摄影的移轴）
// hero（v5 主图）：仿旧金山蓝调时刻的照片——从北岸岬角约 500 米高处隔着海湾看城市，体育场是水边一颗发光的宝石，
//   竖直 13°（横向约 21°），离体育场约 10 km，机位在山脊后约 400 米、海拔约 600 米；前景暗色山脊、中景海湾与跨海大桥、远景灯海与地平线
const VIEWS = {
  hero: { pos: [2300, 614, -9700], target: [-150, 0, 300], fov: 13, horizon: .42, near: 20 },
  // v7.1：海太多 → 机位往城里收、抬高（1900,1250,1900 → 1200,1700,1900，方位从正对角线往北偏 13°），画面用移轴下移：
  //   海 + 天从约 56% 降到约 32%（城市约 2/3），海退成画面上方一条带，上沿是对岸小岛和桥尾；
  //   地平线在画框之外——这块地形下若还要留一条天空，海至少要占约 40%（见设计文档 §7.6 v7.1）
  aerial: { pos: [1200, 1700, 1900], target: [-250, 0, -450], fov: 36, horizon: -.5 },
  harbor: { pos: [1450, 75, -2000], target: [480, 40, -800], fov: 32, horizon: .56 },
  finance: { pos: [-380, 300, 60], target: [-860, 110, -440], fov: 36, horizon: .1 },
  panorama: { pos: [-700, 26, -2340], target: [-760, 110, -500], fov: 24, horizon: .64 },
  enter: { pos: [0, 190, 380], target: [0, 0, 0], fov: 40, vig: .72, exposure: .95 },
  // v8：回到 v7 的构图（机位 1450,760,1450，完整的金融区天际线、“金融区”标签在品牌面板下方），地平线从 .2 压到 .04：海 + 天约 26%（v7 42%、v7.1 16%）
  live: OVERVIEW, // v8：自由镜头的起点（无移轴）
  mobile: { pos: [1450, 760, 1450], target: [-300, 0, -250], fov: 48, horizon: .04 },
};
const V = { ...(VIEWS[view] || VIEWS.aerial) };
// 调试：&cam=x,y,z,tx,ty,tz,fov,horizon 临时覆盖镜头（找机位用）
if (qs.has('cam')) { const c = qs.get('cam').split(',').map(Number); Object.assign(V, { pos: c.slice(0, 3), target: c.slice(3, 6), fov: c[6], horizon: c[7] }); }
const cam = eng.camera; cam.near = V.near || (view === 'enter' ? 1 : 3); cam.far = 90000;
cam.fov = V.fov; cam.position.set(...V.pos); cam.lookAt(...V.target);
cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
if (V.horizon != null && view !== 'live') {
  // 镜头平移：光轴保持俯角，只把画面窗口上移，使地平线落在离顶部 horizon 比例的位置（建筑摄影的移轴）
  const f = new THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize();
  const hp = cam.position.clone().addScaledVector(f, 1e6).project(cam), y0 = (1 - hp.y) / 2;
  const w = innerWidth, h = innerHeight; cam.setViewOffset(w, h, 0, -(V.horizon - y0) * h, w, h);
}
cam.updateProjectionMatrix();
eng.grade.uniforms.zoom.value = V.zoom || 0; if (V.vig) eng.grade.uniforms.vig.value = V.vig;
eng.renderer.toneMappingExposure = (V.exposure || SKIES[skyKey].exposure) * CITY_GRADE.exposureK;
// 调试：&tm=agx 换成 AgX 色调映射（&ex= 曝光倍数）做对比；v5 定稿用 ACES
if (qs.get('tm') === 'agx') { eng.renderer.toneMapping = THREE.AgXToneMapping; eng.renderer.toneMappingExposure *= Number(qs.get('ex') || 1.6); }
// 出块心跳徽标（v7.1）：顶部居中一枚小徽标，只说“最新区块 #高度 · 多久之前”，每出一个块闪一下（概念图里固定为高亮态）。
// 取代 v4–v7 的 8 个区块胶囊（“…469,014 / 38 tx”）：那排胶囊像交易列表、“tx”让人误以为是自己的交易，信息也和底栏重复
{
  const el = document.getElementById('chain');
  el.innerHTML = `<i class="pulse"></i><span>最新区块</span><b>#${BLOCK0.toLocaleString('en-US')}</b><em>· ${BLOCK_TIME} 秒前</em>`;
  el.setAttribute('aria-label', '出块心跳'); el.classList.add('flash');
}
if (view === 'mobile') document.body.classList.add('m');
if (view === 'panorama') document.body.classList.add('pano', 'close');
if (['harbor', 'finance'].includes(view)) document.body.classList.add('close');
if (view === 'hero') document.body.classList.add('hero', 'close');
// 进场：城市镜头穿过体育场外壳 → 光圈式交叉淡入到真实比赛（项目 src/render/ 真实模块），终帧 = 真实转播机位
let match = null, enterT0 = null;
const P = view === 'enter' ? (qs.has('p') ? Number(qs.get('p')) : 1) : 0;
/** 进场准备（v8：抽成函数——?view=enter 启动时调用，live 模式点击体育场时在运行中调用） */
function setupEnter() {
  document.body.classList.add('enter'); city.places.stadium.group.traverse((o) => (o.isSprite && o.scale.x > 100 || o.userData.bigGlow) && (o.visible = false));
  prepareEnter(); eng.dual.B = [match.scene, match.camera];
}
/** 不改变画面的准备工作：比赛场景、球员、碗口遮罩（live 模式在加载后预热时就做掉） */
function prepareEnter(showPlayers = true) {
  match ??= buildMatchScene(eng.renderer);
  const st = city.places.stadium; st.addPlayers?.(showPlayers); if (prepareEnter.done) return; prepareEnter.done = true; st.group.updateMatrixWorld(true);
  // 碗口遮罩：体育场的不透明部件参与遮挡（灯杆、记分牌、LED 环挡住开口的地方仍显示城市）
  st.group.traverse((o) => { if (o.isMesh && !o.isSprite && !(Array.isArray(o.material) || o.material.transparent)) o.layers.enable(MASK_LAYER); });
  eng.dual.maskScene ??= new THREE.Scene(); eng.dual.maskScene.add(st.maskDisk);
}
/** 退出进场（live 模式 Esc）：撤掉比赛画面，调色、泛光、曝光回到城市参数 */
function teardownEnter() {
  enterT0 = null; document.body.classList.remove('enter'); city.places.stadium.group.traverse((o) => (o.isSprite && o.scale.x > 100 || o.userData.bigGlow) && (o.visible = true));
  const D = eng.dual; D.B = null; D.inA = D.outA = 0; city.places.stadium.glow(1);
  eng.renderer.toneMappingExposure = SKIES[skyKey].exposure * CITY_GRADE.exposureK;
  const [b0, b1, b2] = CITY_GRADE.bloom; eng.bloom.strength = b0; eng.bloom.radius = b1; eng.bloom.threshold = b2;
  const G = eng.grade.uniforms; G.vig.value = CITY_GRADE.vig; G.contrast.value = CITY_GRADE.contrast; G.grain.value = CITY_GRADE.grain; G.toe.value = CITY_GRADE.toe; G.zoom.value = 0;
  document.body.style.setProperty('--cap', 0);
}
if (view === 'enter') setupEnter();
const L = (a, b, k) => a + (b - a) * k, SS = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
// 进场路径（两段）：
//   ① p 0→.45：从城市俯瞰机位平移到体育场顶棚正上方（M 点已越过顶棚外缘 r=83，位于顶棚投影范围内）；这一段只渲染城市
//   ② p .45→1：从 M 俯冲到真实比赛的转播机位（createCameraRig 当前位姿，同一 FOV）；城市镜头和比赛镜头逐帧完全同位姿，两块球场的中圈、边线对齐
// 比赛画面先只在碗口遮罩以内淡入（inA），收尾时遮罩以外才淡入（outA），最后一帧就是真实转播画面
const camA = new THREE.Vector3(...VIEWS.enter.pos), tgtA = new THREE.Vector3(...VIEWS.enter.target);
const camM = new THREE.Vector3(0, 225, 70), tgtM = new THREE.Vector3(0, 0, -4), tg = new THREE.Vector3();
function applyEnter(p, bc) {
  const c = eng.camera;
  if (p < .45) { const u = SS(0, .45, p); c.position.lerpVectors(camA, camM, u); tg.lerpVectors(tgtA, tgtM, u); c.fov = L(V.fov, bc.fov, u); }
  else { const u = SS(.45, 1, p); c.position.lerpVectors(camM, bc.pos, u); tg.lerpVectors(tgtM, bc.look, u); c.fov = bc.fov; }
  c.lookAt(tg); c.updateProjectionMatrix(); match.follow(c);
  if (match.camera.fov !== c.fov) { match.camera.fov = c.fov; match.camera.updateProjectionMatrix(); }
  const D = eng.dual; D.inA = SS(.45, .58, p); D.outA = SS(.84, .97, p);
  const mix = SS(.45, .97, p);
  city.places.stadium.glow(L(1, .35, SS(.15, .5, p))); // 顶棚白边推近时压暗
  // 曝光、泛光、调色从城市参数平滑过渡到真实站点的参数（src/render/engine.js：曝光 .82，泛光 .65/.55/.82，对比 1.06，颗粒 .018）
  eng.renderer.toneMappingExposure = L(.95, .82, mix);
  const [b0, b1, b2] = CITY_GRADE.bloom; eng.bloom.strength = L(b0, .65, mix); eng.bloom.radius = L(b1, .55, mix); eng.bloom.threshold = L(b2, .82, mix);
  const G = eng.grade.uniforms; G.vig.value = L(CITY_GRADE.vig, .62, mix); G.contrast.value = L(CITY_GRADE.contrast, 1.06, mix); G.grain.value = L(CITY_GRADE.grain, .018, mix); G.toe.value = L(CITY_GRADE.toe, 0, mix); G.zoom.value = .02 * Math.sin(Math.PI * Math.min(1, p / .45)) * (p < .45 ? 1 : 0);
  document.body.style.setProperty('--cap', (SS(.15, .4, p) * (1 - SS(.82, .98, p))).toFixed(3));
}

// DOM 标签：鸟瞰只显示城区名和体育场名；场所名只在近景或 hover 时出现（§5.3）
const host = document.getElementById('labels'), labels = [];
const COL = { center: '#8fe3ff', finance: '#e8b04a', harbor: '#3fa9f5', market: '#e0559b', civic: '#7fd6a0' };
const SHOW = { harbor: ['port', 'lighthouse'], finance: ['fx', 'mint', 'vault', 'gold'], enter: [] }[view] || [];
const HOT = { harbor: ['port', 'lighthouse'], finance: ['fx', 'mint'] }[view] || [];
for (const p of LAYOUT) {
  if (!SHOW.includes(p.id)) continue;
  const pl = city.places[p.id], el = document.createElement('div');
  el.className = 'lb' + (p.status === 'soon' ? ' soon' : '') + (p.id === 'stadium' ? ' main' : '');
  el.style.setProperty('--c', COL[p.district]);
  const hot = HOT.includes(p.id) && p.hot ? `<div class="hot">${p.hot}</div>` : '';
  const tag = p.status === 'soon' ? '施工中' : p.id === 'stadium' ? '城市起点' : p.name[1];
  el.innerHTML = `<div class="pill"><i></i><span>${p.name[0]}</span><em>${tag}</em></div>${hot}<div class="stem"></div>`;
  // v8：金融区近景里“金库”标签压住了裙楼转角的弧形汇率屏——把引线拉长，标签抬到区块屏塔楼的上方
  const stem = { finance: { vault: 180 } }[view]?.[p.id]; if (stem) el.querySelector('.stem').style.height = stem + 'px';
  host.append(el); labels.push([el, pl.world(pl.anchor)]);
}
// 远景地图式标注（v5）：一个小光点 + 一根细引线 + 两行小字，像地图 App 的 POI；城区名比场所名更淡。
// 引线长度 h（像素）逐个给出，让文字落到天际线以上、不压在主体上
const MAP = {
  hero: { d: { finance: 150, harbor: 96, market: 92, civic: 176 }, p: { stadium: 110, fx: 96, bazaar: 50 } },
  aerial: { d: { finance: 70, harbor: 54, market: 70, civic: 54 }, p: { stadium: 64 }, br: [1, 46] },
  live: { d: { finance: 70, harbor: 54, market: 70, civic: 54 }, p: { stadium: 64 }, br: [1, 46] },
  mobile: { d: { finance: 16, harbor: 40, market: 48 }, p: { stadium: 54 } }, // v7.1：金融区标签锚点下移到裙楼高度，避开品牌面板
  panorama: { d: {}, p: { fx: 40 }, br: [0, 60] }, // v7.1：原来的“中央体育场”标签指到了桥头一盏小灯，换成指向桥塔的“跨链桥”
}[view];
const DPOS = { finance: view === 'mobile' ? [-780, 20, -330] : [-1060, 150, -560], harbor: [640, 30, -860], market: [900, 30, 130], civic: [-60, 30, 760] };
const ml = (name, sub, c, h, at, cls = '') => {
  const el = document.createElement('div'); el.className = 'ml ' + cls; el.style.setProperty('--c', c); el.style.setProperty('--h', h + 'px');
  el.innerHTML = `<div class="t">${name}<small>${sub}</small></div><div class="ln"></div><div class="dot"></div>`; host.append(el); labels.push([el, at]);
};
if (MAP) {
  for (const [k, h] of Object.entries(MAP.d)) ml(DISTRICTS[k].name[0], DISTRICTS[k].name[1], DISTRICTS[k].color, h, new THREE.Vector3(...DPOS[k]), 'd');
  for (const [id, h] of Object.entries(MAP.p)) { const p = LAYOUT.find((q) => q.id === id), pl = city.places[id]; ml(p.name[0], id === 'stadium' ? '城市起点 · LIVE' : p.name[1], COL[p.district], h, pl.world(pl.anchor), id === 'stadium' ? 'main' : ''); }
  // 跨链桥（v7.1）：跨海大桥 = 跨链桥，桥上的车流示意跨链转账（第五期接跨链数据，本期不接）；锚点是桥塔塔顶
  if (MAP.br) ml('跨链桥', 'BRIDGE', '#b9c8ff', MAP.br[1], city.bridgeTops[MAP.br[0]], 'br');
}
// 鸟瞰：演示一个 hover 状态（汇兑所）。v8：卡片数字按文档实测改成“成交 12 笔/时 · 汇率 1.0821”（158 笔/分是夜市的量级）。v6.1：卡片不再压在体育场广场上，固定放在画面上方的空处，
// 用一根细引线连到汇兑所楼冠（引线终点随镜头投影实时计算）
let hover = null;
if (view === 'aerial') {
  const p = city.places.fx, el = document.createElement('div'); el.className = 'hv hv-fix';
  el.innerHTML = `<div class="hv-k">HOVER · 金融区</div><div class="hv-t">夜间汇兑所 <em>NIGHT EXCHANGE</em></div><div class="hv-r"><span>成交</span><b>12 笔/时</b></div><div class="hv-r"><span>EURC/USDC</span><b>1.0821</b></div><div class="hv-f">点击进入 →</div>`;
  const ln = document.createElement('div'); ln.className = 'hv-ln';
  host.append(ln, el); hover = { el, ln, at: p.world(p.anchor), fx: .4, fy: .14, lx: 0, ly: .72 }; // v7.1：卡片移到金融区右上方的海面带里（不压体育场、大桥和“金融区”标注），引线从卡片左边引出
}
const v3 = new THREE.Vector3();
let _br = null; const brandRect = () => (_br ??= document.getElementById('brand').getBoundingClientRect());
function placeLabels() {
  for (const [el, w] of labels) {
    v3.copy(w).project(eng.camera);
    const vis = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
    el.style.display = vis ? '' : 'none';
    let x = (v3.x + 1) / 2 * innerWidth, y = (1 - v3.y) / 2 * innerHeight;
    // 避让左上品牌面板（标签整体在锚点上方约 60px）
    const br = brandRect(); if (el.className.startsWith('lb') && x < br.right + 120 && y - 70 < br.bottom) y = br.bottom + 74;
    el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px';
  }
  if (hover) {
    const { el, ln, at } = hover, cx = hover.fx * innerWidth, cy = hover.fy * innerHeight;
    el.style.left = cx.toFixed(1) + 'px'; el.style.top = cy.toFixed(1) + 'px';
    v3.copy(at).project(eng.camera);
    const ax = (v3.x + 1) / 2 * innerWidth, ay = (1 - v3.y) / 2 * innerHeight, sx = cx + el.offsetWidth * (hover.lx ?? .8), sy = cy + el.offsetHeight * (hover.ly ?? 1);
    ln.style.left = sx.toFixed(1) + 'px'; ln.style.top = sy.toFixed(1) + 'px';
    ln.style.width = Math.hypot(ax - sx, ay - sy).toFixed(1) + 'px'; ln.style.transform = `rotate(${Math.atan2(ay - sy, ax - sx)}rad)`;
  }
}

let frames = 0, lastT = null; const t0 = now();
// ---- 场所切入（v8 场所精细化：目前只有造币厂）：飞到建筑前 → 继续推近 + 径向模糊，同时交叉淡入室内场景；Esc 反向淡出 ----
let venue = null, vs = null; const emptyMask = new THREE.Scene();
const VENUES = { mint: buildMintVenue };
const venueCtl = {
  has: (id) => id in VENUES,
  active: () => vs != null,
  start(id) {
    venue ??= VENUES[id](eng.renderer); const D = eng.dual; // 正常情况下 prewarm 已经建好
    vs = { id, t0: now(), dir: 1, from: eng.camera.position.clone(), to: live.P[id].at.clone(), mask: D.maskScene, tau: -.55 };
    D.B = [venue.scene, venue.camera]; D.maskScene = emptyMask; D.inA = 0; D.outA = 0; venue.update(0, { t: 0, shot: null });
  },
  exit(done) { if (!vs || vs.dir < 0) return; vs.dir = -1; vs.t1 = now(); vs.done = done; venue.hud.show(false); },
};
function venueFrame(dt) {
  if (!vs) return;
  const D = eng.dual, G = eng.grade.uniforms, cityExp = SKIES[skyKey].exposure * CITY_GRADE.exposureK;
  vs.tau += dt; venue.update(dt, { t: Math.max(0, vs.tau) });
  if (vs.dir > 0) {
    const p = Math.min(1, (now() - vs.t0) / 1700), e = p * p * (3 - 2 * p), k = THREE.MathUtils.smoothstep(p, .3, .85);
    if (p < 1) { eng.camera.position.lerpVectors(vs.from, vs.to, .82 * e * e); eng.camera.lookAt(vs.to); }
    D.outA = k; VENUE_GRADE.apply(eng, k, cityExp); G.zoom.value = .55 * Math.sin(Math.PI * Math.min(1, p * 1.1)) * (1 - k * .7);
    if (p > .55 && !venue.hud.el.classList.contains('on')) venue.hud.show(true);
    venue.hud.fade(THREE.MathUtils.smoothstep(p, .55, .95));
  } else {
    const p = Math.min(1, (now() - vs.t1) / 800), k = 1 - THREE.MathUtils.smoothstep(p, 0, 1);
    D.outA = k; VENUE_GRADE.apply(eng, k, cityExp); G.zoom.value = .3 * Math.sin(Math.PI * p); venue.hud.fade(0);
    if (p >= 1) { D.B = null; D.outA = 0; D.maskScene = vs.mask; G.zoom.value = 0; const done = vs.done; vs = null; done?.(); }
  }
}
const live = view === 'live' ? initLive({ eng, city, LAYOUT, DISTRICTS, COL, now, grade: CITY_GRADE, venue: venueCtl,
  enter: { start() { setupEnter(); enterT0 = now(); }, exit: teardownEnter, active: () => enterT0 != null } }) : null;
window.__live = live; window.__venue_tau = () => (vs ? Math.max(0, vs.tau) : null);
/** live 模式预热：提前建好比赛场景、挂上（隐藏的）球员、编译全部着色器——点击体育场时不卡顿 */
function prewarm() {
  prepareEnter(true); const D = eng.dual;
  eng.renderer.compile(eng.scene, eng.camera); eng.renderer.compile(match.scene, match.camera);
  D.B = [match.scene, match.camera]; D.inA = 1e-4; eng.render(0); match.restore(); D.B = null; D.inA = 0; // 走一遍双场景合成：分配过渡用的渲染目标、编译遮罩与合成着色器
  // 视锥外的物体不会在预热渲染里上传纹理：把比赛场景和体育场用到的纹理全部先传到显存
  const up = (o) => { for (const m of [o.material].flat()) if (m) for (const v of Object.values(m)) if (v?.isTexture) eng.renderer.initTexture(v); };
  match.scene.traverse(up); city.places.stadium.group.traverse(up);
  city.places.stadium.addPlayers(false);
  // 造币厂室内场景也提前建好、编译、上传纹理（切入那一刻不卡）
  venue ??= buildMintVenue(eng.renderer); venue.update(0, { t: 0 }); eng.renderer.compile(venue.scene, venue.camera);
  const m0 = D.maskScene; D.B = [venue.scene, venue.camera]; D.maskScene = emptyMask; D.outA = 1e-4; eng.render(0); D.outA = 1; eng.render(0); D.B = null; D.outA = 0; D.maskScene = m0;
  venue.scene.traverse(up);
}
function frame() {
  const t = fixedT ?? (now() - t0) / 1000, dt = lastT == null ? 1 / 60 : Math.min(.1, Math.max(0, (now() - lastT) / 1000)); lastT = now();
  live?.update(); venueFrame(dt);
  city.update(t, { eventPhase: view === 'aerial' ? (fixedT != null ? 0.3 : null) : view === 'live' ? null : 1, pitch: V.pitch, led: V.led, camera: eng.camera });
  if (qs.has('flash')) city.places.stadium.flashColumns(Number(qs.get('flash')));
  if (match && (view === 'enter' || enterT0 != null)) {
    const p = view === 'enter' ? (fixedT != null ? P : Math.min(1, ((now() - t0) / 1000) / 4)) : Math.min(1, (now() - enterT0) / 4000);
    if (view !== 'enter') eng.camera.near = 1;
    applyEnter(p, match.update(view === 'enter' ? 1 / 60 : dt, t, { live: fixedT == null }));
  }
  eng.render(t); if (match && eng.dual.B?.[0] === match.scene) match.restore(); placeLabels();
  if (++frames === 40) { window.__stats = { ...eng.stats(), ...city.info }; if (live) prewarm(); window.__ready = true; }
}
if (REC) { window.__frame = (dt = 1 / 30) => { vclock += dt; frame(); }; for (let i = 0; i < 40; i++) window.__frame(0); }
else { const loop = () => { frame(); requestAnimationFrame(loop); }; loop(); }
