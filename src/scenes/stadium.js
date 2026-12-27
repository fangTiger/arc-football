// 球场场景：比赛、数据流、转播画面与交互界面。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STADIUM_GRADE } from '../render/engine.js';
import '../ui/hud.css';
import '../venue/hud/collapse.css';
import { CITY_ENABLED, pickNet, TEAM } from '../config.js';
import { bus } from '../bus.js';
import { getReceipt, _receiptCacheSize } from '../chain/receipt.js';
import { createMatch } from '../match/engine.js';
import { buildStadiumInSteps } from '../render/stadium.js';
import { createPlayers } from '../render/players.js';
import { createBall } from '../render/ball.js';
import { createCrowdLights } from '../render/crowd-lights.js';
import { createCameraRig } from '../render/camera.js';
import { createConfetti } from '../render/fx.js';
import { createTifo } from '../render/tifo.js';
import { loadSite, loadImage } from '../site.js';
import { createCard } from '../ui/card.js';
import { fmtUsd, shortA } from '../ui/format.js';
import { resetHudCollapse } from '../venue/hud/collapse.js';
import { createHud, teamName, kindName } from '../ui/hud.js';
import { createBadge } from '../ui/badge.js';
import { t, lang } from '../i18n.js';

export function createStadiumScene(gfx, { audio, report, site, getFeed, startFeed }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 4000);
  let runtime, visuals, build, environment, returnToCity;
  let getSeasonState, winterLoad, mountWinter, winter, playing = false;
  const season = () => getSeasonState?.();
  const canWinter = () => gfx.webgl && season()?.enabled;
  const getWinter = () => winter?.active ? winter : undefined;

  async function loadWinter() {
    getSeasonState ??= (await import('../season/state.js')).getSeasonState;
    if (canWinter() && !mountWinter) {
      try {
        mountWinter = (await (winterLoad ??= import('../venue/stadium/winter.js'))).mountStadiumWinter;
      } finally {
        winterLoad = undefined;
      }
    }
  }

  function prepareWinter() {
    if (!winter && visuals && mountWinter && canWinter()) {
      winter = mountWinter({ scene, ...visuals, audio });
      winter.prewarm(gfx.renderer);
    }
    return winter;
  }

  function syncWinter() {
    const enabled = canWinter();
    if (winter) winter.setActive(playing && enabled);
    else if (playing && !winterLoad && (!getSeasonState || enabled)) void loadWinter().then(() => {
      if (playing && canWinter()) prepareWinter()?.setActive(true);
    }).catch(error => console.warn('体育场冬季布置加载失败', error));
  }
  bus.on('season:state', syncWinter);

  // 写实层：进场后再下载，换上之前不显示原来的球员和观众。
  function syncReal() {
    visuals.real ??= import('../render/match/index.js').then(m => visuals.real = playing ? m.enterMatch({ gfx, scene, camera, visuals }) : null, () => visuals.real = null);
  }

  function* prepare() {
    if (gfx.webgl && !environment) {
      const pmrem = new THREE.PMREMGenerator(gfx.renderer);
      const room = new RoomEnvironment();
      environment = pmrem.fromScene(room, 0.04);
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.35;
      room.dispose(); pmrem.dispose();
      yield;
    }
    if (visuals) return;
    const stadium = yield* buildStadiumInSteps(scene);
    const players = createPlayers(scene);
    yield;
    const ball = createBall(scene);
    const lights = createCrowdLights(scene, stadium.seats);
    const cam = createCameraRig(camera);
    cam.update(0, { x: 0, z: 0 });
    const confetti = createConfetti(scene);
    const tifo = createTifo(scene);
    gfx.onDegrade(low => { for (const part of [players, stadium]) part.setQuality(low ? 'low' : 'high'); });
    visuals = { stadium, players, ball, lights, cam, confetti, tifo };
  }

  function prepareStep() {
    return (build ??= prepare()).next().done;
  }

  const returnToMap = focus => returnToCity?.(focus);
  const routeBack = ctx => { returnToCity = CITY_ENABLED ? focus => ctx.go('map', { focus }) : null; };
  return {
    id: 'stadium', scene, camera, keepTicking: true, prepareStep, returnToMap, loadWinter, prepareWinter,
    get mounted() { return !!runtime; },
    firstFestiveFrame: async () => (await visuals.real)?.ready,
    get winterPending() { return !winter && canWinter(); },
    mount(ctx) {
      routeBack(ctx);
      while (!prepareStep()) { /* 直达链接同步完成剩余建场步骤。 */ }
      if (runtime) runtime.resume(ctx.route);
      else runtime = setupStadium(gfx, camera, returnToMap, { audio, report, site, getFeed, startFeed }, visuals, season, getWinter);
      playing = true;
      syncWinter();
      syncReal();
    },
    suspend() {
      playing = false;
      syncWinter();
      runtime.suspend();
    },
    resume(ctx) {
      routeBack(ctx);
      runtime.resume(ctx.route);
      playing = true;
      syncWinter();
      syncReal();
    },
    dispose() {
      // 回收显存，保留连续比赛需要的 CPU 状态及可重新上传的资源。
      visuals?.real?.dispose?.();
      if (visuals) visuals.real = null;
      winter?.dispose();
      winter = undefined;
      scene.environment = null;
      environment?.dispose();
      environment = build = null;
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
    update(dt, now) { syncWinter(); runtime.update(dt, now); },
    tick(dt, now) { runtime.tick(dt, now); },
  };
}

