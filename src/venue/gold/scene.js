import { pickTarget } from '../interact.js';
import { goldRow } from './hud.js';
import { createAmbient, walk, work } from '../ambient.js';
import { t } from '../../world/i18n-city.js';
import { bake } from '../../world/kit.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bus } from '../../bus.js';
import { batch, cube, disposeMarket, hash, instance, lit, mesh, sign, sparkField, surface } from '../market-scene.js';
import { canvasTexture, createGlow, createWorker, VENUE_GRADE } from '../scene-kit.js';
import { furnishGalleryHall } from '../gallery-hall.js';
import { createGoldBoard } from './board.js';
import { addGoldProps, addStoneFloor } from './props.js';
import { goldSummary } from './rules.js';
import { createGoldScale } from './scale.js';

function oak() {
  const { texture } = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#503023';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 360; i++) {
      ctx.strokeStyle = i % 3 ? '#5b3829' : '#3c211a';
      ctx.globalAlpha = .14 + (i % 9) * .033;
      const y = i * 7 % h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(190, y + 10 * Math.sin(i), 330, y - 10 * Math.cos(i), w, y);
      ctx.stroke();
    }
  });
  texture.anisotropy = 4;
  return surface('#ab8571', { map: texture, roughness: .48 });
}

function room(scene, wood, brass) {
  const plaster = surface('#5e473c', { emissive: '#473023', emissiveIntensity: .22 });
  addStoneFloor(scene);
  mesh(scene, cube, plaster, 0, 4.25, -6.3, 26, 8.5, .35);
  const panels = batch(scene, cube, wood, 24);
  const trim = batch(scene, cube, brass, 100);
  let trimIndex = 0;
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 2.04;
    instance(panels, i, x, 1.5, -6.02, 1.98, 2.94, .26);
    instance(panels, i + 12, x, 7.68, -6.02, 1.97, 1.24, .26);
    for (const y of [.25, 2.74, 7.15, 8.18]) instance(trim, trimIndex++, x, y, -5.87, 1.73, .026, .04);
    for (const side of [-1, 1]) {
      instance(trim, trimIndex++, x + side * .865, 1.5, -5.87, .026, 2.5, .04);
      instance(trim, trimIndex++, x + side * .865, 7.665, -5.87, .026, 1.06, .04);
    }
  }
  mesh(scene, cube, wood, 0, 3.04, -5.97, 25.5, .19, .42);
  mesh(scene, cube, brass, 0, 3.14, -5.72, 25.5, .037, .04);
  furnishGalleryHall(scene, { width: 27.6, back: -6.52, front: 25.2, height: 16.6, gallery: 8.22,
    trim: brass, walls: plaster, wood, warm: lit('#e5af70'), lampZ: [-1.9, 6.7] });
  const carpet = surface('#581e29', { roughness: .9, emissive: '#922f37', emissiveIntensity: .21 });
  const braid = surface('#b07d49', { roughness: .79, emissive: '#a35c3b', emissiveIntensity: .24 });
  mesh(scene, cube, carpet, 0, .012, 9.25, 4.87, .036, 29.7);
  for (const side of [-1, 1]) {
    mesh(scene, cube, braid, side * 2.30, .035, 9.25, .045, .012, 29.3);
    mesh(scene, cube, braid, side * 2.19, .035, 9.25, .024, .012, 29.3);
  }
}

function counter(scene, x, z, width, wood, brass, velvet, glass) {
  mesh(scene, cube, wood, x, .63, z, width, 1.2, 1.73);
  mesh(scene, cube, brass, x, .16, z, width + .1, .08, 1.79);
  mesh(scene, cube, brass, x, 1.26, z, width + .12, .086, 1.86);
  mesh(scene, cube, velvet, x, 1.32, z, width - .16, .065, 1.55);
  mesh(scene, cube, wood, x, .72, z + .88, width - .36, .79, .06);
  if (!glass) return;
  mesh(scene, cube, glass, x, 1.82, z + .88, width, 1.03, .024);
  mesh(scene, cube, glass, x, 2.34, z, width, .023, 1.77);
  for (const side of [-1, 1]) {
    mesh(scene, cube, glass, x + side * width / 2, 1.82, z, .025, 1.04, 1.78);
    mesh(scene, cube, brass, x + side * width / 2, 1.82, z + .891, .045, 1.05, .046);
    mesh(scene, cube, brass, x + side * width / 2, 2.34, z, .045, .04, 1.82);
  }
  mesh(scene, cube, brass, x, 2.35, z + .896, width, .045, .045);
}

