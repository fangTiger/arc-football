// Arc 夜场：组装数据层、比赛引擎、渲染与 HUD，并驱动主循环（只读公开链上数据，不连钱包）
import * as THREE from 'three';
import './ui/hud.css';
import { pickNet, TEAM } from './config.js';
import { bus } from './bus.js';
import { createHistory } from './chain/history.js';
import { createIndexSource } from './chain/index-source.js';
import { createScanner } from './chain/scan.js';
import { createReport } from './ui/report.js';
import { createLookup } from './ui/lookup.js';
import { createFeed } from './chain/feed.js';
import { getFee, _receiptCacheSize } from './chain/receipt.js';
import { createMatch } from './match/engine.js';
import { createEngine } from './render/engine.js';
import { createStadium } from './render/stadium.js';
import { createPlayers } from './render/players.js';
import { createBall } from './render/ball.js';
import { createCrowdLights } from './render/crowd-lights.js';
import { createCameraRig } from './render/camera.js';
import { createConfetti } from './render/fx.js';
import { createTifo } from './render/tifo.js';
import { loadSite, loadImage } from './site.js';
import { createCard } from './ui/card.js';
import { fmtUsd, shortA } from './ui/format.js';
import { createHud, teamName, kindName } from './ui/hud.js';
import { createAudio } from './audio/sound.js';
import { createBadge } from './ui/badge.js';
import { t, lang } from './i18n.js';

const net = pickNet(location.search);

// ---------- 场景 ----------
const gfx = createEngine();
const { scene, camera, renderer } = gfx;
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
const feed = createFeed(net);
const registry = new Map(); // 转账 id → 事件对象（上场的转账会被引擎补上 kind/goal/reason）
const remember = (ev) => { registry.set(ev.id, ev); if (registry.size > 1500) registry.delete(registry.keys().next().value); };
let lastAction = null, flash = 0, flashColor = '#ffffff';

// ---------- 界面 ----------
const hud = createHud({ net, onSelect: select });
const site = { usdcLogo: '', partnerLogo: '', tifo: '', bgm: '' };
const audio = createAudio({ onChange: soundButtons, bgmSrc: () => site.bgm });
let badge = { state: () => null };
// 站点配置（可选标识、整张拼图、自备音乐）：异步读取，不阻塞首帧
loadSite().then(async (cfg) => {
  Object.assign(site, cfg); badge = createBadge(site);
  const [partner, custom] = await Promise.all([loadImage(site.partnerLogo), loadImage(site.tifo)]);
  if (partner || custom) tifo.setImages({ partner, custom });
});
const getBlockSeconds = () => feed.status().blockTime;
const scanner = createScanner({ net, getHead: () => feed.state.head, getBlockSeconds });
const addrHistory = createHistory({ net, queue: scanner.queue }); // 邻居近期展开共用扫描队列。
const indexSource = createIndexSource({ net, fallback: scanner, getHead: () => feed.state.head, getBlockSeconds });
const lookup = createLookup({ net, scanner: indexSource, history: addrHistory, getRegistry: () => registry, onOpenTx: select });
const card = createCard({ net, getFee, onLookup: addr => lookup.open(addr), getHead: () => feed.state.head, onClose: () => { cam.clearFocus(); players.select(-1, -1); lights.hover(null); } });

const report = createReport({ getUrl: () => location.origin + location.pathname });

// Esc 由此统一分派，一次只关闭最上层战报、详情卡或地址面板。
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (report.isOpen()) report.close(); else if (card.current) card.hide(); else if (!lookup.collapse()) lookup.close();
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

bus.on('transfers', (evs) => { lookup.append(evs); const t = clock.elapsedTime; for (const e of evs) { lights.add(e, t); if (!e.onPitch) remember(e); } });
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
  audio.action(kind);
  stadium.led.push(`${kindName(kind)} · ${fmtUsd(ev.amount)} USDC · ${shortA(ev.from)} → ${shortA(ev.to)}`, kind === 'shot' ? '#ffd166' : color);
  if (kind === 'shot') { players.dive(1 - from.team, target.z, dur * 0.3); stadium.cheer(0.6); cam.shake(0.15); }
});
bus.on('action:end', ({ cls }) => { if (cls.to) players.flash(cls.to.team, cls.to.idx); });
bus.on('goal', ({ team, ev }) => {
  const side = team === 0 ? 1 : -1, c = TEAM[team].color;
  audio.goal();
  hud.banner(t('goal'), `${teamName(team)} · ${shortA(ev.from)} · ${fmtUsd(ev.amount)} USDC`, c);
  hud.refreshAction(ev);
  const sc = document.getElementById('score'); sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump');
  stadium.cheer(1.2); stadium.bulgeNet(side); stadium.led.goal(teamName(team), c, `${match.S.score[0]} : ${match.S.score[1]}`);
  confetti.burst(side * 50, c); cam.goal(side); players.celebrate(team); tifo.raise(15);
  flash = 1; flashColor = c;
});
bus.on('save', ({ ev }) => { audio.save(); hud.banner(t('saved'), `${fmtUsd(ev.amount)} USDC · ${t('hashEnds', { h: ev.hash.slice(-1) })}`, '#ffffff'); hud.refreshAction(ev); stadium.cheer(0.5); });
bus.on('fulltime', ({ score, match: n }) => { audio.whistle('fulltime'); hud.banner(t('fulltime'), t('ftLine', { n, a: score[0], b: score[1] }), '#ffffff'); });
bus.on('match:reset', ({ match: n }) => { players.resetPositions(); tifo.raise(20); hud.setLabels(null, null); hud.banner(t('matchN', { n }), t('kickoff'), '#7fe3ff'); });
bus.on('kickoff', () => audio.whistle('kickoff'));
bus.on('lang', () => stadium.led.redraw());

