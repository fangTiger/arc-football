// 概念场景入口：?view=aerial|harbor|finance|enter|mobile，&t= 固定时间（截图用），&p= 进场过渡进度 0–1（只对 enter 有效）
import * as THREE from 'three';
import { createEngine, MASK_LAYER } from './engine.js';
import { buildCity, LAYOUT, DISTRICTS } from './city.js';
import { buildMatchScene } from './match-scene.js';
import { BLOCK0, blockTx } from './web3.js';

const qs = new URLSearchParams(location.search);
const view = qs.get('view') || 'aerial', fixedT = qs.has('t') ? Number(qs.get('t')) : null;
const eng = createEngine();
const city = buildCity(eng.scene, { quality: view === 'mobile' ? 'low' : 'high' });
for (const id of (qs.get('hide') || '').split(',').filter(Boolean)) if (city.places[id]) city.places[id].group.visible = false;
window.__city = city;

// 镜头预设：pos / target / fov；band = 区块带参数；exposure / pitch 用于"进入体育场"时向球场画面过渡
const VIEWS = {
  aerial: { pos: [20, 600, 610], target: [0, 0, -40], fov: 41, band: { span: 34, topMargin: 6.2 } },
  harbor: { pos: [185, 9, -480], target: [175, 53, -100], fov: 46, band: { span: 30, topMargin: 4, R: 1700 } },
  finance: { pos: [-60, 118, 250], target: [-280, 10, 20], fov: 40, band: { span: 30, topMargin: 4, R: 1500 } },
  enter: { pos: [0, 190, 380], target: [0, 0, 0], fov: 40, vig: .72, exposure: .95 },
  mobile: { pos: [470, 700, 30], target: [0, 0, 10], fov: 50, band: { span: 18, topMargin: 16, R: 1500, height: 2.4 } },
};
const V = VIEWS[view] || VIEWS.aerial;
eng.camera.fov = V.fov; eng.camera.position.set(...V.pos); eng.camera.lookAt(...V.target); eng.camera.updateProjectionMatrix();
eng.grade.uniforms.zoom.value = V.zoom || 0; if (V.vig) eng.grade.uniforms.vig.value = V.vig;
if (V.exposure) eng.renderer.toneMappingExposure = V.exposure;
// 区块带：近景抬到天际线以上并且不被楼挡（depthTest 关闭）；手机端改为 HUD DOM 层
if (V.band && view !== 'mobile') city.band.place(eng.camera, V.band); else city.band.group.visible = false;
if (view === 'mobile') {
  document.body.classList.add('m');
  // 与桌面区块带共用 web3.js 的同一份示意数据；编号用 "…469,019" 省略前缀
  const el = document.getElementById('chain');
  el.innerHTML = [3, 2, 1, 0].map((k) => `<div class="b${k ? '' : ' new'}">…${(BLOCK0 - k).toLocaleString('en-US').slice(3)}<small>${k ? blockTx(BLOCK0 - k) + ' tx' : 'NEW · 0.54s'}</small></div>`).join('<i></i>');
}
if (['harbor', 'finance'].includes(view)) document.body.classList.add('close');
// 进场：城市镜头穿过体育场外壳 → 光圈式交叉淡入到真实比赛（项目 src/render/ 真实模块），终帧 = 真实转播机位
let match = null;
const P = view === 'enter' ? (qs.has('p') ? Number(qs.get('p')) : 1) : 0;
if (view === 'enter') {
  document.body.classList.add('enter'); city.places.stadium.group.traverse((o) => o.isSprite && o.scale.x > 100 && (o.visible = false));
  match = buildMatchScene(eng.renderer); eng.dual.B = [match.scene, match.camera];
  // 碗口遮罩：体育场的不透明部件参与遮挡（灯杆、记分牌、LED 环挡住开口的地方仍显示城市）
  const st = city.places.stadium; st.group.updateMatrixWorld(true);
  st.group.traverse((o) => { if (o.isMesh && !o.isSprite && !(Array.isArray(o.material) || o.material.transparent)) o.layers.enable(MASK_LAYER); });
  eng.dual.maskScene = new THREE.Scene(); eng.dual.maskScene.add(st.maskDisk);
}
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
  eng.bloom.strength = L(.6, .65, mix); eng.bloom.radius = L(.5, .55, mix); eng.bloom.threshold = L(.78, .82, mix);
  const G = eng.grade.uniforms; G.vig.value = L(.72, .62, mix); G.contrast.value = L(1.04, 1.06, mix); G.grain.value = L(0, .018, mix); G.zoom.value = .02 * Math.sin(Math.PI * Math.min(1, p / .45)) * (p < .45 ? 1 : 0);
  document.body.style.setProperty('--cap', (SS(.15, .4, p) * (1 - SS(.82, .98, p))).toFixed(3));
}