function clock(scene, brass) {
  const plate = new THREE.CircleGeometry(.64, 48);
  mesh(scene, plate, brass, -6.9, 6.06, -5.58, 1.12, 1.12);
  const face = canvasTexture(256, 256);
  mesh(scene, plate, new THREE.MeshBasicMaterial({ map: face.texture }), -6.9, 6.06, -5.55);
  let minute;
  return () => {
    const time = new Date();
    if (minute === time.getMinutes()) return;
    minute = time.getMinutes();
    face.redraw((ctx, w) => {
      ctx.fillStyle = '#eddaa7';
      ctx.fillRect(0, 0, w, w);
      ctx.strokeStyle = '#4f3520';
      ctx.translate(w / 2, w / 2);
      for (let i = 0; i < 12; i++) {
        const angle = Math.PI * i / 6;
        ctx.beginPath();
        ctx.lineWidth = i % 3 ? 2 : 6;
        ctx.moveTo(Math.sin(angle) * 103, Math.cos(angle) * 103);
        ctx.lineTo(Math.sin(angle) * 116, Math.cos(angle) * 116);
        ctx.stroke();
      }
      for (const [part, length, width] of [[(time.getHours() + minute / 60) / 12, 55, 8], [minute / 60, 92, 4]]) {
        ctx.beginPath();
        ctx.lineWidth = width;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.sin(part * Math.PI * 2) * length, -Math.cos(part * Math.PI * 2) * length);
        ctx.stroke();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    });
  };
}