// ---------- 点击与悬停：看台闪光 / 球 ----------
const v = new THREE.Vector3();
function screenOf(p, y = 0) { v.set(p.x, y, p.z).project(camera); if (v.z > 1) return null; return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
renderer.domElement.addEventListener('click', (e) => {
  const hit = lights.pick(e.clientX, e.clientY, camera, clock.elapsedTime);
  if (hit) return select(hit);
  const b = screenOf(match.ball, match.ball.y);
  if (b && lastAction && Math.hypot(b.x - e.clientX, b.y - e.clientY) < 44) return select(lastAction);
  card.hide();
});
const tip = document.getElementById('tip');
let hoverXY = null;
renderer.domElement.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') hoverXY = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerleave', () => { hoverXY = null; tip.hidden = true; });
function updateHover() {
  if (!hoverXY) return;
  const hit = lights.pick(hoverXY[0], hoverXY[1], camera, clock.elapsedTime);
  renderer.domElement.style.cursor = hit ? 'pointer' : '';
  if (!hit) { tip.hidden = true; return; }
  tip.hidden = false; tip.textContent = `${fmtUsd(hit.amount)} USDC · ${shortA(hit.from)} → ${shortA(hit.to)}`;
  tip.style.left = hoverXY[0] + 'px'; tip.style.top = hoverXY[1] + 'px';
}

document.addEventListener('visibilitychange', () => { if (!document.hidden) match.trimQueue(3); });

// ---------- 主循环 ----------
const clock = new THREE.Clock();
let lightsT = 0, hoverT = 0, fps = 0;
function frame() {
  const raw = clock.getDelta(), dt = Math.min(0.05, raw), t = clock.elapsedTime, now = performance.now();
  fps = fps * 0.95 + (1 / Math.max(1e-3, raw)) * 0.05;
  match.update(dt, now);
  players.update(dt, t, match.S, match.ball);
  ball.update(dt, match.ball, match.ballVel, camera);
  stadium.update(dt, t); lights.update(t); confetti.update(dt); audio.update(dt); tifo.update(dt);
  cam.update(dt, match.ball);
  stadium.sky.position.copy(camera.position);
  hud.setMatch(match.S);
  hud.placeLabels((tm, i) => screenOf(players.pos(tm, i), 3.4));
  if ((lightsT -= dt) <= 0) { lightsT = 0.5; hud.setLights(lights.count(t)); }
  if ((hoverT -= dt) <= 0) { hoverT = 0.08; updateHover(); }
  flash = Math.max(0, flash - dt * 1.2); gfx.grade.uniforms.flash.value = flash; gfx.grade.uniforms.flashColor.value.set(flashColor);
  gfx.watch(dt);
  gfx.render(t);
  requestAnimationFrame(frame);
}

// ---------- 调试接口（自动化测试用） ----------
window.__debug = {
  endMatch: () => match.endMatch(),
  reports: () => report.list(),
  openReport: i => report.open(i),
  lookup: () => lookup.state(),
  openLookup: a => lookup.open(a),
  // 仅供自动化测试：注入构造的转账以验证进球流程（正常页面不会调用；页面展示的始终是真实链上数据）
  inject: (evs) => { const now = Date.now(); const list = evs.map((e, i) => ({ id: `${e.hash}:${i}`, idx: i, block: feed.state.head || 0, seenAt: now, amountRaw: BigInt(Math.round(e.amount * 1e6)), ...e })); bus.emit('picked', list); return list.length; },
  audioTap: () => audio.tap(), // 录屏脚本用：拿到混音输出
  hide: (what) => { const m = { trail: [ball.trail], halos: stadium.halos, crowd: [stadium.crowd], tifo: tifo.meshes }[what] ?? []; m.forEach((o) => { o.visible = !o.visible; }); return m.length; },
  state: () => ({
    render: { quality: gfx.degraded ? 'low' : 'high', ...players.stats, ...stadium.stats, focusDistance: (() => { const p = players.players.flat().find(p => p.selected); return p ? camera.position.distanceTo(new THREE.Vector3(p.root.position.x, 1.3, p.root.position.z)) : null; })() },
    queue: match.queue.length, lastBlock: feed.state.lastBlock, rpcOk: feed.state.rpcOk, seen: match.S.seen, score: [...match.S.score],
    shots: match.S.shots, lastPollCount: feed.state.lastPollCount, match: match.S.match, crowdLights: lights.count(clock.elapsedTime),
    phase: match.S.phase, minute: match.S.minute, totalRead: feed.state.totalRead, totalShown: feed.state.totalShown, skipped: feed.state.skipped,
    receipts: _receiptCacheSize(), audio: audio.state(), lang: lang(), badge: badge.state(), tifo: tifo.state(), fps: Math.round(fps), degraded: gfx.degraded, drawCalls: renderer.info.render.calls, seats: stadium.seats.length, anim: match.anim ? { kind: match.anim.kind, t: +match.anim.t.toFixed(2), dur: +match.anim.dur.toFixed(2) } : null, holder: match.S.holder, lastKickoff: match.S.lastKickoff, mem: { ...renderer.info.memory, programs: renderer.info.programs?.length, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), dom: document.getElementsByTagName('*').length, tris: renderer.info.render.triangles },
  }),
};

// 先渲染第一帧（着色器编译、贴图上传都在这里完成），再开始轮询，避免首个请求被主线程阻塞到超时
requestAnimationFrame((t0) => { frame(t0); setTimeout(() => {
  feed.start();
  const addr = new URLSearchParams(location.search).get('addr');
  if (/^0x[0-9a-fA-F]{40}$/.test(addr || '')) lookup.open(addr);
}, 0); });
