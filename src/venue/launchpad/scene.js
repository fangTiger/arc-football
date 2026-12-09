import * as THREE from 'three';
import { t } from '../../world/i18n-city.js';
import { bake } from '../../world/kit.js';
import { createAmbient } from '../ambient.js';
import { pickPoint, pickTarget } from '../interact.js';
import { cube, disposeMarket, lit, mesh, sign, sparkField, surface } from '../market-scene.js';
import { addInteriorLights, canvasTexture, VENUE_GRADE } from '../scene-kit.js';
import { dressHangar } from './props.js';
import { PAGE_SIZE } from './hud.js';
import { plateLabel } from './names.js';
import { launchpadInitial, launchpadSummary } from './rules.js';

const slotX = i => -3.25 + 2.27 * i;
const platform = [-5.77, .63, 1.05];
const coldHull = new THREE.Color('#778993'), hotHull = new THREE.Color('#d5ede6');
const rackY = .81;
const hoverY = 3.23;
const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 12);
const cone = new THREE.ConeGeometry(.5, 1, 12);
const torus = new THREE.TorusGeometry(.5, .035, 6, 32).rotateX(Math.PI / 2);

function buildLeaderboard(scene) {
  const { texture, redraw } = canvasTexture(1200, 260);
  mesh(scene, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
    .18, 5.75, -5.31, 10.32, 2.24);
  let previous;
  return (title, empty, rows) => {
    const key = JSON.stringify([title, empty, rows]);
    if (previous === key) return;
    previous = key;
    redraw((ctx, width, height) => {
      ctx.fillStyle = '#0b1d28';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#537d81';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, width - 8, height - 8);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#c3f1e9';
      ctx.font = '700 46px system-ui, "PingFang SC", sans-serif';
      ctx.fillText(title, width / 2, 51, width - 48);
      if (!rows.length) {
        ctx.fillText(empty, width / 2, 168, width - 48);
        return;
      }
      const column = width / PAGE_SIZE;
      rows.forEach(({ name, symbol }, i) => {
        const x = (i + .5) * column;
        ctx.fillStyle = '#193542';
        ctx.fillRect(i * column + 10, 94, column - 20, 148);
        ctx.fillStyle = '#96bdbb';
        ctx.font = '600 28px system-ui, sans-serif';
        ctx.fillText(String(i + 1).padStart(2, '0'), x, 120);
        ctx.fillStyle = '#ecfff5';
        ctx.font = '700 42px system-ui, "PingFang SC", sans-serif';
        ctx.fillText(name, x, 169, column - 46);
        ctx.fillStyle = '#b4e0db';
        ctx.font = '600 34px system-ui, "PingFang SC", sans-serif';
        ctx.fillText(symbol, x, 215, column - 46);
      });
    });
  };
}

const plateText = () => ({ loading: t('launchpadNameLoading'), unnamed: t('launchpadUnnamed') });

