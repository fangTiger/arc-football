import { pickTarget } from '../interact.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { t } from '../../world/i18n-city.js';
import { createAmbient, patrol } from '../ambient.js';
import { disposeMarket, sign } from '../market-scene.js';
import { canvasTexture, VENUE_GRADE } from '../scene-kit.js';
import { createDockCrane } from './crane.js';
import { dressDock } from './dressing.js';
import { dockLegendLabels, dockRow } from './hud.js';
import { addDockProps, containerMaterial, createContainerGeometry, SHIP_LIFT } from './props.js';
import { dockDuration, dockInitial, dockStack, dockZones, queueDock } from './rules.js';
import { cargoColor, createDockYard, dockSlot } from './yard.js';

// 撤流动性吊运箱的颜色：红纹箱暗灰底与红纹的折中暗红。
const removalCargo = new THREE.Color('#7a3b38');

const GRADE = { ...VENUE_GRADE, exposure: .96, bloom: [.29, .52, .88], vig: .74, contrast: 1.05 };

export function createInterior({ engine, showDetail, markTransaction, enrich, applyDetails }) {
  const scene = new THREE.Scene();
  const sky = canvasTexture(8, 256, (ctx, w, h) => {
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, '#0c1828');
    fade.addColorStop(.37, '#283c50');
    fade.addColorStop(.7, '#202e3d');
    fade.addColorStop(1, '#172331');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  }).texture;
  scene.background = sky;
  scene.fog = new THREE.FogExp2('#243747', .012);
  const camera = new THREE.PerspectiveCamera(44, 1, .1, 230);
  camera.position.set(7.3, 28.9, 38.5);
  camera.lookAt(3.65, 4.05, -1.6);
  scene.add(new THREE.HemisphereLight('#c2daee', '#70645e', 1.62));
  const moon = new THREE.DirectionalLight('#acd3ef', 1.37);
  moon.position.set(-12, 20, 2);
  scene.add(moon);
  const quayLight = new THREE.DirectionalLight('#ffca86', .94);
  quayLight.position.set(10, 11, 18);
  scene.add(quayLight);

  const cargo = containerMaterial();
  const container = createContainerGeometry();
  const water = addDockProps(scene, cargo, container);
  dressDock(scene);
  sign(scene, 8.4, 1.5, 8, 4.35, -27.08, { fill: '#172d36', ink: '#cee9df', border: '#6fa7a3', size: 101 })
    .paint(() => t('dockShed'));
  const yard = createDockYard(scene, cargo, container);
  const crane = createDockCrane(scene, cargo, container);
  let state = dockInitial, queue = [], current, fixedPools, elapsed = 0;
  let visit, enriching, retryAt = 0;
  const ambient = createAmbient({
    scene, seed: 924, minimum: 2, minimumTraffic: 2, recent: () => state.recent,
    actors: [
      { prop: 'truck', pace: 2.4, phase: .25, loop: patrol([1, .025, 14.2], [19.35, .025, 14.2]) },
      { prop: 'truck', pace: 1.75, phase: .72, scale: .81, loop: patrol([-2.6, .025, -12.5], [-2.6, .025, 9.65]) },
      { uniform: true, scale: 1.55, pace: 1.15, phase: .45, loop: patrol([2.1, .025, 15.7], [9.7, .025, 15.7]) },
      { uniform: true, scale: 1.62, pace: 1.04, phase: .35, loop: patrol([16.1, .025, 10.45], [21.1, .025, 10.45]) },
    ],
  });

  function sections() {
    if (!fixedPools) return dockZones(state.pools.values());
    const other = [...state.pools.values()].filter(pool => !fixedPools.includes(pool.pool));
    const ordered = fixedPools.map(id => state.pools.get(id));
    return dockZones(other, ordered);
  }

  function pendingChanges() {
    const changes = new Map();
    const actions = current && !current.committed ? [current.action, ...queue] : queue;
    for (const { pool, type } of actions) {
      if (!changes.has(pool)) changes.set(pool, { add: 0, remove: 0 });
      changes.get(pool)[type]++;
    }
    return changes;
  }

  function renderYard() { yard.render(sections(), pendingChanges()); }

  function paintCargo(action) {
    const pair = state.pools.get(action.pool)?.latest.pair ?? action.pair;
    // 撤流动性吊运的箱子用红纹箱的暗红灰，和堆场里的撤箱一致；加流动性用交易对颜色。
    crane.setColor(action.type === 'add' ? cargoColor({ ...action, pair }) : removalCargo);
  }

  function clearMotion() {
    queue = [];
    current = fixedPools = undefined;
    crane.rest();
  }

  function start() {
    const zones = sections();
    fixedPools = zones.slice(0, 6).map(zone => zone.pool);
    const duration = dockDuration(queue.length);
    const pending = pendingChanges();
    const action = queue.shift();
    const index = zones.findIndex(zone => zone.members.some(row => row.pool === action.pool));
    const zone = zones[index];
    const adding = action.type === 'add';
    let slotIndex = -1;
    if (adding) {
      const before = dockStack(zone, 'add', pending);
      pending.get(action.pool).add--;
      const after = dockStack(zone, 'add', pending);
      if (after.length > before.length) slotIndex = after.findLastIndex(row => row.pool === action.pool);
    }
    // 撤单从分区交接位起吊，历史彩箱仍保留作为加仓计数。
    const slot = dockSlot(index, slotIndex);
    const ship = SHIP_LIFT.clone();
    ship.z = [-7.15, -.99, 5.17].reduce((nearest, z) =>
      Math.abs(z - slot.z) < Math.abs(nearest - slot.z) ? z : nearest);
    paintCargo(action);
    current = crane.start(action, adding ? ship : slot, adding ? slot : ship, duration);
    bus.emit('market:sound', { place: 'dock', kind: 'crane' });
  }

  function supplement() {
    const now = Date.now();
    if (!enrich || !visit || enriching || !state.unresolved.size || now < retryAt) return;
    const { signal } = visit;
    retryAt = now + 1000;
    const task = enriching = enrich(state, sections(), signal);
    void task.then(events => {
      if (!signal.aborted) applyDetails(events);
    }).catch(error => {
      if (!signal.aborted) console.warn('码头补查失败：', error);
    }).finally(() => {
      if (enriching === task) enriching = undefined;
    });
  }

  return {
    scene, camera, ambient, grade: GRADE,
    facilityRoots: { crane: crane.gantry },
    seasonCargo: [crane.box, crane.staged],
    ambientHint: () => dockLegendLabels().join(' · '),
    apply(actions, next, { active } = {}) {
      if (next === state) return;
      if (next.start !== state.start) clearMotion();
      state = next;
      if (active) queue = queueDock(queue, actions);
      if (current) paintCargo(current.action);
      renderYard();
    },
    localize: renderYard,
    resume() {
      visit = new AbortController();
      retryAt = 0;
    },
    interaction: {
      targets: () => yard.targets.filter(mesh => mesh.count),
      resolve: hit => pickTarget(hit, yard.row(hit), hit.object === yard.boxes ? yard.boxes : yard.frames),
      onSelect: ({ value }) => showDetail(dockRow(value)),
    },
    suspend() {
      visit?.abort();
      visit = undefined;
      clearMotion();
      renderYard();
    },
    update(dt) {
      elapsed += dt;
      water.value = elapsed;
      supplement();
      if (!current && queue.length && !engine.transitioning) start();
      if (!current) { crane.park(dt); return; }
      current.elapsed += dt;
      const { done, committed } = crane.update(current);
      if (committed && !current.committed) {
        current.committed = true;
        renderYard();
      }
      if (crane.box.visible) markTransaction(current.action, crane.box.position, 48, .48);
      if (done) {
        current = fixedPools = undefined;
        renderYard();
      }
    },
    stats() {
      return {
        zones: sections().map(({ pool, add, remove, net }) => ({ pool, add, remove, net })),
        cranePhase: current?.phase ?? 'idle', queueLength: queue.length, visibleBoxes: yard.boxes.count, visibleFrames: yard.frames.count,
      };
    },
    dispose() { yard.dispose(); disposeMarket(scene, [sky]); },
  };
}
