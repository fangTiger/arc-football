// 可操控的城市（v8 阶段 2，?view=live，默认入口）
// - 自由镜头：MapControls（左键拖动平移、右键 / 双指旋转、滚轮 / 捏合缩放），带阻尼惯性；俯仰角、距离、目标点范围都有限制
//   （不能钻到地下、不能飞出城市）；20 秒无操作进入 TV 模式（慢速环绕）。
// - hover 场所：地面高亮圈 + 跟随鼠标的信息卡；点击 = 切入飞行（弧线：先升高再俯冲，1.2–1.8 秒，缓入缓出；
//   飞行中地图标注淡出、径向模糊 + 暗角，近平面随距离推远——挡在镜头前的楼被裁掉；到达后场所面板从右侧滑入）。
// - 场所之间直接飞，不回总览；Esc / 面包屑 / 浏览器后退 = 拉回总览。
// - 点击体育场 = 飞到进场起点，接上原有的两段式进场（顶棚上方 → 俯冲到转播机位 → 交接真实比赛）。
// - “导览”按钮：体育场 → 金融区 → 跨链桥 → 市集，每站停 3 秒（录演示用）。
// - 跨链港已并入跨链桥（2026-12-05）：港区的岸桥、船、灯塔只是地图上的景，跨链港不再是可点的场所。
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';

/** 总览机位（无移轴：自由镜头的旋转中心必须在画面中心） */
export const OVERVIEW = { pos: [1150, 1550, 1800], target: [-180, 0, -330], fov: 38 };
/** 飞行参数（文档 §6.5 引用这里的数值） */
export const FLY = { minDur: 1.2, maxDur: 1.8, durPerM: 1 / 5000, liftK: .28, liftMin: 120, liftMax: 900, blur: .45, vig: .25, nearK: .3, nearMax: 250, idle: 20, tvSpeed: .35, pause: 3 };
const STATUS = { live: '已上线', next: '第二批', soon: '施工中' };
/** 面板文案：数字与设计文档实测量级一致（示意） */
const INFO = {
  stadium: ['比赛进行中 · 青 2 : 1 橙', '实时 USDC 转账演成的夜场足球；每笔转账点亮一个座位'],
  fx: ['成交约 12 笔/时 · EURC/USDC 1.0821', '国际交换：EURC 与 USDC 的兑换成交；成交时蓝金光带落到体育场'],
  mint: ['铸造 2.45/分 · 销毁 3.0/分', 'USDC 的增发与销毁，解释“钱从哪来、到哪去”'],
  vault: ['第二批上线', '大额资金的去向；灯塔的光束会扫向这里'],
  gold: ['施工中', 'cirBTC 的金价牌与金条入库、熔出'],
  lighthouse: ['≥10 万的大额转账 · 约 1.6/分', '大额转账点亮灯塔，光束扫向目的地'],
  courier: ['施工中', '跑腿码头'],
  bazaar: ['158 笔/分 · 比平时 ▲2.1×', '夜市：链上最热闹的小额交易'],
  vending: ['按次付费的小额支付（x402）', '售货机巷：一次一付的接口调用'],
  keys: ['第二批上线', '钥匙铺'], clock: ['出块 0.54 秒', '钟楼：每个块敲一下'], post: ['施工中', '邮局'], apartments: ['施工中', '公寓楼'],
  bridge: ['跨链转账约 5 笔/分', '跨链桥：桥上的车流示意跨链转账（第五期接入，本期示意）'],
  finance: ['4 个场所 · 汇兑所 / 造币厂 / 金库 / 金店', '金融区：CBD 天际线，LED 屏只显示中性的链上数据'],
  market: ['此刻最热 ▲2.1×', '市集区：夜市、售货机巷、钥匙铺'],
};
/** 每个场所的取景：焦点抬高 h、距离 D（方位沿用当前镜头方位，镜头不会突然绕到背面） */
const FRAME = { fx: [140, 900], mint: [60, 560], vault: [40, 520], gold: [40, 480], lighthouse: [40, 700], courier: [20, 420],
  bazaar: [20, 620], vending: [15, 450], keys: [15, 420], clock: [40, 560], post: [20, 420], apartments: [30, 450] };
