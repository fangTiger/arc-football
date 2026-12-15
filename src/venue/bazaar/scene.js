import { pickTarget } from '../interact.js';
import { createAmbient, walk, work } from '../ambient.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { t } from '../../world/i18n-city.js';
import { cameraFollow } from '../camera-follow.js';
import { activeKeyHint } from '../key-hints.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { disposeMarket, hash, sign, sparkField } from '../market-scene.js';
import { priceText } from '../market-hud.js';
import { V4_MANAGER } from './filters.js';
import { pairName } from './hud.js';
import { buildStreet } from './street.js';
import { createCrowd } from './crowd.js';
import { addFoodCounters } from './props.js';

const grade = { ...VENUE_GRADE, exposure: 1.1, bloom: [.44, .42, .78], vig: .79 };
const position = index => [(index % 2 ? 1 : -1) * 3.72, 5 - Math.floor(index / 2) * 3.18];
const colors = { warm: '#ff8f38', cool: '#55d9ff', neutral: '#ffe7b5' };
const maxSlots = 17;

export function createInterior({ markTransaction, runtime, showTab, refreshHud, engine }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#302332');
  scene.fog = new THREE.FogExp2('#332534', .027);
  scene.add(new THREE.HemisphereLight('#f3d2bc', '#795872', 2.1));
  const light = new THREE.DirectionalLight('#ffc18d', 2.42);
  light.position.set(0, 8, 8);
  scene.add(light);
  const fill = new THREE.DirectionalLight('#bc97b4', .35);
  fill.position.set(-4, 3, -12);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(53, innerWidth / innerHeight, .13, 84);
  const look = new THREE.Vector3(.73, 2.25, -9), focus = look.clone();
  camera.position.set(.73, 7.25, 17.65);
  camera.lookAt(look);
  const street = buildStreet(scene);
  const people = createCrowd(scene);
  const sparks = sparkField(scene, 2048);
  const signs = Array.from({ length: maxSlots }, () => {
    const plaque = sign(scene, 2.64, .78, 0, 0, 0, { size: 84 });
    plaque.face.visible = false;
    return plaque;
  });
  const stalls = new Map();
  const highlighted = new Set();
  let state, lastTrade, dressing, needsFixtures = true, fixturesMoving = false, hintAt = 0, heat = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function display(stall, plaque, now) {
    const { row } = stall;
    const name = row?.last ? pairName(row.last) : row ? t('bazaarCluster') : '';
    const price = row?.last?.price != null ? priceText(row.last.price, row.last.unit) : '';
    const second = stall.popupUntil > now ? [price, dressing?.newStall() ?? t('bazaarNew')].filter(Boolean).join(' · ') : price;
    plaque.face.visible = Boolean(row) && !stall.closing;
    plaque.face.userData.pool = row?.pool ?? null;
    plaque.face.position.set(stall.x, stall.y + (dressing ? 3.83 : 3.45), stall.z + 1.30);
    plaque.paint(...[name, second].filter(Boolean));
  }

  function layout(ms, now) {
    const hint = activeKeyHint('bazaar', now);
    const pulse = hint ? Math.max(0, 1 - (now - hint.at) / 5500) : 0;
    if (pulse || hintAt !== (hint?.at ?? 0)) needsFixtures = true;
    hintAt = hint?.at ?? 0;
    if (!needsFixtures && !fixturesMoving) return;
    needsFixtures = false;
    fixturesMoving = false;
    highlighted.clear();
    for (const { object } of street.parts) object.count = 0;
    dressing?.clearCabins();
    street.resetReflections();
    let i = 0;
    for (const [id, stall] of stalls) {
      const u = reduced ? 1 : THREE.MathUtils.smoothstep(ms - stall.movedAt, 0, 1450);
      stall.x = THREE.MathUtils.lerp(stall.from[0], stall.to[0], u);
      stall.z = THREE.MathUtils.lerp(stall.from[1], stall.to[1], u);
      stall.y = stall.closing ? -3.35 * u : THREE.MathUtils.lerp(stall.fromY, 0, u);
      if (stall.closing && u === 1) {
        stalls.delete(id);
        continue;
      }
      fixturesMoving ||= u < 1;
      const match = hint?.pool === V4_MANAGER || hint?.pool === id || stall.row?.pools?.includes(hint?.pool);
      if (match && pulse) highlighted.add(id);
      if (dressing) dressing.cabin(stall, now, match ? pulse : 0);
      else street.fixtures(stall.x, stall.y, stall.z, stall.rank, stall.row?.brightness ?? 0, match ? pulse : 0);
      street.reflections(stall.x, stall.y, stall.z, stall.row?.brightness ?? 0, match ? pulse : 0);
      display(stall, signs[i++], now);
    }
    while (i < signs.length) signs[i++].face.visible = false;
  }

  const visitors = [];
  let marked = [];
  // 小吃备餐台靠店面，池子摊位在街道中段，留出两条行人通道。
  const cooks = [[-5.73, .07, 7.72], [5.65, .07, 7.30], [-5.84, .07, -3.2], [5.8, .07, -10.8]];
  const updateSteam = addFoodCounters(scene, cooks, reduced);
  const highlight = new THREE.Vector3();
  const ambient = createAmbient({ scene, seed: 9104, baseline: 35, minimum: 16,
    recent: () => state?.recent ?? [],
    actors: [
      ...cooks.map(([x, y, z]) => ({ loop: [
        work('operate', [x, y, z], x > 0 ? Math.PI : 0),
        work('wipe', [x, y, z], x > 0 ? Math.PI : 0),
      ] })),
      ...Array.from({ length: 20 }, (_, i) => {
        const side = i % 2 ? -1 : 1, x = side * (.83 + i % 4 * .24);
        const a = [x, .07, i % 2 ? -23 : 10.5], b = [-x, .07, i % 2 ? 10.5 : -23];
        const pause = [x, .07, 5.8 - (i % 7) * 3.2];
        return { phase: .1 + (i % 10) * .087, speed: 1.9, scale: .91 + (i % 5) * .048, loop: [
          walk(a, pause), work('wait', pause, side > 0 ? 0 : Math.PI, [.9, 2.5]),
          walk(pause, [x, .07, b[2]], b), walk(b, [b[0], .07, a[2]], a),
        ] };
      }),
    ],
    blocked: point => visitors.some(visitor => Math.abs(visitor.x - point.x) < .55 && Math.abs(visitor.z - point.z) < .56),
  });

  function attach(next, now, ms) {
    const nextStalls = [...next.stalls, ...(next.cluster ? [{ ...next.cluster, pool: 'cluster' }] : [])];
    // 空街保留照明和街边建筑，摊位只代表实际出现的池子。
    const live = new Set(nextStalls.map(row => row.pool));
    for (const [id, stall] of stalls) if (!live.has(id) && !stall.closing) {
      if (nextStalls.length >= maxSlots) stalls.delete(id);
      else Object.assign(stall, { closing: true, from: [stall.x, stall.z], to: [stall.x, stall.z], movedAt: ms });
    }
    nextStalls.forEach((row, rank) => {
      const id = row.pool;
      const to = position(rank);
      let stall = stalls.get(id);
      if (!stall) {
        if (stalls.size >= maxSlots) {
          const old = [...stalls].find(([, slot]) => slot.closing);
          if (old) stalls.delete(old[0]);
        }
        stall = { x: to[0], z: to[1], y: -3.35, from: to, fromY: -3.35, to, movedAt: ms, rank,
          popupUntil: now + 12_000 };
        stalls.set(id, stall);
      } else if (rank !== stall.rank || stall.closing) {
        Object.assign(stall, { from: [stall.x, stall.z], fromY: stall.y, to, movedAt: ms, rank, closing: false });
      }
      stall.row = row;
    });
    marked = nextStalls.flatMap(row => {
      const trades = row.trades ?? row.pools.flatMap(pool => next.pools.get(pool).trades);
      return [...new Set(trades.filter(trade => trade.at > now - 60_000).map(trade => trade.sender))]
        .slice(0, row.crowd).map((address, index) => ({ address, index, stall: stalls.get(row.pool) }));
    });
    needsFixtures = true;
  }

  return {
    scene, camera, ambient, grade,
    warmSeason(root) {
      const warm = () => {
        if (!root.parent || document.hidden) return;
        void engine.renderer.compileAsync(root, camera, scene).catch(error => console.warn('市集节日材质预热失败：', error));
      };
      if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 100 });
      else setTimeout(warm, 0);
    },
    setSeasonDressing(next) {
      dressing = next;
      runtime.seasonTitle = next?.title;
      street.gateSign.face.visible = !next;
      for (const fixture of street.hanging) fixture.visible = !next;
      needsFixtures = true;
      layout(performance.now(), Date.now());
      refreshHud();
    },
    apply(actions, next, { active }) {
      state = next;
      const now = Date.now(), ms = performance.now();
      attach(next, now, ms);
      const nextHeat = next.stalls.reduce((sum, row) => sum + row.brightness, next.cluster?.brightness ?? 0);
      if (heat !== nextHeat && (!nextHeat || actions.some(action => action.animate !== false))) {
        heat = nextHeat;
        bus.emit('market:sound', { place: 'bazaar', kind: 'crowd', heat });
      }
      let index = 0;
      for (const trade of actions) {
        if (trade.type !== 'spark' || trade.animate === false || !active) continue;
        const stall = next.cluster?.pools.includes(trade.pool) ? stalls.get('cluster') : stalls.get(trade.pool);
        if (!stall || stall.closing) continue;
        lastTrade = { stall, ms, trade };
        const seed = hash(trade.ref.tx + trade.ref.logIndex);
        const x = stall.to[0] + (seed % 29 - 14) * .075;
        const start = ms / 1000 + Math.min(index++ * .024, 1.2);
        if (dressing) dressing.trade(trade, stall, seed, start);
        else sparks.emit([x, 1.32 + (seed % 9) * .09, stall.to[1] + 1.58],
          [(seed % 17 - 8) * .14, 1.7 + (seed % 5) * .23, .15 + (seed % 7) * .13], colors[trade.color], start);
      }
      if (index) bus.emit('market:sound', { place: 'bazaar', kind: 'spark' });
      if (active && actions.some(trade => trade.type === 'close')) refreshHud();
    },
    update(dt, ms) {
      const now = Date.now(), seconds = ms / 1000;
      layout(ms, now);
      sparks.update(ms);
      updateSteam(seconds);
      visitors.length = 0;
      for (const { address, index, stall } of marked) {
        if (stall.y < -.18) continue;
        // 每侧顾客在柜台前沿横向排开，长队也留在各自的摊位区域。
        const lane = Math.floor(index / 4);
        const offset = ((index % 4) - 1.5) * .55 + (lane % 2) * .18;
        visitors.push({ address, x: stall.x - Math.sign(stall.x) * .78 + offset, z: stall.z + 1.60 + lane * .46 });
      }
      dressing?.update(ms);
      people.update(visitors, dt, seconds, dressing?.dressVisitor);
      const target = lastTrade?.stall;
      if (target && !target.closing && ms - lastTrade.ms < 3400) {
        markTransaction(lastTrade.trade, highlight.set(target.x, target.y + 1.45, target.z + 1.58), 68);
      }
      const following = !reduced && cameraFollow.get() && target && !target.closing && ms - lastTrade.ms < 4600;
      focus.set(following ? target.x * .22 + .73 : .73, following ? 2 : 2.25, following ? Math.min(-5, target.z - 4) : -9);
      look.lerp(focus, 1 - Math.exp(-dt * 1.4));
      camera.position.set(.73 + (reduced ? 0 : Math.sin(seconds * .36) * .12), 7.25 + (reduced ? 0 : Math.sin(seconds * .53) * .08), 17.65);
      camera.lookAt(look);
    },
    localize() { needsFixtures = true; },
    interaction: {
      targets: () => signs.filter(item => item.face.visible && item.face.userData.pool).map(item => item.face),
      resolve: hit => pickTarget(hit, hit.object.userData.pool),
      onSelect({ value }) {
        runtime.pool = value;
        return showTab(1);
      },
    },
    stats: () => ({
      stalls: state?.stalls.length ?? 0, poolCount: state?.pools.size ?? 0, crowd: visitors.length, sparks: sparks.total,
      cluster: state?.cluster?.pools.length ?? 0, popups: [...stalls.values()].filter(stall => stall.y < 0 && !stall.closing).length,
      hint: activeKeyHint('bazaar'), highlighted: [...highlighted],
      lanterns: street.hanging[0].visible ? street.hanging[0].count : 0,
      ...(dressing && { season: dressing.snapshot() }),
      recent: state?.recent.map(({ pool, label, direction, color }) => ({ pool, label, direction, color })) ?? [],
    }),
    dispose() { disposeMarket(scene, people.resources()); },
  };
}