function buildHangar(scene, palette) {
  const { floor, wall, beam, dark, amber, light, rail } = palette;
  const room = new THREE.Group();
  const block = (...args) => mesh(room, cube, ...args);
  block(floor, 0, -.21, 2, 27, .4, 23);
  block(wall, 0, 4.53, -6.5, 26, 9.1, .5);
  block(dark, -12.1, 4.4, -2.7, .5, 8.8, 7.55);
  block(dark, 12.1, 4.4, -2.7, .5, 8.8, 7.55);
  for (const x of [-11.4, -7.1, 0, 7.1, 11.4]) {
    block(beam, x, 4.4, -6.17, .35, 8.8, .38);
    block(beam, x, 7.25, -2.85, .38, .34, 6.8);
    block(amber, x, .36, -6.0, .35, .09, .1);
  }
  for (const z of [-5.4, -1.4, 2.75]) {
    block(beam, 0, 7.32, z, 24, .27, .48);
    for (const x of [-8.2, -4.1, 0, 4.1, 8.2]) block(light, x, 7.13, z, 2.7, .06, .19);
  }
  for (const x of [-9.25, 9.25]) {
    block(dark, x, 4.5, -6.19, 3.64, 5.76, .15);
    for (const y of [2.44, 3.31, 4.18, 5.05, 5.92, 6.79]) block(beam, x, y, -6.02, 3.4, .14, .14);
    block(rail, x, 1.13, -5.98, 3.4, .07, .17);
  }
  for (const z of [-4, -.85, 2.3, 5.45, 8.6]) block(beam, 0, .009, z, 25, .015, .029);
  for (const x of [-10.8, -7.7, -4.6, -1.5, 1.6, 4.7, 7.8, 10.9]) block(beam, x, .01, 3, .029, .016, 17);
  for (const x of [-8.7, 7.35]) {
    block(amber, x, .012, 1.4, .072, .018, 9.4);
    for (let i = 0; i < 9; i++) block(amber, x + .2, .013, 5.15 - i * .85, .31, .017, .04).rotation.y = .65;
  }

  // 榜面和停放架是独立高度，火箭在两者之间升降。
  block(dark, .18, 3.86, -5.73, 10.65, 5.4, .27);
  for (let i = 0; i < PAGE_SIZE; i++) {
    const x = slotX(i);
    block(beam, x, .57, -3.86, 1.83, .43, 2.1);
    block(dark, x, .79, -3.86, 1.58, .04, 1.7);
    block(rail, x, .49, -2.8, 1.54, .075, .06);
  }
  block(beam, .15, .25, -4.2, 10.55, .4, 2.1);
  block(amber, .15, .37, -3.12, 10.45, .07, .055);

  // 前场发射盘、带梯的塔架与侧边控制台。
  const [px, , pz] = platform;
  mesh(room, cylinder, beam, px, .27, pz, 3.14, .51, 3.14);
  mesh(room, cylinder, dark, px, .55, pz, 2.74, .16, 2.74);
  mesh(room, torus, amber, px, .63, pz, 2.65, 1, 2.65);
  for (const x of [px - 1.36, px + 1.36]) {
    block(beam, x, 2.28, pz - 1.02, .18, 4.46, .19);
    block(rail, x, 3.1, pz - .91, .044, 2.2, .035);
  }
  for (let y = .76; y < 4.56; y += .35) block(beam, px - 1.36, y, pz - .86, .51, .054, .12);
  block(beam, px, 4.5, pz - 1.02, 3.06, .2, .4);
  block(amber, px, 4.35, pz - .81, 2.72, .07, .06);

  for (const x of [-9.32, 7.41]) {
    block(dark, x, .55, -1.64, 1.93, 1.03, .97);
    const console = block(beam, x, 1.22, -1.7, 2.18, .36, 1.12);
    console.rotation.x = -.17;
    block(rail, x, 1.44, -2.01, 1.73, .18, .29).rotation.x = -.17;
    for (let i = 0; i < 5; i++) block(i ? rail : amber, x - .59 + i * .29, 1.34, -1.35, .12, .045, .13);
  }
  for (const z of [4.75, 6.32]) {
    block(beam, 1.5, z > 5 ? .26 : .1, z, 9.5, z > 5 ? .51 : .2, 1.54);
    block(amber, 1.5, z > 5 ? .28 : .13, z + .78, 9.4, .049, .04);
  }
  for (const x of [-3.25, -1, 1.25, 3.5, 6.25]) block(beam, x, .58, 3.95, .08, 1.15, .085);
  block(beam, 1.5, 1.11, 3.95, 9.55, .095, .09);
  block(rail, 1.5, 1.173, 3.95, 9.55, .036, .07);

  bake(room);
  scene.add(room);
  const label = (key, w, h, x, y, z, color = '#d6f6ec') => sign(scene, w, h, x, y, z,
    { fill: '#172833', border: '#567477', ink: color, size: 128, aspectCorrect: true }).paint(() => t(key));
  label('launchpadRack', 2.28, .39, -.43, .27, -1.88);
  label('launchpadControl', 2.50, .40, -10.85, 3.16, -2.75, '#ffd09c');
  label('launchpadStand', 2.4, .4, 5.02, .82, 7.13);
  return sign(scene, 3.05, .46, platform[0], 4.89, platform[2] - .81,
    { fill: '#312621', border: '#ac7656', ink: '#ffcb94', size: 126, aspectCorrect: true });
}

function rocket(scene, palette) {
  const root = new THREE.Group(), body = new THREE.Group();
  const { silver, dark, amber, rail } = palette;
  const finish = silver.clone();
  root.add(body);
  scene.add(root);
  mesh(body, cylinder, finish, 0, .73, 0, .73, .93, .73);
  mesh(body, cone, finish, 0, 1.47, 0, .73, .56, .73);
  mesh(body, cylinder, amber, 0, 1.15, 0, .746, .11, .746);
  mesh(body, cylinder, dark, 0, .24, 0, .55, .24, .55);
  mesh(body, torus, rail, 0, .19, 0, .56, 1, .56);
  for (const angle of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
    const fin = mesh(body, cube, amber, Math.cos(angle) * .36, .32, Math.sin(angle) * .36, .48, .43, .08);
    fin.rotation.set(0, -angle, .36, 'YXZ');
  }
  bake(body);
  const plate = sign(root, 2.13, .9, 0, -.18, 1.19,
    { fill: '#112a33', border: '#67968e', ink: '#ecfff5', size: 129, aspectCorrect: true });
  plate.face.material.toneMapped = false;
  const glow = mesh(root, torus, rail, 0, .13, 0, .87, 1, .87);
  root.visible = false;
  return { root, finish, glow, plate, event: null, lift: 0, positioned: false };
}

