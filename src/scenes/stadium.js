// 球场场景：比赛、数据流、转播画面与交互界面。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STADIUM_GRADE } from '../render/engine.js';
import '../ui/hud.css';
import { pickNet, TEAM } from '../config.js';
import { bus } from '../bus.js';
import { createHistory } from '../chain/history.js';
import { createIndexSource } from '../chain/index-source.js';
import { createScanner } from '../chain/scan.js';
import { createReport } from '../ui/report.js';
import { createLookup } from '../ui/lookup.js';
import { getFee, _receiptCacheSize } from '../chain/receipt.js';
import { createMatch } from '../match/engine.js';
import { createStadium } from '../render/stadium.js';
import { createPlayers } from '../render/players.js';
import { createBall } from '../render/ball.js';
import { createCrowdLights } from '../render/crowd-lights.js';
import { createCameraRig } from '../render/camera.js';
import { createConfetti } from '../render/fx.js';
import { createTifo } from '../render/tifo.js';
import { loadSite, loadImage } from '../site.js';
import { createCard } from '../ui/card.js';
import { fmtUsd, shortA } from '../ui/format.js';
import { createHud, teamName, kindName } from '../ui/hud.js';
import { createAudio } from '../audio/sound.js';
import { createBadge } from '../ui/badge.js';
import { t, lang } from '../i18n.js';

export function createStadiumScene(gfx) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 4000);
  let runtime, environment, returnToCity, audioPlace = 'stadium';
  const routeBack = ctx => { returnToCity = ctx?.from === 'map' ? () => ctx.go('map') : null; };
  return {
    id: 'stadium', scene, camera, keepTicking: true,
    setAudioPlace(id) {
      audioPlace = id;
      if (id === 'stadium') delete document.body.dataset.audioPlace;
      else document.body.dataset.audioPlace = id;
      runtime?.setAudioPlace(id);
    },
    mount(ctx) {
      routeBack(ctx);
      // 程序生成反射贴图，保留 PMREM 目标供释放时回收。
      if (gfx.webgl) {
        const pmrem = new THREE.PMREMGenerator(gfx.renderer);
        const room = new RoomEnvironment();
        environment = pmrem.fromScene(room, 0.04);
        scene.environment = environment.texture;
        scene.environmentIntensity = 0.35;
        room.dispose(); pmrem.dispose();
      }
      if (runtime) runtime.resume();
      else runtime = setupStadium(gfx, scene, camera, () => returnToCity?.(), audioPlace);
    },
    suspend() { runtime.suspend(); },
    resume(ctx) { routeBack(ctx); runtime.resume(); },
    dispose() {
      // 回收显存，保留连续比赛需要的 CPU 状态及可重新上传的资源。
      scene.environment = null;
      environment?.dispose();
      gfx.renderer.renderLists.dispose();
      const resources = new Set();
      scene.traverse(obj => {
        if (obj.isInstancedMesh) resources.add(obj);
        if (obj.geometry && !obj.isSprite) resources.add(obj.geometry);
        if (obj.shadow) {
          obj.shadow.dispose();
          obj.shadow.map = obj.shadow.mapPass = null;
        }
        for (const mat of [].concat(obj.material ?? [])) {
          resources.add(mat);
          for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
          for (const uniform of Object.values(mat.uniforms ?? {})) if (uniform.value?.isTexture) resources.add(uniform.value);
          if (mat.userData.detailTexture) resources.add(mat.userData.detailTexture);
        }
      });
      for (const resource of resources) resource.dispose();
    },
    update(dt, now) { runtime.update(dt, now); },
    feedStatus() { return runtime.feedStatus(); },
    tick(dt, now) { runtime.tick(dt, now); },
  };
}

