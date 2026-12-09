import * as THREE from 'three';
import { bus } from '../../bus.js';
import { createAmbient } from '../ambient.js';
import { disposeMarket, hash, pickMesh } from '../market-scene.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { buildHall } from './hall.js';
import { exchangeRow } from './hud.js';
import { createBlockTrades, exchangeInitial, rankQuotes } from './rules.js';
import { createScreens } from './screens.js';

const grade = { ...VENUE_GRADE, exposure: 1.02, bloom: [.33, .43, .88], vig: .54, contrast: 1.08 };

export function createInterior({ engine, applyDetails, showDetail, markTransaction, supplies, enrich }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#14283e');
  scene.fog = new THREE.FogExp2('#162a40', .014);
  // 将主体对准抽屉左侧的可用区域。
  const camera = new THREE.PerspectiveCamera(46, 1, .1, 160);
  camera.position.set(8.75, 11.08, 27.2);
  camera.lookAt(7.1, 10.75, -5.8);

  scene.add(new THREE.HemisphereLight('#c0ddef', '#84715e', 1.55));
  const screenLight = new THREE.DirectionalLight('#94cee9', 1.37);
  screenLight.position.set(-4, 11, -8);
  const interiorLight = new THREE.DirectionalLight('#ffe2b3', .88);
  interiorLight.position.set(6, 15, 6);
  scene.add(screenLight, interiorLight);

  const { bell, desks } = buildHall(scene);
  const screens = createScreens(scene);
  // 取弧屏外框最靠前的两端和敲钟台的外角，包含大屏右侧的两块面板。
  const focusPoints = [
    [[-15.8, 15.8], [4.175, 14.825], [-10.89]],
    [[-6.3, 6.3], [0, 4.53], [-11.495, -7.865]],
  ].flatMap(([xs, ys, zs]) => xs.flatMap(x => ys.flatMap(y => zs.map(z => new THREE.Vector3(x, y, z)))));
  const projected = new THREE.Vector3();
  function focusBounds() {
    const canvas = engine.renderer?.domElement;
    if (!canvas) return null;
    const { left, width } = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    const xs = focusPoints.map(point => left + (projected.copy(point).project(camera).x + 1) * width / 2);
    return { left: Math.min(...xs), right: Math.max(...xs) };
  }
  const blocks = createBlockTrades();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let state = exchangeInitial, assets = {};
  let visit, unpick, supplyAt = 0, bellAt = -Infinity, lastLift = -Infinity, actor, plays = 0, bellRings = 0;
  let enriching, retryAt = 0;
  let animateCounter = false, activeTrade, activeListing;
  const bellPoint = new THREE.Vector3(0, 4.1, -9.68);
  const deskPoint = new THREE.Vector3();
  const ambient = createAmbient({
    scene, seed: 117, minimum: desks.length, recent: () => state.recent,
    actors: desks.map(({ at, yaw, sitting }, index) => ({
      scale: .94, appearance: { tie: index % 4 === 0 ? '#a19266' : undefined },
      pose: () => {
        const pulse = 1 - (performance.now() - lastLift) / 660;
        return { at, yaw, action: sitting ? 'sit' : 'operate',
          reach: actor === index && pulse > 0 && !reduced.matches ? Math.sin(pulse * Math.PI) * .92 : undefined };
      },
    })),
  });

  function reset() {
    blocks.clear();
    screens.clear();
    bellAt = lastLift = -Infinity;
    activeTrade = activeListing = undefined;
    bell.rotation.z = 0;
    plays = bellRings = 0;
    animateCounter = false;
  }

  function readSupplies() {
    const now = Date.now();
    if (!visit || !supplies || now < supplyAt) return;
    const { signal } = visit;
    supplyAt = now + 300_000;
    void supplies(signal).then(values => {
      if (signal.aborted) return;
      assets = values;
      screens.updateState(state, assets);
    }).catch(error => {
      if (!signal.aborted) console.warn('交易所流通量读取失败：', error);
    });
  }

  function readDetails(now) {
    if (!enrich || !visit || enriching || !state.pending.size || now < retryAt) return;
    const { signal } = visit;
    retryAt = now + 1000;
    const task = enriching = enrich(state, signal, events => applyDetails(events, true));
    void task.catch(error => {
      if (!signal.aborted) console.warn('交易所补查失败：', error);
    }).finally(() => {
      if (enriching === task) enriching = undefined;
    });
  }

  return {
    scene, camera, ambient, grade,
    apply(actions, next, { active } = {}) {
      if (next.start !== state.start) reset();
      if (next !== state) screens.updateState(next, assets);
      state = next;
      if (!active) return;
      const now = performance.now();
      blocks.tick(now);
      for (const action of actions) {
        if (action.animate === false) continue;
        if (action.kind === 'listing') {
          bellAt = now;
          bellRings++;
          activeListing = exchangeRow(action);
          bus.emit('market:sound', { place: 'exchange', kind: 'exchangeBell' });
          continue;
        }
        if (action.key) screens.flash(action.key, now);
        if (!action.detailUpdate) bus.emit('market:sound', { place: 'exchange', kind: 'exchangeTrade', direction: action.direction });
        if (!action.previouslyLarge) blocks.add(action, now);
        animateCounter = true;
        if (!action.detailUpdate && now - lastLift >= 1000 / 3) {
          const column = screens.column(action.key);
          const near = column < 0 ? hash(action.pool) % 8 : [3, 1, 5, 7][column];
          actor = near + (hash(action.ref.tx) % 2) * 8;
          lastLift = now;
          activeTrade = exchangeRow(action);
          plays++;
        }
      }
    },
    localize() {
      screens.localize();
      if (activeTrade) activeTrade = exchangeRow(activeTrade);
      if (activeListing) activeListing = exchangeRow(activeListing);
    },
    resume() {
      visit = new AbortController();
      retryAt = 0;
      applyDetails([{ kind: 'visit' }]);
      const canvas = engine.renderer?.domElement;
      if (canvas) unpick = pickMesh(canvas, camera, () => engine.transitioning ? [] : [screens.screen], hit => {
        const x = hit.uv.x * 2048, y = (1 - hit.uv.y) * 780;
        if (x < 24 || x > 1500 || y < 110 || y > 685) return;
        const index = Math.floor((x - 24) / 371) + 4 * Math.floor((y - 110) / 196);
        const row = rankQuotes(state)[index];
        if (row) showDetail(exchangeRow(row.latest));
      });
    },
    suspend() {
      visit?.abort();
      visit = enriching = undefined;
      // 上次请求如果尚未完成，重进后可重新取得首批读数。
      if (!Object.keys(assets).length) supplyAt = 0;
      unpick?.();
      unpick = undefined;
      reset();
    },
    update() {
      const now = performance.now();
      blocks.tick(now);
      if (screens.update(now, blocks.current, animateCounter, reduced.matches)) {
        bus.emit('market:sound', { place: 'exchange', kind: 'exchangeBlock' });
      }
      animateCounter = false;
      const elapsed = (now - bellAt) / 1500;
      bell.rotation.z = elapsed < 1 && !reduced.matches ? .35 * (1 - elapsed) * Math.sin(elapsed * 21) : 0;
      if (activeListing && elapsed < 1) markTransaction(activeListing, bellPoint, 49, 0);
      if (activeTrade && now - lastLift < 660) {
        deskPoint.set(...desks[actor].at);
        markTransaction(activeTrade, deskPoint, 45, 1.08);
      }
      readDetails(now);
      if (!engine.transitioning) readSupplies();
    },
    stats: () => ({ focusBounds: focusBounds(),
      ...screens.stats(), newListings: state.newListings, listingRows: state.listings.length,
      largeTradeActive: Boolean(blocks.current), largeTradeQueue: blocks.queued,
      bellState: performance.now() - bellAt < 1500 ? 'ringing' : 'idle', bellRings, traderLifts: plays,
      assets: Object.fromEntries(Object.entries(assets).map(([id, value]) => [id, value?.toString()])),
    }),
    dispose() { disposeMarket(scene); },
  };
}