// DOM 标签：鸟瞰只显示城区名和体育场名；场所名只在近景或 hover 时出现（§5.3）
const host = document.getElementById('labels'), labels = [];
const COL = { center: '#8fe3ff', finance: '#e8b04a', harbor: '#3fa9f5', market: '#e0559b', civic: '#7fd6a0' };
const SHOW = { aerial: ['stadium'], mobile: ['stadium', 'fx', 'vault', 'bazaar', 'keys'], harbor: ['port', 'lighthouse', 'courier'], finance: ['fx', 'mint', 'vault'], enter: [] }[view] || [];
const HOT = { harbor: ['port', 'lighthouse'], finance: ['fx', 'mint'] }[view] || [];
for (const p of LAYOUT) {
  if (!SHOW.includes(p.id)) continue;
  const pl = city.places[p.id], el = document.createElement('div');
  el.className = 'lb' + (p.status === 'soon' ? ' soon' : '') + (p.id === 'stadium' ? ' main' : '');
  el.style.setProperty('--c', COL[p.district]);
  const hot = HOT.includes(p.id) && p.hot ? `<div class="hot">${p.hot}</div>` : '';
  const tag = p.status === 'soon' ? '施工中' : p.id === 'stadium' ? '城市起点' : p.name[1];
  el.innerHTML = `<div class="pill"><i></i><span>${p.name[0]}</span><em>${tag}</em></div>${hot}<div class="stem"></div>`;
  host.append(el); labels.push([el, pl.world(pl.anchor)]);
}
if (view === 'aerial' || view === 'mobile') for (const [k, d] of Object.entries(DISTRICTS)) {
  if (view === 'mobile' && !['finance', 'market'].includes(k)) continue;
  const el = document.createElement('div'); el.className = 'dl'; el.style.setProperty('--c', d.color);
  el.innerHTML = `<b>${d.name[0]}</b><small>${d.name[1]}</small>`; host.append(el); labels.push([el, new THREE.Vector3(d.label[0], 2, d.label[1])]);
}
// 鸟瞰：演示一个 hover 状态（汇兑所）
if (view === 'aerial') {
  const p = city.places.bazaar, el = document.createElement('div'); el.className = 'hv';
  el.innerHTML = `<div class="hv-k">HOVER · 市集区</div><div class="hv-t">夜市 <em>NIGHT BAZAAR</em></div><div class="hv-r"><span>兑换</span><b>158 笔/分</b></div><div class="hv-r"><span>比平时</span><b>▲ 2.1×</b></div><div class="hv-f">点击进入 →</div>`;
  host.append(el); labels.push([el, p.world(p.anchor)]);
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
}

let frames = 0; const t0 = performance.now();
function loop() {
  const t = fixedT ?? (performance.now() - t0) / 1000;
  city.update(t, { eventPhase: view === 'aerial' ? (fixedT != null ? 0.3 : null) : 1, pitch: V.pitch, led: V.led, camera: eng.camera });
  if (match) { const p = fixedT != null ? P : Math.min(1, ((performance.now() - t0) / 1000) / 4); applyEnter(p, match.update(1 / 60, t, { live: fixedT == null })); }
  eng.render(t); match?.restore(); placeLabels();
  if (++frames === 40) { window.__stats = { ...eng.stats(), blocks: city.blocks }; window.__ready = true; }
  requestAnimationFrame(loop);
}
loop();