export function createInterior({ engine, runtime, showDetail, markTransaction }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#182b38');
  scene.fog = new THREE.Fog('#223543', 21, 48);
  const camera = new THREE.PerspectiveCamera(47, 1, .1, 65);
  camera.position.set(.75, 7.55, 16.9);
  camera.lookAt(-.56, 2.49, -2.7);
  addInteriorLights(scene);
  for (const [color, intensity, x, y, z] of [
    ['#9ec7dc', 74, 4.9, 5.65, -2.1], ['#ffc18c', 83, -7.3, 5.65, -.45], ['#ffe2ba', 59, 5.25, 5.65, 3.3],
  ]) {
    const light = new THREE.PointLight(color, intensity, 20, 1.8);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const palette = {
    floor: surface('#405260'), wall: surface('#3d5366'), beam: surface('#526f7b', { metalness: .25 }),
    dark: surface('#233442'), silver: surface('#cbded8', { metalness: .24, emissive: '#70ffde', emissiveIntensity: 0 }),
    amber: surface('#d98c50', { emissive: '#e07936', emissiveIntensity: .22 }),
    rail: lit('#6cb6ac'), light: lit('#c3f1e9'),
  };
  const board = buildHangar(scene, palette);
  dressHangar(scene, palette, platform);
  const paintLeaderboard = buildLeaderboard(scene);
  const racks = Array.from({ length: PAGE_SIZE }, () => rocket(scene, palette));
  let moving = rocket(scene, palette);
  const sparks = sparkField(scene, 224);
  const beacon = mesh(scene, torus, new THREE.MeshBasicMaterial({ color: '#e99164' }), ...platform, 2.4, 1, 2.4);
  const flame = mesh(scene, cone, new THREE.MeshBasicMaterial({ color: '#ffb573', toneMapped: false }), 0, 0, 0, .42, .92, .42);
  flame.rotation.z = Math.PI;
  flame.visible = false;
  const ambient = createAmbient({ scene, seed: 218, minimum: 4, actors: [
    { uniform: true, scale: 1.45, loop: [{ at: [-8.59, 0, -.8], yaw: -2.7, action: 'operate' }] },
    { uniform: true, scale: 1.43, loop: [{ path: [[5.41, 0, -1.9], [5.34, 0, 1.3]] },
      { at: [5.34, 0, 1.3], yaw: -1.4, action: 'inspect' }, { path: [[5.34, 0, 1.3], [5.41, 0, -1.9]] }] },
    { scale: 1.35, loop: [{ at: [-2.95, .2, 4.83], yaw: -2.7, action: 'inspect' }] },
    { scale: 1.34, loop: [{ at: [3.22, .51, 6.73], yaw: -2.5, action: 'inspect' }] },
    { scale: 1.33, loop: [{ path: [[2.55, .2, 4.75], [5.57, .2, 4.75]] },
      { at: [5.57, .2, 4.75], yaw: -2.42, action: 'inspect' }, { path: [[5.57, .2, 4.75], [2.55, .2, 4.75]] }] },
  ] });
  const canvas = engine.renderer.domElement;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const jobs = [];
  let state = launchpadInitial, quiet = true, suspended = true, clock = 0, startedAt = 0, puffAt = 0, launched = 0, lastAnimated;
  let hover;
  const all = [moving, ...racks];

  function assign(item, event) {
    if (item.event?.address !== event?.address) item.positioned = false;
    item.event = event;
    item.root.visible = Boolean(event);
    if (event) {
      const { title, address } = plateLabel(runtime.names, event.address, plateText());
      item.plate.paint(title, address);
    }
  }

  function repaint() {
    const now = Date.now();
    const score = launchpadSummary(state, now);
    paintLeaderboard(t('launchpadBoard'), t('launchpadEmpty'), score.ranked.slice(0, PAGE_SIZE)
      .map(({ address }) => {
        const label = plateLabel(runtime.names, address, plateText());
        return { name: label.title, symbol: label.address };
      }));
    quiet = score.lastLaunch == null || now - score.lastLaunch > 600_000;
    const page = Math.min(runtime.page, Math.max(0, Math.ceil(score.ranked.length / PAGE_SIZE) - 1));
    const pending = new Set(jobs.map(event => event.address));
    if (moving.event) pending.add(moving.event.address);
    const rows = new Map(score.ranked.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
      .filter(row => !pending.has(row.address)).map(row => [row.address, row]));
    // 榜单重排时只填空槽，同一枚可见火箭保留原物件和选中高亮。
    for (const item of racks) {
      const row = rows.get(item.event?.address);
      assign(item, row);
      if (row) rows.delete(row.address);
    }
    const available = rows.values();
    for (const [index, item] of racks.entries()) {
      if (!item.event) assign(item, available.next().value);
      if (!item.event) continue;
      item.root.position.set(slotX(index), item.positioned ? item.root.position.y : item.event.handoffs ? hoverY : rackY, -3.88);
      item.lift = item.positioned ? item.lift : Number(Boolean(item.event.handoffs));
      item.positioned = true;
    }
    if (moving.event) assign(moving, moving.event);
    board.paint(t(moving.event ? 'launchpadIgnition' : quiet ? 'launchpadQuiet' : 'launchpadMonitor'));
  }

  function animateLaunch() {
    if (!moving.event && jobs.length) {
      assign(moving, jobs.shift());
      moving.root.position.set(...platform);
      startedAt = puffAt = clock;
      lastAnimated = moving.event.address;
      launched++;
      repaint();
    }
    if (!moving.event) return;
    const age = clock - startedAt;
    const rise = THREE.MathUtils.smoothstep(age, .47, 2.62);
    const [x, y, z] = platform;
    moving.root.position.set(x + 1.35 * rise, y + (reduced?.matches ? 0 : 5.5 * rise), z - 1.35 * rise);
    if (age < .9) markTransaction(moving.event, moving.root.position, 32, 1.88);
    moving.finish.color.copy(hotHull);
    moving.finish.emissiveIntensity = .33 + .38 * rise;
    moving.glow.visible = true;
    flame.position.copy(moving.root.position).y -= .21;
    flame.scale.y = .63 + rise * .85 + .2 * Math.sin(clock * 47);
    flame.visible = !reduced?.matches && age > .3 && age < 2.62;
    if (flame.visible && clock >= puffAt) {
      puffAt = clock + .052;
      for (let i = 0; i < 6; i++) sparks.emit(moving.root.position.toArray(),
        [.85 * Math.sin(i * 2 + clock), -1.2 - i * .12, .85 * Math.cos(i * 2 + clock)], i % 2 ? '#ffab60' : '#ffeb99', clock);
    }
    if (age >= 2.72) {
      flame.visible = false;
      const slot = racks.findIndex(item => !item.event);
      if (slot >= 0) {
        // 已选中的发射火箭入架后仍使用同一根节点。
        const rocketInFlight = moving;
        moving = racks[slot];
        racks[slot] = rocketInFlight;
      } else assign(moving, null);
      repaint();
    }
  }

  function resolve(hit) {
    const item = all.find(({ root }) => root === hit.object.parent || root === hit.object.parent?.parent);
    return item && pickTarget(hit, item.event, item.root);
  }

  function rocketPoint(item) {
    if (!item?.root.visible || !canvas) return null;
    // 把拾取点放在名称牌上，避开火箭锥尖和支架。
    return pickPoint(item.plate.face, camera, canvas);
  }

  return {
    scene, camera, ambient,
    grade: { ...VENUE_GRADE, exposure: 1.15, bloom: [.31, .47, .86], vig: .28 },
    interaction: { targets: () => all.map(item => item.root), resolve, onHover: target => { hover = target; },
      onSelect: target => showDetail(target.value) },
    apply(actions, next) {
      state = next;
      if (!suspended) for (const action of actions) if (action.animate) jobs.push(action);
      repaint();
    },
    repaint,
    localize: repaint,
    resume() { suspended = false; repaint(); },
    suspend() {
      suspended = true;
      jobs.length = 0;
      assign(moving, null);
      flame.visible = false;
      repaint();
    },
    update(dt) {
      if (suspended) return;
      clock += dt;
      animateLaunch();
      for (const [i, item] of racks.entries()) {
        if (!item.event) continue;
        item.lift = THREE.MathUtils.damp(item.lift, Number(Boolean(item.event.handoffs)), 2.6, dt);
        const float = reduced?.matches ? 0 : .096 * Math.sin(clock * 2 + i);
        item.root.position.y = THREE.MathUtils.lerp(rackY, hoverY + float, item.lift);
        item.finish.color.lerpColors(coldHull, hotHull, item.lift);
        item.finish.emissiveIntensity = .68 * item.lift;
        item.glow.visible = item.lift > .08;
      }
      beacon.material.color.setRGB(.76 + .23 * Math.sin(clock * 2.7), .4 + .14 * Math.sin(clock * 2.7), .23);
      sparks.update(clock * 1000);
    },
    stats: () => ({ launching: Boolean(moving.event), flightHeight: moving.event ? moving.root.position.y : 0, launched, quiet: quiet && !moving.event, hovering: !!hover,
      pickPoint: rocketPoint(moving.event ? moving : racks.find(item => item.event?.address === lastAnimated) ?? racks.find(item => item.event)),
      rockets: racks.filter(item => item.event).length, sparks: sparks.total,
    }),
    dispose() {
      // 火箭与发射盘共用几何，随整个室内一起释放。
      disposeMarket(scene, [palette.silver]);
    },
  };
}