/** 面板里的“前往”：场所之间直接飞（不回总览） */
const HOP = ['stadium', 'fx', 'bridge', 'bazaar', 'lighthouse', 'mint'];
/** 导览各站的固定机位（设计过的构图） */
const TOUR = [
  ['stadium', { pos: [420, 330, 560], target: [0, 15, 0], fov: 38 }],
  ['finance', { pos: [-380, 300, 60], target: [-860, 110, -440], fov: 36 }],
  ['bridge', { pos: [260, 300, -640], target: [-260, 60, -1320], fov: 38 }],
  ['market', { pos: [1420, 430, 720], target: [900, 0, 120], fov: 38 }],
];
const ease = (u) => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const V = (a) => new THREE.Vector3(...a);

/**
 * @param o.eng 渲染引擎   @param o.city buildCity 的返回   @param o.LAYOUT / o.DISTRICTS / o.COL 场所表、城区表、城区色
 * @param o.now 毫秒时钟（录像模式是虚拟时钟）   @param o.enter { start(), exit(), active() } 体育场进场过渡
 * @param o.venue { has(id), start(id), exit(done), active() } 场所室内切入（目前只有造币厂；可省略）
 * @param o.grade 城市调色基准（暗角）
 */
export function initLive({ eng, city, LAYOUT, DISTRICTS, COL, now, enter, grade, venue = null }) {
  const cam = eng.camera, dom = eng.renderer.domElement, G = eng.grade.uniforms;
  document.body.classList.add('live');
  cam.position.set(...OVERVIEW.pos); cam.fov = OVERVIEW.fov; cam.updateProjectionMatrix();
  const ctl = new MapControls(cam, dom);
  Object.assign(ctl, { enableDamping: true, dampingFactor: .075, screenSpacePanning: false, minDistance: 120, maxDistance: 4600, minPolarAngle: .18, maxPolarAngle: 1.32, zoomToCursor: true, autoRotateSpeed: FLY.tvSpeed, rotateSpeed: .6, panSpeed: 1 });
  ctl.target.set(...OVERVIEW.target); ctl.update();
  const host = document.getElementById('labels'), hud = document.getElementById('hud');
  // ---------- DOM：信息卡、场所面板、面包屑、导览按钮、场所胶囊 ----------
  const card = document.createElement('div'); card.className = 'hv lv-card'; card.style.display = 'none'; host.append(card);
  const panel = document.createElement('aside'); panel.id = 'lv-panel'; panel.className = 'g'; hud.append(panel);
  const crumb = document.createElement('nav'); crumb.id = 'lv-crumb'; crumb.className = 'g'; hud.append(crumb);
  const tourBtn = document.createElement('button'); tourBtn.textContent = '导览 ▶'; tourBtn.id = 'lv-tour'; document.getElementById('tools').prepend(tourBtn);
  const hint = document.createElement('div'); hint.id = 'lv-hint'; hint.textContent = '拖动平移 · 右键旋转 · 滚轮缩放 · 点击场所切入'; hud.append(hint);
  // 场所：可点选的（含跨链桥、两个城区作为导览站）
  const P = {};
  for (const p of LAYOUT) {
    const pl = city.places[p.id], w = pl.world(pl.anchor) || pl.group.position.clone();
    P[p.id] = { id: p.id, name: p.name, district: p.district, status: p.status, group: pl.group, at: w, base: pl.group.position.clone(), clear: p.clear || 60 };
  }
  delete P.port; // 跨链港并入跨链桥：港口建筑留在场景里当景，不参与拾取、胶囊和导览
  P.bridge = { id: 'bridge', name: ['跨链桥', 'BRIDGE'], district: 'harbor', status: 'next', at: city.bridgeTops[0].clone(), base: city.bridgeTops[0].clone().setY(0), clear: 80 };
  P.finance = { id: 'finance', name: DISTRICTS.finance.name, district: 'finance', status: 'live', at: V([-860, 150, -440]) };
  P.market = { id: 'market', name: DISTRICTS.market.name, district: 'market', status: 'live', at: V([900, 30, 130]) };
  const DNAME = { center: '中心区', finance: '金融区', harbor: '港口区', market: '市集区', civic: '市政区' };
  // 场所胶囊：在某个场所里时，其余已上线 / 第二批场所显示成可点的胶囊（导航）；总览只显示城区和体育场标注
  const pills = [];
  for (const id of ['stadium', 'fx', 'mint', 'vault', 'lighthouse', 'bazaar', 'vending', 'clock', 'bridge']) {
    const q = P[id], el = document.createElement('button'); el.className = 'lb lv-pill'; el.style.setProperty('--c', COL[q.district]);
    el.innerHTML = `<div class="pill"><i></i><span>${q.name[0]}</span><em>${q.name[1]}</em></div><div class="stem"></div>`;
    el.onclick = (e) => { e.stopPropagation(); go(id); }; host.append(el); pills.push([el, q]);
  }
  // 地面高亮圈（hover 时出现，一次绘制）
  const ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#8fe3ff').multiplyScalar(.7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  ring.visible = false; ring.renderOrder = 5; eng.scene.add(ring);

  // ---------- 状态 ----------
  let mode = 'free', at = null, fly = null, lastInput = now(), hover = null, tour = null, mouse = null, down = null;
  const markInput = () => { lastInput = now(); ctl.autoRotate = false; };
  const pick = (x, y) => {
    const rc = new THREE.Raycaster(); rc.camera = cam; rc.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, cam);
    const groups = Object.values(P).filter((q) => q.group && q.group.visible).map((q) => q.group);
    const hit = rc.intersectObjects(groups, true).find((h) => { const o = h.object, m = o.material; // 光穹、光柱、光环这类加色发光体不参与拾取（它们比建筑大得多）
      return o.visible && !o.isSprite && !o.isPoints && !o.isLine && !o.userData.bigGlow && !(m && (m.blending === THREE.AdditiveBlending || m.depthWrite === false)); });
    if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) { const q = Object.values(P).find((p) => p.group === o); if (q) return q; }
    return null;
  };
  dom.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: now() }; markInput(); });
  dom.addEventListener('pointermove', (e) => { mouse = { x: e.clientX, y: e.clientY }; });
  dom.addEventListener('wheel', markInput, { passive: true });
  dom.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || e.button !== 0) return;
    const q = pick(e.clientX, e.clientY); if (q) go(q.id);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { markInput(); back(); } });
  addEventListener('popstate', (e) => { const id = e.state?.place; if (id) go(id, { push: false }); else home({ push: false }); });
  tourBtn.onclick = () => (tour ? stopTour() : startTour());
  crumb.onclick = (e) => { if (e.target.dataset.home) { markInput(); back(); } };

  // ---------- 机位、飞行 ----------
  function poseFor(id, viaTour) {
    const fixed = TOUR.find(([k]) => k === id);
    if (fixed && (viaTour || ['finance', 'market', 'bridge'].includes(id))) return fixed[1];
    if (id === 'stadium') return { pos: [0, 190, 380], target: [0, 0, 0], fov: OVERVIEW.fov }; // 进场过渡的起点（VIEWS.enter）
    const q = P[id], [h, D] = FRAME[id] || [30, 380], f = q.base.clone().setY(h);
    const dir = cam.position.clone().sub(f).setY(0); if (dir.length() < 1) dir.set(.6, 0, .8); dir.normalize();
    const el = .62, pos = f.clone().addScaledVector(dir, D * Math.cos(el)).setY(h + D * Math.sin(el));
    return { pos: pos.toArray(), target: f.toArray(), fov: OVERVIEW.fov };
  }
  function flyTo(pose, done) {
    const from = { pos: cam.position.clone(), tgt: ctl.target.clone(), fov: cam.fov }, to = { pos: V(pose.pos), tgt: V(pose.target), fov: pose.fov || OVERVIEW.fov };
    const d = from.pos.distanceTo(to.pos) + from.tgt.distanceTo(to.tgt) * .5;
    fly = { from, to, t0: now(), dur: Math.min(FLY.maxDur, Math.max(FLY.minDur, FLY.minDur + d * FLY.durPerM)), lift: Math.min(FLY.liftMax, Math.max(FLY.liftMin, d * FLY.liftK)), done };
    mode = 'fly'; ctl.enabled = false; ctl.autoRotate = false; document.body.classList.add('flying'); panel.classList.remove('on'); ring.visible = false; card.style.display = 'none';
  }
  function go(id, { push = true, viaTour = false } = {}) {
    if (enter.active() || venue?.active() || !P[id]) return;
    if (push) history.pushState({ place: id }, '', `?view=live&place=${id}`);
    if (id === 'stadium' && !viaTour) return flyTo(poseFor(id), () => { mode = 'enter'; at = P.stadium; setCrumb(); enter.start(); });
    // 有室内场景的场所（造币厂）：飞到建筑前后直接切入室内（导览路过时不切入）
    if (venue?.has(id) && !viaTour) return flyTo(poseFor(id), () => { mode = 'enter'; at = P[id]; setCrumb(); venue.start(id); });
    flyTo(poseFor(id, viaTour), () => arrive(id));
  }
  function arrive(id) {
    mode = 'place'; at = P[id]; ctl.enabled = true; ctl.update();
    const [hot, desc] = INFO[id] || ['', ''], q = P[id];
    panel.innerHTML = `<div class="k" style="--c:${COL[q.district]}"><i></i>${DNAME[q.district]} · ${STATUS[q.status]}</div><h3>${q.name[0]}<em>${q.name[1]}</em></h3><div class="hot">${hot}</div><p>${desc}</p>
      <div class="hop"><span>前往</span>${HOP.filter((k) => k !== id).slice(0, 5).map((k) => `<button data-go="${k}" style="--c:${COL[P[k].district]}">${P[k].name[0]}</button>`).join('')}</div>
      <div class="act">${id === 'stadium' ? '<button data-enter="1">进入比赛 →</button>' : venue?.has(id) ? '<button data-enter="1">进入室内 →</button>' : ''}<button data-home="1">← 返回城市 <kbd>Esc</kbd></button></div>`;
    panel.querySelector('[data-enter]')?.addEventListener('click', () => { markInput(); if (tour) stopTour(); go(id); });
    panel.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { markInput(); if (tour) stopTour(); go(b.dataset.go); }));
    panel.querySelector('[data-home]').addEventListener('click', () => { markInput(); back(); });
    panel.classList.add('on'); setCrumb();
    if (tour) tour.until = now() + FLY.pause * 1000;
  }
  function home({ push = true } = {}) {
    if (push && location.search.includes('place=')) history.pushState({}, '', '?view=live');
    at = null; setCrumb(); flyTo(OVERVIEW, () => { mode = 'free'; ctl.enabled = true; });
  }
  function back() { if (enter.active()) { enter.exit(); cam.near = 3; } if (venue?.active()) venue.exit(); if (at || fly || mode === 'enter') home(); }
  function setCrumb() {
    crumb.innerHTML = at ? `<span data-home="1">Arc 不夜城</span><em>›</em>${at.id === 'finance' || at.id === 'market' ? '' : `<span>${DNAME[at.district]}</span><em>›</em>`}<b>${at.name[0]}</b>` : '';
    crumb.classList.toggle('on', !!at); document.body.classList.toggle('inplace', !!at);
  }
  // ---------- 导览 ----------
  function startTour() { lastInput = now(); tour = { i: -1, until: null }; tourBtn.textContent = '停止导览 ■'; tourBtn.classList.add('on'); nextStop(); }
  function stopTour() { tour = null; tourBtn.textContent = '导览 ▶'; tourBtn.classList.remove('on'); }
  function nextStop() { tour.i++; tour.until = null; if (tour.i >= TOUR.length) { stopTour(); home(); return; } go(TOUR[tour.i][0], { viaTour: true, push: false }); }
  // 把 markInput 里“用户操作打断导览”的规则补上（导览自己发起的飞行不算用户操作）
  dom.addEventListener('pointerdown', () => { if (tour) stopTour(); }, true);
  dom.addEventListener('wheel', () => { if (tour) stopTour(); }, { capture: true, passive: true });

  // ---------- 每帧 ----------
  const v3 = new THREE.Vector3(); let frame = 0;
  const portPool = eng.scene.getObjectByName('portPool'), portC = V([820, 0, -900]);
  function update() {
    frame++;
    if (fly) {
      const u = Math.min(1, (now() - fly.t0) / 1000 / fly.dur), e = ease(u), s = Math.sin(Math.PI * u);
      cam.position.lerpVectors(fly.from.pos, fly.to.pos, e); cam.position.y += fly.lift * Math.sin(Math.PI * Math.pow(e, .75)); // 先升高再俯冲
      ctl.target.lerpVectors(fly.from.tgt, fly.to.tgt, ease(Math.min(1, u * 1.15)));
      cam.fov = fly.from.fov + (fly.to.fov - fly.from.fov) * e; cam.lookAt(ctl.target);
      G.zoom.value = FLY.blur * s; G.vig.value = grade.vig - FLY.vig * s;
      if (u >= 1) { const f = fly; fly = null; G.zoom.value = 0; G.vig.value = grade.vig; document.body.classList.remove('flying'); f.done?.(); }
    } else if (mode !== 'enter') {
      ctl.autoRotate = !tour && now() - lastInput > FLY.idle * 1000; ctl.update();
      ctl.target.x = Math.max(-2400, Math.min(2200, ctl.target.x)); ctl.target.z = Math.max(-1500, Math.min(1700, ctl.target.z)); ctl.target.y = Math.max(0, Math.min(160, ctl.target.y));
      if (tour && tour.until && now() > tour.until) nextStop();
    }
    if (mode !== 'enter') { cam.near = Math.max(3, Math.min(FLY.nearMax, cam.position.distanceTo(ctl.target) * FLY.nearK)); cam.updateProjectionMatrix(); }
    if (portPool) portPool.material.opacity = .35 + .65 * THREE.MathUtils.smoothstep(cam.position.distanceTo(portC), 700, 1900);
    // hover：每 3 帧拾取一次
    if (mouse && (mode === 'free' || mode === 'place') && frame % 3 === 0) {
      hover = pick(mouse.x, mouse.y);
      dom.style.cursor = hover ? 'pointer' : '';
      if (hover) {
        ring.visible = true; ring.position.copy(hover.base).setY(1.2); const R = (hover.id === 'stadium' ? 150 : hover.clear * 1.3) * (1 + .04 * Math.sin(now() / 160)); ring.scale.set(R * (hover.id === 'stadium' ? 1.3 : 1), 1, R);
        const [hot] = INFO[hover.id] || [''];
        card.innerHTML = `<div class="hv-k">HOVER · ${DNAME[hover.district]}</div><div class="hv-t">${hover.name[0]} <em>${hover.name[1]}</em></div><div class="hv-r"><span>${STATUS[hover.status]}</span><b>${hot.split(' · ')[0]}</b></div><div class="hv-f">${hover.id === 'stadium' ? '点击进入比赛 →' : '点击切入 →'}</div>`;
        card.style.display = ''; card.style.left = mouse.x + 'px'; card.style.top = (mouse.y - 18) + 'px';
      } else { ring.visible = false; card.style.display = 'none'; }
    }
    // 场所胶囊：只在“在某个场所里”时显示其余场所
    for (const [el, q] of pills) {
      v3.copy(q.at).project(cam);
      const vis = mode === 'place' && q !== at && v3.z < 1 && Math.abs(v3.x) < .95 && Math.abs(v3.y) < .9;
      el.style.display = vis ? '' : 'none';
      if (vis) { el.style.left = ((v3.x + 1) / 2 * innerWidth).toFixed(1) + 'px'; el.style.top = ((1 - v3.y) / 2 * innerHeight).toFixed(1) + 'px'; }
    }
  }
  // 深链接：?view=live&place=fx 直接停在该场所
  const q0 = new URLSearchParams(location.search).get('place');
  if (q0 && P[q0] && q0 !== 'stadium') { const p = poseFor(q0); cam.position.set(...p.pos); ctl.target.set(...p.target); cam.lookAt(ctl.target); history.replaceState({ place: q0 }, '', location.search); arrive(q0); }
  return { update, go, home, back, startTour, stopTour, P, state: () => ({ mode, at: at?.id, flying: !!fly, tour: tour?.i ?? null }) };
}