function setupStadium(gfx, camera, returnToCity, { audio, report, site, getFeed, startFeed }, visuals, season, getWinter) {
  const net = pickNet(location.search);
  const { renderer } = gfx;
  const { stadium, players, ball, lights, cam, confetti, tifo } = visuals;

  // ---------- 数据与比赛 ----------
  const match = createMatch((t, i) => players.pos(t, i));
  const getHead = () => getFeed()?.state.head ?? 0;
  const registry = new Map(); // 转账 id → 事件对象（上场的转账会被引擎补上 kind/goal/reason）
  const remember = (ev) => { registry.set(ev.id, ev); if (registry.size > 1500) registry.delete(registry.keys().next().value); };
  let lastAction = null, flash = 0, flashColor = '#ffffff';

  // ---------- 界面 ----------
  resetHudCollapse();
  const hud = createHud({ net, onSelect: select });
  let badge = { state: () => null };
  // 站点配置（可选标识、整张拼图、自备音乐）：异步读取，不阻塞首帧
  loadSite().then(async (cfg) => {
    Object.assign(site, cfg); badge = createBadge(site);
    const [partner, custom] = await Promise.all([loadImage(site.partnerLogo), loadImage(site.tifo)]);
    if (partner || custom) tifo.setImages({ partner, custom });
  });
  const getBlockSeconds = () => getFeed()?.status().blockTime;
  let lookup, pendingLookup, visit = 0;
  function openLookup(addr) {
    if (lookup) return lookup.open(addr);
    const requestedVisit = visit;
    pendingLookup ??= import('../ui/lookup.js').catch(error => {
      pendingLookup = undefined;
      console.warn('查地址模块加载失败：', error);
    });
    return pendingLookup.then(module => {
      if (!module || visit !== requestedVisit) return;
      lookup ??= module.getSharedLookup(net, {
        context: 'stadium', getHead, getBlockSeconds, getRegistry: () => registry,
        onOpenTx: select, closeTransferCard: () => card.hide(),
        getTransferCard: () => card.lookupCard,
        goToPlace: CITY_ENABLED ? returnToCity : undefined,
      });
      return lookup.open(addr);
    });
  }
  const card = createCard({ net, getReceipt, goToPlace: CITY_ENABLED ? returnToCity : undefined, onLookup: openLookup, getHead, onClose: () => { cam.clearFocus(); players.select(-1, -1); lights.hover(null); } });
  bus.on('lookup:open', addr => { if (active) openLookup(addr); });

  // Esc 由此统一分派，一次只关闭最上层战报、详情卡或地址面板。
  addEventListener('keydown', e => {
    if (!active || e.key !== 'Escape') return;
    if (report.isOpen()) report.close();
    else if (card.current && !card.lookupCard) card.hide();
    else if (lookup?.escape()) return;
    else if (!document.getElementById('help').hidden) document.getElementById('help').hidden = true;
    else if (document.getElementById('feed').classList.contains('open')) document.getElementById('feed').classList.remove('open');
    else returnToCity();
  });

  /** 打开某笔转账的详情；上场转账会让镜头聚焦到接球（或出脚）球员 */
  function select(ev, options = {}) {
    hud.expandFeed();
    if (options.source === 'lookup') { card.open(ev, options); return; }
    const full = registry.get(ev.id) ?? ev;
    card.open(full);
    const s = full.cls?.to ?? full.cls?.from;
    if (s) { players.select(s.team, s.idx); cam.focusOn(() => players.pos(s.team, s.idx), 4.5); }
    else lights.hover(ev.lightSlot ?? null);
  }

  const TRAIL = { pass: '#ffffff', shot: '#ffd166', throw: '#ffe9a8', out: '#9fb4ff' };

  bus.on('transfers', (evs) => { lookup?.append(evs); const t = elapsed; for (const e of evs) { lights.add(e, t); if (!e.onPitch) remember(e); } });
  bus.on('picked', (evs) => { evs.forEach(remember); lookup?.append(evs); });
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
    if (active) getWinter()?.transfer();
    stadium.led.push(`${kindName(kind)} · ${fmtUsd(ev.amount)} USDC · ${shortA(ev.from)} → ${shortA(ev.to)}`, kind === 'shot' ? '#ffd166' : color);
    if (kind === 'shot') { players.dive(1 - from.team, target.z, dur * 0.3); stadium.cheer(0.6); cam.shake(0.15); }
  });
  bus.on('action:end', ({ cls }) => { if (cls.to) players.flash(cls.to.team, cls.to.idx); });
  bus.on('goal', ({ team, ev }) => {
    const side = team === 0 ? 1 : -1, c = TEAM[team].color;
    if (active) { audio.goal(); getWinter()?.goal(performance.now(), side); }
    hud.banner(t('goal'), `${teamName(team)} · ${shortA(ev.from)} · ${fmtUsd(ev.amount)} USDC`, c);
    hud.refreshAction(ev);
    const sc = document.getElementById('score'); sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump');
    visuals.real?.favour?.(team); stadium.cheer(1.2); stadium.bulgeNet(side); stadium.led.goal(teamName(team), c, `${match.S.score[0]} : ${match.S.score[1]}`);
    confetti.burst(side * 50, c); cam.goal(side); players.celebrate(team); tifo.raise(15);
    flash = 1; flashColor = c;
  });
  bus.on('save', ({ ev }) => { if (active) audio.save(); hud.banner(t('saved'), `${fmtUsd(ev.amount)} USDC · ${t('hashEnds', { h: ev.hash.slice(-1) })}`, '#ffffff'); hud.refreshAction(ev); stadium.cheer(0.5); });
  bus.on('fulltime', ({ score, match: n }) => { if (active) audio.whistle('fulltime'); hud.banner(active && season()?.enabled && season()?.phase === 'boxing-day'
      ? (lang() === 'zh' ? '节礼日比分' : 'Boxing Day score') : t('fulltime'), t('ftLine', { n, a: score[0], b: score[1] }), '#ffffff'); });
  bus.on('match:reset', ({ match: n }) => { players.resetPositions(); tifo.raise(20); hud.setLabels(null, null); hud.banner(t('matchN', { n }), t('kickoff'), '#7fe3ff'); });
  bus.on('kickoff', () => { if (active) audio.whistle('kickoff'); });
  bus.on('lang', () => stadium.led.redraw());

  // ---------- 点击与悬停：看台闪光 / 球 ----------
  const v = new THREE.Vector3();
  function screenOf(p, y = 0) { v.set(p.x, y, p.z).project(camera); if (v.z > 1) return null; return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  let promoMarker;
  if (document.documentElement.dataset.promoCapture === '') {
    promoMarker = document.createElement('span');
    promoMarker.className = 'promo-stadium-marker';
    promoMarker.hidden = true;
    promoMarker.setAttribute('aria-hidden', 'true');
    document.body.append(promoMarker);
  }
  function promoStadiumPoint() {
    if (!active || !lastAction || gfx.transitioning) return null;
    const point = screenOf(match.ball, match.ball.y);
    if (!point || document.elementFromPoint(point.x, point.y) !== renderer.domElement) return null;
    // 看台拾取优先，避免给导演返回一个会选中邻近看台交易的位置。
    if (lights.pick(point.x, point.y, camera, elapsed)) return null;
    return { ...point, hash: lastAction.hash, event: window.__debug?.promoDescribe?.(lastAction) };
  }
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
  function openRouteLookup(params) {
    const addr = params.get('addr');
    if (/^0x[0-9a-fA-F]{40}$/.test(addr || '')) openLookup(addr);
  }
  let active = true, startedAt, lastStep, elapsed = 0, lightsT = 0, hoverT = 0, fps = 0;
  function advance(dt, now) {
    if (startedAt === undefined) {
      startedAt = now;
      // 等首帧着色器编译和贴图上传完成，避免首个请求被主线程阻塞到超时。
      setTimeout(() => {
        void startFeed().then(() => {
          if (!visit) openRouteLookup(new URLSearchParams(location.search));
        });
      }, 0);
    }
    lastStep = now;
    elapsed = (now - startedAt) / 1000;
    match.update(dt, now);
    players.update(dt, elapsed, match.S, match.ball);
    ball.update(dt, match.ball, match.ballVel, camera);
    stadium.update(dt, elapsed); lights.update(elapsed); confetti.update(dt); audio.update(dt); tifo.update(dt);
    cam.update(dt, match.ball); visuals.real?.update?.(dt, elapsed, match.ball);
    flash = Math.max(0, flash - dt * 1.2);
    hud.setMatch(match.S);
    if ((lightsT -= dt) <= 0) { lightsT = 0.5; hud.setLights(lights.count(elapsed)); }
  }

  function update(raw, now) {
    const dt = Math.min(0.05, raw);
    fps = fps * 0.95 + (1 / Math.max(1e-3, raw)) * 0.05;
    advance(active ? dt : (now - (lastStep ?? now)) / 1000, now);
    active = true;
    getWinter()?.update(now, season()?.phase === 'boxing-day');
    stadium.sky.position.copy(camera.position);
    hud.placeLabels((tm, i) => screenOf(players.pos(tm, i), 3.4));
    if (promoMarker) {
      const point = promoStadiumPoint();
      promoMarker.hidden = !point;
      if (point) promoMarker.style.transform = `translate(${point.x}px,${point.y}px) translate(-50%,-50%)`;
    }
    if ((hoverT -= dt) <= 0) { hoverT = 0.08; updateHover(); }
    gfx.grade.uniforms.flash.value = flash; gfx.grade.uniforms.flashColor.value.set(flashColor);
    if (!gfx.transitioning && !document.hidden) gfx.watch(raw);
  }

  // ---------- 调试接口（自动化测试用） ----------
  Object.assign(window.__debug ??= {}, {
    ...(promoMarker && { promoStadiumPoint }),
    stadiumWinter: () => getWinter()?.state(),
    endMatch: () => match.endMatch(),
    reports: () => report.list(),
    openReport: i => report.open(i),
    lookup: () => lookup?.state() ?? { open: false, expanded: false, scan: null },
    openLookup,
    // 仅供自动化测试：注入构造的转账以验证进球流程（正常页面不会调用；页面展示的始终是真实链上数据）
    inject: (evs) => { const now = Date.now(); const list = evs.map((e, i) => ({ id: `${e.hash}:${i}`, idx: i, block: getHead(), seenAt: now, amountRaw: BigInt(Math.round(e.amount * 1e6)), ...e })); bus.emit('picked', list); return list.length; },
    hide: (what) => { const m = { trail: [ball.trail], halos: stadium.halos, crowd: [stadium.crowd], tifo: tifo.meshes }[what] ?? []; m.forEach((o) => { o.visible = !o.visible; }); return m.length; },
    state: () => {
      const feed = getFeed();
      return {
        render: { quality: gfx.degraded ? 'low' : 'high', ...players.stats, ...stadium.stats, ...visuals.real?.stats, focusDistance: (() => { const p = players.players.flat().find(p => p.selected); return p ? camera.position.distanceTo(new THREE.Vector3(p.root.position.x, 1.3, p.root.position.z)) : null; })() },
        queue: match.queue.length, lastBlock: feed?.state.lastBlock ?? 0, rpcOk: feed?.state.rpcOk ?? true, seen: match.S.seen, score: [...match.S.score],
        shots: match.S.shots, lastPollCount: feed?.state.lastPollCount ?? 0, match: match.S.match, crowdLights: lights.count(elapsed),
        phase: match.S.phase, minute: match.S.minute, totalRead: feed?.state.totalRead ?? 0, totalShown: feed?.state.totalShown ?? 0, skipped: feed?.state.skipped ?? 0,
        receipts: _receiptCacheSize(), audio: audio.state(), lang: lang(), badge: badge.state(), tifo: tifo.state(), fps: Math.round(fps), degraded: gfx.degraded, drawCalls: renderer.info.render.calls, seats: stadium.seats.length, anim: match.anim ? { kind: match.anim.kind, t: +match.anim.t.toFixed(2), dur: +match.anim.dur.toFixed(2) } : null, holder: match.S.holder, lastKickoff: match.S.lastKickoff, mem: { ...renderer.info.memory, programs: renderer.info.programs?.length, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), dom: document.getElementsByTagName('*').length, tris: renderer.info.render.triangles },
      };
    },
  });

  return {
    update, tick: advance,
    suspend() {
      active = false;
      if (promoMarker) promoMarker.hidden = true;
      visit++;
      lookup?.close();
      lookup = undefined;
      hoverXY = null;
      tip.hidden = true;
      renderer.domElement.style.cursor = '';
      gfx.grade.uniforms.flash.value = 0;
    },
    resume(route) {
      gfx.setGrade(STADIUM_GRADE);
      resetHudCollapse();
      hud.refreshPanels();
      openRouteLookup(route.params);
    },
  };
}