function setupStadium(gfx, scene, camera, returnToCity, audioPlace) {
  const net = pickNet(location.search);
  // ---------- 场景 ----------
  const { renderer } = gfx;
  const stadium = createStadium(scene);
  const players = createPlayers(scene);
  gfx.onDegrade(() => { players.setQuality('low'); stadium.setQuality('low'); });
  const ball = createBall(scene);
  const lights = createCrowdLights(scene, stadium.seats);
  const cam = createCameraRig(camera);
  const confetti = createConfetti(scene);
  const tifo = createTifo(scene);

  // ---------- 数据与比赛 ----------
  const match = createMatch((t, i) => players.pos(t, i));
  let feed;
  const getHead = () => feed?.state.head ?? 0;
  const registry = new Map(); // 转账 id → 事件对象（上场的转账会被引擎补上 kind/goal/reason）
  const remember = (ev) => { registry.set(ev.id, ev); if (registry.size > 1500) registry.delete(registry.keys().next().value); };
  let lastAction = null, flash = 0, flashColor = '#ffffff';

  // ---------- 界面 ----------
  const hud = createHud({ net, onSelect: select });
  const site = { usdcLogo: '', partnerLogo: '', tifo: '', bgm: '' };
  const audio = createAudio({ onChange: soundButtons, bgmSrc: () => site.bgm, place: audioPlace });
  let badge = { state: () => null };
  // 站点配置（可选标识、整张拼图、自备音乐）：异步读取，不阻塞首帧
  loadSite().then(async (cfg) => {
    Object.assign(site, cfg); badge = createBadge(site);
    const [partner, custom] = await Promise.all([loadImage(site.partnerLogo), loadImage(site.tifo)]);
    if (partner || custom) tifo.setImages({ partner, custom });
  });
  const getBlockSeconds = () => feed?.status().blockTime;
  const scanner = createScanner({ net, getHead, getBlockSeconds });
  const addrHistory = createHistory({ net, queue: scanner.queue }); // 邻居近期展开共用扫描队列。
  const indexSource = createIndexSource({ net, fallback: scanner, getHead, getBlockSeconds });
  const lookup = createLookup({ net, scanner: indexSource, history: addrHistory, getRegistry: () => registry, onOpenTx: select });
  const card = createCard({ net, getFee, onLookup: addr => lookup.open(addr), getHead, onClose: () => { cam.clearFocus(); players.select(-1, -1); lights.hover(null); } });

  const report = createReport({ getUrl: () => location.origin + location.pathname });

  // Esc 由此统一分派，一次只关闭最上层战报、详情卡或地址面板。
  addEventListener('keydown', e => {
    if (!active || e.key !== 'Escape') return;
    if (report.isOpen()) report.close(); else if (card.current) card.hide(); else if (lookup.collapse()) return;
    else if (!document.getElementById('lookup').hidden) lookup.close();
    else returnToCity();
  });

  // ---------- 声音按钮（图标为内置固定 SVG） ----------
  const ICON = {
    on: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    off: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    music: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 18V6l11-2v12" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.6" fill="currentColor"/><circle cx="17.5" cy="16" r="2.6" fill="currentColor"/></svg>',
  };
  function soundButtons(st = audio.state()) {
    document.getElementById('soundHint').hidden = !(st.enabled && !st.running);
    const sb = document.getElementById('soundBtn'), mb = document.getElementById('musicBtn');
    const on = st.enabled && st.running, armed = st.enabled && !st.running;
    sb.innerHTML = on || armed ? ICON.on : ICON.off; sb.setAttribute('aria-pressed', String(on)); sb.classList.toggle('armed', armed);
    sb.title = sb.ariaLabel = t(on ? 'soundOn' : 'soundOff');
    mb.innerHTML = ICON.music; mb.setAttribute('aria-pressed', String(st.music && on)); mb.classList.toggle('off', !st.music);
    mb.title = mb.ariaLabel = t(st.music ? 'musicOn' : 'musicOff') + (st.track ? ' · ♪ ' + st.track : '');
    const np = document.getElementById('nowPlaying'); const txt = on && st.music && st.track ? '♪ ' + st.track : '';
    if (np.textContent !== txt) np.textContent = txt;
  }
  document.getElementById('soundBtn').addEventListener('click', () => audio.toggle());
  document.getElementById('musicBtn').addEventListener('click', () => audio.toggleMusic());
  document.getElementById('nowPlaying').addEventListener('click', () => audio.nextTrack());
  document.getElementById('soundHint').addEventListener('click', () => audio.enable(true));
  soundButtons();
  bus.on('lang', () => soundButtons());

  /** 打开某笔转账的详情；上场转账会让镜头聚焦到接球（或出脚）球员 */
  function select(ev, options = {}) {
    if (options.source === 'lookup') { card.open(ev, options); return; }
    const full = registry.get(ev.id) ?? ev;
    card.open(full);
    const s = full.cls?.to ?? full.cls?.from;
    if (s) { players.select(s.team, s.idx); cam.focusOn(() => players.pos(s.team, s.idx), 4.5); }
    else lights.hover(ev.lightSlot ?? null);
  }

  const TRAIL = { pass: '#ffffff', shot: '#ffd166', throw: '#ffe9a8', out: '#9fb4ff' };

  bus.on('transfers', (evs) => { lookup.append(evs); const t = elapsed; for (const e of evs) { lights.add(e, t); if (!e.onPitch) remember(e); } });
  bus.on('picked', (evs) => { evs.forEach(remember); lookup.append(evs); });
  bus.on('feed:status', (st) => hud.setFeed(st));

  bus.on('action:start', ({ ev, kind, cls, target, dur }) => {
    ev.cls = cls; lastAction = ev; hud.addAction(ev);
    const { from, to } = cls;
    if (from) players.kick(from.team, from.idx);
    if (to && kind !== 'shot' && kind !== 'out') players.runTo(to.team, to.idx, target.x - (to.team ? -0.7 : 0.7), target.z, dur + 0.4);
    hud.setLabels(from ? { ...from, addr: ev.from } : null, to && kind !== 'shot' ? { ...to, addr: ev.to } : null);
    ball.style(kind === 'steal' ? TEAM[to.team].color : TRAIL[kind], ev.amount, kind, target);
    const color = from ? TEAM[from.team].color : '#ffe9a8';
    if (active) audio.action(kind);
    stadium.led.push(`${kindName(kind)} · ${fmtUsd(ev.amount)} USDC · ${shortA(ev.from)} → ${shortA(ev.to)}`, kind === 'shot' ? '#ffd166' : color);
    if (kind === 'shot') { players.dive(1 - from.team, target.z, dur * 0.3); stadium.cheer(0.6); cam.shake(0.15); }
  });
  bus.on('action:end', ({ cls }) => { if (cls.to) players.flash(cls.to.team, cls.to.idx); });
  bus.on('goal', ({ team, ev }) => {
    const side = team === 0 ? 1 : -1, c = TEAM[team].color;
    if (active) audio.goal();
    hud.banner(t('goal'), `${teamName(team)} · ${shortA(ev.from)} · ${fmtUsd(ev.amount)} USDC`, c);
    hud.refreshAction(ev);
    const sc = document.getElementById('score'); sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump');
    stadium.cheer(1.2); stadium.bulgeNet(side); stadium.led.goal(teamName(team), c, `${match.S.score[0]} : ${match.S.score[1]}`);
    confetti.burst(side * 50, c); cam.goal(side); players.celebrate(team); tifo.raise(15);
    flash = 1; flashColor = c;
  });
  bus.on('save', ({ ev }) => { if (active) audio.save(); hud.banner(t('saved'), `${fmtUsd(ev.amount)} USDC · ${t('hashEnds', { h: ev.hash.slice(-1) })}`, '#ffffff'); hud.refreshAction(ev); stadium.cheer(0.5); });
  bus.on('fulltime', ({ score, match: n }) => { if (active) audio.whistle('fulltime'); hud.banner(t('fulltime'), t('ftLine', { n, a: score[0], b: score[1] }), '#ffffff'); });
  bus.on('match:reset', ({ match: n }) => { players.resetPositions(); tifo.raise(20); hud.setLabels(null, null); hud.banner(t('matchN', { n }), t('kickoff'), '#7fe3ff'); });
  bus.on('kickoff', () => { if (active) audio.whistle('kickoff'); });
  bus.on('lang', () => stadium.led.redraw());

  // ---------- 点击与悬停：看台闪光 / 球 ----------
  const v = new THREE.Vector3();
  function screenOf(p, y = 0) { v.set(p.x, y, p.z).project(camera); if (v.z > 1) return null; return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  renderer.domElement.addEventListener('click', (e) => {
    if (!active) return;
    const hit = lights.pick(e.clientX, e.clientY, camera, elapsed);
    if (hit) return select(hit);
    const b = screenOf(match.ball, match.ball.y);
    if (b && lastAction && Math.hypot(b.x - e.clientX, b.y - e.clientY) < 44) return select(lastAction);
    card.hide();
  });
  const tip = document.getElementById('tip');
  let hoverXY = null;
  renderer.domElement.addEventListener('pointermove', (e) => { if (active && e.pointerType === 'mouse') hoverXY = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerleave', () => { hoverXY = null; tip.hidden = true; });
  function updateHover() {
    if (!hoverXY) return;
    const hit = lights.pick(hoverXY[0], hoverXY[1], camera, elapsed);
    renderer.domElement.style.cursor = hit ? 'pointer' : '';
    if (!hit) { tip.hidden = true; return; }
    tip.hidden = false; tip.textContent = `${fmtUsd(hit.amount)} USDC · ${shortA(hit.from)} → ${shortA(hit.to)}`;
    tip.style.left = hoverXY[0] + 'px'; tip.style.top = hoverXY[1] + 'px';
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) match.trimQueue(3); });

  // 比赛和姿态共用真实时钟，挂起后按宿主的 4 Hz 节奏推进。
  let active = true, startedAt, lastStep, elapsed = 0, lightsT = 0, hoverT = 0, fps = 0;
  function advance(dt, now) {
    if (startedAt === undefined) {
      startedAt = now;
      // 等首帧着色器编译和贴图上传完成，避免首个请求被主线程阻塞到超时。
      setTimeout(() => {
        // 总线解析器在首帧后载入，场景和交互可直接启动。
        void import('../city/bus.js').then(({ createCityBus }) => {
          feed = createCityBus(net);
          void feed.start();
          const addr = new URLSearchParams(location.search).get('addr');
          if (active && /^0x[0-9a-fA-F]{40}$/.test(addr || '')) lookup.open(addr);
        }).catch(error => console.warn('城市总线加载失败：', error.message));
      }, 0);
    }
    lastStep = now;
    elapsed = (now - startedAt) / 1000;
    match.update(dt, now);
    players.update(dt, elapsed, match.S, match.ball);
    ball.update(dt, match.ball, match.ballVel, camera);
    stadium.update(dt, elapsed); lights.update(elapsed); confetti.update(dt); audio.update(dt); tifo.update(dt);
    cam.update(dt, match.ball);
    flash = Math.max(0, flash - dt * 1.2);
    hud.setMatch(match.S);
    if ((lightsT -= dt) <= 0) { lightsT = 0.5; hud.setLights(lights.count(elapsed)); }
  }

  function update(raw, now) {
    const dt = Math.min(0.05, raw);
    fps = fps * 0.95 + (1 / Math.max(1e-3, raw)) * 0.05;
    advance(active ? dt : (now - (lastStep ?? now)) / 1000, now);
    active = true;
    stadium.sky.position.copy(camera.position);
    hud.placeLabels((tm, i) => screenOf(players.pos(tm, i), 3.4));
    if ((hoverT -= dt) <= 0) { hoverT = 0.08; updateHover(); }
    gfx.grade.uniforms.flash.value = flash; gfx.grade.uniforms.flashColor.value.set(flashColor);
    if (!gfx.transitioning && !document.hidden) gfx.watch(raw);
  }

  // ---------- 调试接口（自动化测试用） ----------
  Object.assign(window.__debug ??= {}, {
    city: () => {
      const snapshot = feed?.cityStatus() ?? { heat: {} };
      if (snapshot.lastSettle) {
        const { tradeIds, ...settle } = snapshot.lastSettle;
        snapshot.lastSettle = { ...settle, tradeIds: tradeIds.map(String) };
      }
      return snapshot;
    },
    endMatch: () => match.endMatch(),
    reports: () => report.list(),
    openReport: i => report.open(i),
    lookup: () => lookup.state(),
    openLookup: a => lookup.open(a),
    // 仅供自动化测试：注入构造的转账以验证进球流程（正常页面不会调用；页面展示的始终是真实链上数据）
    inject: (evs) => { const now = Date.now(); const list = evs.map((e, i) => ({ id: `${e.hash}:${i}`, idx: i, block: getHead(), seenAt: now, amountRaw: BigInt(Math.round(e.amount * 1e6)), ...e })); bus.emit('picked', list); return list.length; },
    audioTap: () => audio.tap(), // 录屏脚本用：拿到混音输出
    hide: (what) => { const m = { trail: [ball.trail], halos: stadium.halos, crowd: [stadium.crowd], tifo: tifo.meshes }[what] ?? []; m.forEach((o) => { o.visible = !o.visible; }); return m.length; },
    state: () => ({
      render: { quality: gfx.degraded ? 'low' : 'high', ...players.stats, ...stadium.stats, focusDistance: (() => { const p = players.players.flat().find(p => p.selected); return p ? camera.position.distanceTo(new THREE.Vector3(p.root.position.x, 1.3, p.root.position.z)) : null; })() },
      queue: match.queue.length, lastBlock: feed?.state.lastBlock ?? 0, rpcOk: feed?.state.rpcOk ?? true, seen: match.S.seen, score: [...match.S.score],
      shots: match.S.shots, lastPollCount: feed?.state.lastPollCount ?? 0, match: match.S.match, crowdLights: lights.count(elapsed),
      phase: match.S.phase, minute: match.S.minute, totalRead: feed?.state.totalRead ?? 0, totalShown: feed?.state.totalShown ?? 0, skipped: feed?.state.skipped ?? 0,
      receipts: _receiptCacheSize(), audio: audio.state(), lang: lang(), badge: badge.state(), tifo: tifo.state(), fps: Math.round(fps), degraded: gfx.degraded, drawCalls: renderer.info.render.calls, seats: stadium.seats.length, anim: match.anim ? { kind: match.anim.kind, t: +match.anim.t.toFixed(2), dur: +match.anim.dur.toFixed(2) } : null, holder: match.S.holder, lastKickoff: match.S.lastKickoff, mem: { ...renderer.info.memory, programs: renderer.info.programs?.length, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), dom: document.getElementsByTagName('*').length, tris: renderer.info.render.triangles },
    }),
  });

  return {
    update, tick: advance, feedStatus: () => feed?.status(), setAudioPlace: audio.setPlace,
    suspend() {
      active = false;
      hoverXY = null;
      tip.hidden = true;
      renderer.domElement.style.cursor = '';
      gfx.grade.uniforms.flash.value = 0;
    },
    resume() { gfx.setGrade(STADIUM_GRADE); },
  };
}