export function createInterior({ markTransaction, engine, showDetail }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2e211a');
  const camera = new THREE.PerspectiveCamera(44, 1, .1, 72);
  camera.position.set(.15, 6.85, 24.6);
  camera.lookAt(0, 6.7, -.9);
  const wood = oak(), brass = surface('#b38544', { metalness: .74, roughness: .31 });
  const velvet = surface('#531c25', { roughness: .98 }), redInset = surface('#211719');
  const gold = surface('#efb841', { metalness: .86, roughness: .23 });
  const black = surface('#191719', { metalness: .44, roughness: .44 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#d9ecdf', metalness: .38, roughness: .12,
    opacity: .22, transparent: true, depthWrite: false, side: THREE.FrontSide });
  const barGeo = new RoundedBoxGeometry(.95, .15, .51, 1, .055);
  room(scene, wood, brass);
  scene.add(new THREE.HemisphereLight('#fff0d3', '#a26a59', 1.55));
  const fill = new THREE.DirectionalLight('#ffe6bc', 1.65);
  fill.position.set(2, 7, 5);
  scene.add(fill);
  // 射灯藏在木格顶里，只在两侧玻璃柜与价牌上留下光斑和高光。
  for (const [x, z, targetY, targetZ, intensity, angle] of [
    [-7.7, 4.3, 1.45, 1.8, 205, .32], [7.7, 4.3, 1.45, 1.8, 205, .32],
    [0, -2.6, 5.15, -5.55, 115, .57],
  ]) {
    const light = new THREE.SpotLight('#ffd8a0', intensity, 17, angle, .8);
    light.position.set(x, 8, z);
    light.target.position.set(x, targetY, targetZ);
    scene.add(light, light.target);
  }

  let environment;
  if (engine.renderer) {
    const pmrem = new THREE.PMREMGenerator(engine.renderer);
    environment = pmrem.fromScene(scene, .034, .1, 60, { size: 64, position: new THREE.Vector3(0, 2.35, 1.2) });
    pmrem.dispose();
    scene.environment = environment.texture;
    scene.environmentIntensity = .83;
  }

  const board = createGoldBoard(scene, brass, wood);
  const updateClock = clock(scene, brass);
  const sideCases = new THREE.Group();
  scene.add(sideCases);
  const displayedBars = batch(scene, new THREE.CylinderGeometry(.32, .38, .13, 4).rotateY(Math.PI / 4), gold, 216);
  const lamp = lit('#ecb573');
  const caseLights = batch(scene, cube, lamp, 6);
  for (const x of [-8.25, 8.25]) for (const z of [6.9, 12.15, 17.4]) {
    counter(sideCases, x, z, 5.35, wood, brass, velvet, glass);
    instance(caseLights, caseLights.count, x, 2.315, z + .82, 5.2, .028, .045);
    for (let i = 0; i < 36; i++) {
      instance(displayedBars, displayedBars.count, x + (i % 9 - 4) * .48, 1.42 + (i % 3) * .021,
        z + (Math.floor(i / 9) - 1.5) * .37, 1, 1, .72, i % 5 ? '#ffdc93' : '#daa75f', -.12);
    }
  }
  bake(sideCases);
  for (const x of [-7.7, 7.7]) counter(scene, x, 1.9, 4.75, wood, brass, velvet, glass);
  const tradeCounter = new THREE.Group();
  tradeCounter.position.z = 1.7;
  scene.add(tradeCounter);
  counter(tradeCounter, 0, 0, 5.6, wood, brass, velvet);
  addGoldProps(scene, { brass, velvet, black });
  const scale = createGoldScale(scene, brass, barGeo, gold);
  const ingots = batch(scene, barGeo, gold, 400);
  for (let i = 0; i < 396; i++) {
    const local = i % 198, x = i < 198 ? -7.7 : 7.7;
    instance(ingots, i, x + (local % 11 - 5) * .373, 1.405 + Math.floor(local / 66) * .108,
      1.9 + (Math.floor(local / 11) % 6 - 2.5) * .246, .375, .59, .41, i % 4 ? '#fff2bd' : '#ba822b');
  }

  const safe = new THREE.Group();
  safe.position.set(-5.55, 0, -3.57);
  scene.add(safe);
  mesh(safe, cube, black, 0, 1.64, 0, 3.2, 3.2, 1.48);
  mesh(safe, cube, brass, 0, 1.7, .757, 2.92, 2.94, .09);
  mesh(safe, cube, redInset, 0, 1.72, .81, 2.71, 2.72, .08);
  for (const y of [.72, 1.42, 2.12, 2.82]) mesh(safe, cube, brass, 0, y, 1.02, 2.62, .057, .38);
  const stock = batch(safe, barGeo, gold, 54);
  for (let i = 0; i < 18; i++) instance(stock, i, (i % 6 - 2.5) * .386, .75 + Math.floor(i / 6) * .7, .995, .36, .68, .54);
  const door = mesh(safe, cube, black, -2.09, 1.72, 1.6, 1.4, 2.92, .19);
  door.rotation.y = -.84;
  const wheel = mesh(safe, new THREE.TorusGeometry(.29, .043, 14, 48), brass, -2.1, 1.75, 1.73);
  wheel.rotation.y = -.84;
  const movingBar = mesh(scene, barGeo, gold, 0, 0, 0, 1, .88, 1);
  movingBar.visible = false;

  const furnace = new THREE.Group();
  const furnaceX = 4.88;
  furnace.position.set(furnaceX, 0, -3.33);
  scene.add(furnace);
  mesh(furnace, cube, black, 0, 1.02, 0, 3.1, 2.03, 1.5);
  mesh(furnace, cube, brass, 0, 1.46, .8, 2.54, .99, .17);
  mesh(furnace, cube, redInset, 0, 1.46, .9, 2.22, .75, .066);
  mesh(furnace, new THREE.CylinderGeometry(.31, .42, 2.7, 30), black, .57, 3.22, -.16);
  mesh(furnace, new THREE.SphereGeometry(1, 46, 30, 0, Math.PI * 2, 0, Math.PI / 2), black, 0, 2.04, 0, 1.56, .77, .8);
  const glow = createGlow('#ff6e20', { size: 4.5, opacity: .27 });
  glow.position.set(furnaceX, 1.6, -2.23);
  scene.add(glow);
  const fire = mesh(furnace, new THREE.SphereGeometry(1, 24, 14), lit('#ff892e'), 0, 1.4, 1, .9, .16, .13);
  const sparks = sparkField(scene, 256);
  const tray = mesh(scene, cube, brass, 0, 1.47, 1.25, 1.15, .074, .6);
  tray.visible = false;
  const title = sign(scene, 4.85, .59, 0, .65, 2.62, { fill: '#2e1a14', ink: '#fbd78d', size: 96 });
  title.paint(() => t('citySignGold'));

  const ambient = createAmbient({ scene, seed: 591, baseline: 8, minimum: 3,
    recent: () => recent,
    actors: [
      { scale: 1.11, pose: () => {
        const reach = scale.reach(now);
        return { at: [-.19, .02, .28], yaw: -Math.PI / 2, action: reach ? 'wait' : 'wipe', reach };
      } },
      ...[-1, 1].map(side => ({ scale: 1.11, loop: [
        walk([side * 5.05, .02, 5.2], [side * 6.05, .02, 3.25]),
        work('wait', [side * 6.05, .02, 3.25], Math.PI / 2, [1.5, 2.7]),
        walk([side * 6.05, .02, 3.25], [side * 5.45, .02, 4.4], [side * 5.05, .02, 5.2]),
      ] })),
    ],
  });
  let recent = [], latestTrade;
  let customers = [], appearance = [];
  function dress(action) {
    const entries = [action.from, action.to];
    if (appearance.every((address, i) => address === entries[i]) && customers.length) return;
    for (const person of customers) disposeMarket(person.root);
    customers.forEach(person => person.root.removeFromParent());
    appearance = entries;
    customers = entries.map((address, i) => {
      const seed = hash(address), palette = ['#642d37', '#496878', '#836746', '#385d52', '#674970', '#a07555'];
      const person = createWorker({ seed, casual: true, hairStyle: (seed >>> 9) % 4,
        clothing: palette[seed % palette.length], helmet: '#363026' });
      person.root.position.set(i ? 3.20 : -3.20, .01, 1.92);
      person.root.scale.setScalar(1.13);
      person.root.rotation.y = i ? Math.PI : 0;
      scene.add(person.root);
      return person;
    });
  }

  const queue = [];
  let animation, stockIndex = 18, now = performance.now(), lastSpark = 0;
  function start(action) {
    animation = { action, start: now, progress: 0 };
    if (action.type === 'mint') {
      const index = (stockIndex - 18) % 36;
      animation.shelf = { index, x: (index % 6 - 2.5) * .386, y: .865 + Math.floor(index / 6) % 3 * .7 + Math.floor(index / 18) * .12 };
    }
    if (action.type === 'transfer') dress(action);
    bus.emit('market:sound', { place: 'gold', kind: action.type === 'burn' ? 'furnace' : 'metal' });
  }

  function updateAnimation() {
    if (!animation && queue.length) start(queue.shift());
    const kind = animation?.action.type;
    const p = animation ? Math.min(1, (now - animation.start) / 2300) : 0;
    if (animation) animation.progress = p;
    movingBar.visible = Boolean(animation);
    tray.visible = kind === 'transfer';
    customers.forEach(person => { person.root.visible = tray.visible; });
    glow.material.opacity = kind === 'burn' ? .65 + .24 * Math.sin(now * .032) : .19;
    fire.scale.set(.7 + .28 * Math.sin(now * .024), kind === 'burn' ? .24 + .13 * Math.sin(now * .039) : .106, .13);
    if (!animation) return;
    const ease = p * p * (3 - 2 * p);
    movingBar.scale.setScalar(kind === 'burn' ? 1.1 * (1 - Math.max(0, p - .66) / .35) : 1.1);
    if (kind === 'mint') {
      const { x, y } = animation.shelf;
      movingBar.position.set(THREE.MathUtils.lerp(-3.48, safe.position.x + x, ease),
        THREE.MathUtils.lerp(1.9, y, ease) + Math.sin(p * Math.PI) * 2, -1.65 - ease * .925);
      movingBar.scale.setScalar(THREE.MathUtils.lerp(1.1, .43, ease));
      movingBar.rotation.set(.1, ease * .85, 0);
    } else if (kind === 'burn') {
      movingBar.position.set(THREE.MathUtils.lerp(3.22, furnaceX, ease), 1.41 + Math.sin(p * Math.PI) * 1.18, -.65 - ease * 1.72);
      movingBar.rotation.set(p * .87, p * 2.1, 0);
      if (now - lastSpark > 35 && p > .34) {
        lastSpark = now;
        for (let i = 0; i < 9; i++) sparks.emit([furnaceX + Math.sin(i * 12) * .48, 1.51, -2.25],
          [Math.sin(i * 2 + now) * 1.5, 1.5 + i * .21, Math.cos(i) * .55], i % 2 ? '#ff722a' : '#ffd483', now / 1000);
      }
    } else {
      tray.position.set(THREE.MathUtils.lerp(-2.45, 2.45, ease), 1.49 + .43 * Math.sin(p * Math.PI), 2.17);
      movingBar.position.copy(tray.position).y += .08;
      movingBar.rotation.set(0, .13, 0);
      customers.forEach((person, i) => person.reach(Math.sin(p * Math.PI) * .75 + (i ? ease : 1 - ease) * .24, 1));
    }
    if (kind === 'transfer') {
      for (const { root } of customers) markTransaction(animation.action, root.position, 82, 1.4);
    } else markTransaction(animation.action, movingBar.position, 66);
    if (p === 1) {
      if (kind === 'mint') {
        const { index, x, y } = animation.shelf;
        instance(stock, 18 + index, x, y, .995, .37, .68, .54);
        stockIndex++;
      }
      animation = null;
    }
  }

  return {
    scene, camera, ambient, grade: { ...VENUE_GRADE, exposure: 1.06, vig: .68 },
    interaction: {
      targets: () => latestTrade ? [tradeCounter] : [],
      resolve: hit => pickTarget(hit, latestTrade, tradeCounter, 'counter'),
      onSelect: ({ value }) => showDetail(goldRow(value)),
    },
    apply(actions, state, { active }) {
      recent = state.recent;
      latestTrade = state.latest;
      const at = performance.now();
      if (board.set(goldSummary(state), at, active && actions.some(action => action.type === 'price' && action.animate !== false))) {
        bus.emit('market:sound', { place: 'gold', kind: 'flip' });
      }
      for (const action of actions) scale.apply(action, active, at);
      if (active) queue.push(...actions.filter(action => action.type !== 'price' && action.animate !== false));
    },
    update(dt, time) {
      now = time;
      board.update(now);
      updateClock();
      customers.forEach(person => person.update(dt, time / 1000, 0));
      updateAnimation();
      scale.update(now);
      sparks.update(now);
      camera.position.x = .15 + Math.sin(time * .00041) * .25;
      camera.lookAt(0, 6.7, -.9);
    },
    localize: board.localize,
    suspend() { animation = null; queue.length = 0; scale.suspend(); },
    stats: () => ({ priceBoard: board.display, animation: animation && { kind: animation.action.type, progress: animation.progress },
      queued: queue.length, stacked: stockIndex - 18, sparks: sparks.total, scale: scale.stats() }),
    dispose() { scene.environment = null; environment?.dispose(); disposeMarket(scene, [barGeo]); },
  };
}
