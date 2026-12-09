import { pickPoint, pickTarget } from '../interact.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { rng } from '../../render/textures.js';
import { t } from '../../world/i18n-city.js';
import { bake } from '../../world/kit.js';
import { createAmbient, patrol, work } from '../ambient.js';
import { cube, disposeMarket, hash, lit, mesh, sign, surface } from '../market-scene.js';
import { canvasTexture, VENUE_GRADE } from '../scene-kit.js';
import { lendingApr, lendingDeposit, lendingLabel, lendingPercent, lendingQuote } from './hud.js';
import { dressLendingHall } from './props.js';
import { marketSupply, rankedMarkets, tankHeight, utilization } from './rules.js';

const WINDOWS = [-8, 0, 8];
const MAX_QUEUE = 6;
const GRADE = { ...VENUE_GRADE, exposure: 1.03, bloom: [.23, .40, .98], vig: .36 };
const COLORS = ['#ba9a61', '#6da49d', '#8a91bc', '#ba8069', '#7c9e73'];
const TANK_BASE = .73;
const { clamp, lerp, smoothstep } = THREE.MathUtils;

function marble() {
  return canvasTexture(1024, 768, (ctx, width, height) => {
    const random = rng(328);
    ctx.fillStyle = '#1c2426';
    ctx.fillRect(0, 0, width, height);
    for (let x = 0; x < width; x += 85) for (let y = 0; y < height; y += 96) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 1, y + 1, 83, 94);
      ctx.clip();
      const shade = ((x / 85 + y / 96) % 2 ? 81 : 100) + 13 * random();
      ctx.fillStyle = 'rgb(' + shade + ',' + (shade + 3) + ',' + shade + ')';
      ctx.fillRect(x, y, 85, 96);
      const direction = random() < .5 ? 1 : -1;
      for (let i = 0; i < 9; i++) {
        const offset = x + random() * 117 - 22, height = y + random() * 36 - 28;
        ctx.strokeStyle = i % 3 === 0 ? '#d8d4bc2f' : '#273c3a36';
        ctx.lineWidth = .55 + random() * 1.4;
        ctx.beginPath();
        ctx.moveTo(offset, height);
        ctx.bezierCurveTo(offset + direction * (24 + random() * 38), height + 46,
          offset - direction * (10 + random() * 45), height + 84, offset + direction * (26 + random() * 47), height + 130);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const x of [265, 512, 759]) {
      ctx.save();
      ctx.translate(x, 205);
      ctx.scale(118, 244);
      const reflection = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      reflection.addColorStop(0, '#fbd09c65');
      reflection.addColorStop(1, '#fbd09c00');
      ctx.fillStyle = reflection;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    for (const inset of [47, 56]) {
      ctx.strokeStyle = inset === 47 ? '#382f29' : '#c1a879';
      ctx.lineWidth = inset === 47 ? 11 : 2;
      ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    }
    for (let x = 149; x <= width - 149; x += 121) for (const y of [47, height - 47]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#aa936e';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
  }).texture;
}

function hall(scene) {
  const bronze = surface('#827350', { roughness: .38, metalness: .44 });
  const stone = surface('#8b8476', { roughness: .65 });
  const walls = surface('#253635', { roughness: .8 });
  const timber = surface('#42322b', { roughness: .68 });
  const dark = surface('#202b2b');
  const warm = lit('#f4c685');
  const teal = lit('#71968a');
  const staticSet = new THREE.Group();
  scene.add(staticSet);
  const place = (material, ...args) => mesh(staticSet, cube, material, ...args);
  const floor = mesh(staticSet, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: marble() }),
    0, -.02, 2.8, 34, 24);
  floor.rotation.x = -Math.PI / 2;
  place(walls, 0, 4.6, -7.8, 32, 9.2, .36);
  place(dark, 0, .28, -7.55, 32, .56, .38);
  place(dark, 0, 8.96, 8.1, 32, .36, 32);
  for (const x of [-15.4, -11.95, -4, 4, 11.95, 15.4]) {
    place(timber, x, 8.66, 7.5, .41, .39, 30.6);
    place(bronze, x, 8.44, 7.5, .22, .059, 30.6);
  }
  for (const z of [2.4, 8.15, 13.9]) {
    place(timber, 0, 8.65, z, 31.85, .42, .46);
    place(warm, 0, 8.42, z, 21.1, .046, .08);
  }
  place(bronze, 0, 7.87, -7.42, 31.9, .18, .53);
  place(warm, 0, 7.72, -7.15, 31.8, .049, .071);

  for (const x of [-15.45, -12, -4, 4, 12, 15.45]) {
    place(stone, x, 4.15, -6.94, .36, 8.3, .65);
    place(bronze, x, 7.76, -6.94, .55, .28, .78);
    place(dark, x, .25, -6.89, .64, .50, .80);
  }
  for (const side of [-1, 1]) {
    place(walls, side * 15.9, 4.3, -2.5, .46, 8.6, 11);
    place(timber, side * 15.62, 1.62, -2.5, .14, 3.24, 10.8);
    place(bronze, side * 15.52, 3.25, -2.5, .11, .08, 10.7);
    for (const z of [-4.7, -1.5, 1.7]) {
      place(stone, side * 15.49, 4.5, z, .19, 6.8, .31);
      place(warm, side * 15.33, 4.62, z, .09, .66, .15);
    }
  }

  const cylinder = new THREE.CylinderGeometry(.26, .31, 1, 12);
  const base = new THREE.CylinderGeometry(.16, .23, 1, 10);
  const desks = WINDOWS.map((x, index) => {
    place(dark, x, 3.03, -7.48, 7.32, 5.35, .24);
    place(teal, x, .66, -7.28, 6.60, .03, .05);
    const desk = new THREE.Group();
    desk.position.set(x, .64, -2.08);
    desk.userData.counter = index;
    scene.add(desk);
    const front = (material, dx, y, z, ...size) => mesh(desk, cube, material, dx, y - .64, z + 2.08, ...size);
    front(timber, 0, .56, -2.08, 5.46, 1.12, 1.44);
    front(stone, 0, 1.18, -2.08, 5.62, .23, 1.6);
    front(bronze, 0, 1.04, -1.341, 5.26, .061, .047);
    front(dark, 0, .51, -1.338, 4.93, .52, .054);
    for (const dx of [-2.33, -.78, .78, 2.33]) front(bronze, dx, .52, -1.30, .045, .57, .056);
    front(dark, -1.93, 1.36, -2.08, .83, .13, .51);
    front(bronze, .99, 1.32, -1.99, .79, .055, .45);
    place(bronze, x, 8.43, -4.1, 5.98, .22, .35);
    for (const offset of [-1.9, 0, 1.9]) {
      mesh(staticSet, cylinder, bronze, x + offset, 8.23, -4.1, 1, .27);
      mesh(staticSet, cylinder, warm, x + offset, 8.08, -4.1, .73, .055, .73);
    }
    const spot = new THREE.SpotLight('#ffce95', 69, 23, .58, .75, 1.5);
    spot.position.set(x, 7.94, -3.9);
    spot.target.position.set(x - .46, .2, -5.2);
    scene.add(spot, spot.target);
    return desk;
  });
  for (const x of [-11, -5, -3, 3, 5, 11]) for (const z of [2, 4.9]) {
    mesh(staticSet, base, bronze, x, .05, z, 1, .10);
    place(bronze, x, .47, z, .066, .91, .066);
    place(timber, x, .80, z - 1.45, .074, .038, 2.9);
  }
  const originals = new Set();
  staticSet.traverse(({ geometry }) => { if (geometry && geometry !== cube) originals.add(geometry); });
  bake(staticSet);
  originals.forEach(geometry => geometry.dispose());
  return { bronze, stone, dark, warm, desks };
}

function createCounter(scene, x, index, materials) {
  const { bronze, stone, dark, warm } = materials;
  const place = (material, ...args) => mesh(scene, cube, material, ...args);
  const sx = x + 2.14, tx = x - .60;
  place(stone, tx, .47, -5.33, 3.54, .54, 1.24);
  place(bronze, tx, .70, -5.33, 3.68, .12, 1.29);
  const glass = place(new THREE.MeshPhysicalMaterial({
    color: '#a3d9cf', metalness: .04, roughness: .17, transparent: true, opacity: .22, depthWrite: false,
  }), tx, 2.5, -5.33, 3.42, 3.6, 1.11);
  glass.renderOrder = 2;
  const glint = new THREE.MeshBasicMaterial({ color: '#cef6e8', transparent: true, opacity: .24, depthWrite: false });
  const reflections = [-1.32, -1.18].map((offset, i) =>
    place(glint, tx + offset, 2.5, -4.77, i ? .027 : .060, 3.6, .016));
  const available = place(surface('#458d79', { emissive: '#2c8b73', emissiveIntensity: .22, roughness: .23 }),
    tx, TANK_BASE, -5.33, 3.22, .001, .92);
  const borrowed = place(surface('#bf8452', { emissive: '#d87e3e', emissiveIntensity: .21, roughness: .3 }),
    tx, TANK_BASE, -5.33, 3.22, .001, .92);
  const rim = place(bronze, tx, 4.23, -5.33, 3.53, .095, 1.17);
  const uprights = [-1, 1].map(side => place(bronze, tx + side * 1.74, 2.5, -4.78, .055, 3.6, .059));
  const line = place(lit('#ff6b56'), tx + 1.43, 3.57, -4.69, .64, .035, .05);
  const ruler = place(warm, tx + 1.67, 2.5, -4.70, .029, 3.6, .03);
  const ticks = Array.from({ length: 9 }, (_, i) => place(bronze, tx + 1.55, 1 + i * .4, -4.70, .18, .024, .029));

  place(dark, sx, .72, -4.85, 1.40, 1.44, .94);
  const door = place(surface('#6b7770', { metalness: .44, roughness: .37 }), sx, .75, -4.34, 1.18, 1.17, .16);
  place(bronze, sx - .51, .74, -4.22, .08, 1.06, .07);
  const wheel = mesh(scene, new THREE.TorusGeometry(.18, .031, 6, 16), bronze, sx + .05, .79, -4.23);
  place(door.material, sx + .05, .79, -4.19, .29, .045, .068);
  const alarm = place(lit('#482830'), sx + .40, 1.53, -4.51, .22, .18, .25);
  const title = sign(scene, 4.86, .62, x, 6.02, -7.08,
    { aspectCorrect: true, fill: '#192727', border: '#b28a58', ink: '#f3d6a4', size: 118 });
  const rate = sign(scene, 3.72, 1.18, tx, 4.9, -4.78,
    { aspectCorrect: true, fill: '#152625', border: '#6d9a89', ink: '#c9e8d6', size: 65 });
  const safe = sign(scene, 1.29, .25, sx, 1.23, -4.241,
    { aspectCorrect: true, fill: '#252d2a', border: '#968768', ink: '#f3d9ad', size: 106 });
  const packet = new THREE.Group();
  scene.add(packet);
  const wrapping = mesh(packet, cube, surface('#ddc188', { roughness: .47 }), 0, 0, 0, .43, .21, .34);
  mesh(packet, cube, bronze, .01, .012, 0, .081, .225, .349);
  packet.visible = false;
  return { index, x, sx, tx, glass, reflections, available, borrowed, rim, line, ruler, uprights, ticks,
    door, wheel, alarm, title, rate, safe, packet, wrapping, height: 1.3, queue: [], job: null, flashUntil: 0 };
}

function paintCounter(counter, market, largest) {
  const { params, status, accrual, price } = market ?? {};
  const ratio = utilization(status);
  const amount = market ? marketSupply(market) : 0;
  const height = status ? tankHeight(amount, largest) : 1.12;
  const drawn = status && amount > 0;
  const used = clamp(ratio ?? 0, 0, 1) * height;
  counter.height = height;
  const { glass, reflections, rim, uprights, ruler, ticks, line, borrowed, available, title, rate, safe, door } = counter;
  for (const piece of [glass, ...uprights, ruler]) {
    piece.position.y = TANK_BASE + height / 2;
    piece.scale.y = height;
  }
  reflections.forEach((reflection, i) => {
    reflection.position.y = TANK_BASE + height * (i ? .58 : .52);
    reflection.scale.y = height * (i ? .57 : .82);
  });
  rim.position.y = TANK_BASE + height;
  rate.face.position.y = rim.position.y + .72;
  ticks.forEach((tick, i) => { tick.position.y = TANK_BASE + height * i / (ticks.length - 1); });
  line.visible = params != null;
  line.position.y = TANK_BASE + height * Number(params?.lltv ?? 0n) / 1e18;
  borrowed.visible = Boolean(drawn && used > 0);
  borrowed.scale.y = used;
  borrowed.position.y = TANK_BASE + used / 2;
  available.visible = Boolean(drawn && height > used);
  available.scale.y = height - used;
  available.position.y = TANK_BASE + (height + used) / 2;
  const loan = lendingLabel(params?.loanToken), collateral = lendingLabel(params?.collateralToken);
  title.paint(t('lendingCounter', { n: counter.index + 1 }), params ? loan + ' / ' + collateral : '—');
  const rateLines = [ratio == null ? t(market ? 'lendingLoadingMarket' : 'lendingNoMarkets') :
    t('lendingUtilization') + '  ' + lendingPercent(ratio)];
  if (status && params?.loanToken) rateLines.push(t('lendingSupply') + '  ' + lendingDeposit(amount, loan));
  if (market) rateLines.push(t('lendingApr') + '  ·  ' + lendingApr(accrual?.rate));
  if (price != null) rateLines.push('1 ' + collateral + ' ≈ ' + lendingQuote(price, params.loanToken, price >= 1000 ? 0 : undefined));
  rate.paint(...rateLines);
  counter.rateY = rate.face.position.y;
  safe.paint(t('lendingVault'), collateral);
  door.material.color.set(params ? COLORS[hash(params.collateralToken) % COLORS.length] : '#52635e');
}

const moves = {
  lendingSupply: { target: 'tank', inward: true },
  lendingWithdraw: { target: 'tank', inward: false },
  lendingBorrow: { target: 'counter', inward: false },
  lendingRepay: { target: 'counter', inward: true },
  lendingSupplyCollateral: { target: 'safe', inward: true },
  lendingWithdrawCollateral: { target: 'safe', inward: false },
  lendingLiquidate: { target: 'safe', inward: false, alarm: true },
};

function pose(counter, clerk) {
  const { x, job } = counter;
  const handoff = job ? smoothstep(job.progress, .10, .28) * (1 - smoothstep(job.progress, .74, .99)) : 0;
  const side = job?.move.target === 'safe' ? 1.12 : 0;
  const clerkX = x + 1.05 + side * handoff;
  if (clerk) {
    const towardTank = job?.move.target === 'tank' && job.progress > .45;
    return { at: [clerkX, 0, -3.30], yaw: towardTank ? 2.27 : -Math.PI / 2,
      action: handoff > .65 ? 'operate' : 'wait', reach: handoff * .85 };
  }
  if (job?.move.alarm) {
    const approach = smoothstep(job.progress, .04, .30);
    const retreat = smoothstep(job.progress, .59, .97);
    return { at: [x + 1.05 + side * approach + retreat * .48, 0, lerp(1.46, -.65, approach) + retreat * 3.1],
      yaw: job.progress >= .59 ? -Math.PI / 2 : Math.PI / 2,
      action: retreat > 0 ? 'push' : approach < 1 ? 'walk' : 'operate', reach: approach * .62 };
  }
  return { at: [x + 1.05 + side * handoff, 0, lerp(1.46, -.65, handoff)], yaw: Math.PI / 2,
    action: handoff > .90 ? 'operate' : handoff > 0 ? 'walk' : 'wait',
    reach: handoff * .77 };
}

function animate(counter, now, reduced) {
  const { job, packet, alarm, rate, rateY, x, tx, sx, height, wrapping } = counter;
  rate.face.position.y = rateY + (reduced ? 0 : .12 * Math.sin(Math.PI * clamp((counter.flashUntil - now) / 620, 0, 1)));
  alarm.material.color.set(job?.move.alarm && (reduced || Math.floor(now / 145) % 2) ? '#ff5544' : '#482830');
  packet.visible = Boolean(job && !reduced && job.progress >= .23 && job.progress < .95);
  if (!packet.visible) return;
  const { move, progress } = job;
  const p = smoothstep(progress, .23, .90);
  const direction = move.inward ? p : 1 - p;
  const customer = [x + 1.05 + (move.target === 'safe' ? 1.12 : 0), 1.46, -.99];
  const clerk = [x + 1.05, 1.52, -2.99];
  const target = move.target === 'tank' ? [tx, TANK_BASE + height + .09, -4.90] :
    move.target === 'safe' ? [sx, 1.52, -4.05] : clerk;
  wrapping.material.color.set(move.target === 'safe' ? counter.door.material.color : '#ddc188');
  if (move.alarm) {
    // 先把箱子从保险柜交到拍卖员手中，再沿过道拖走。
    const transfer = smoothstep(progress, .23, .59);
    const [px, , pz] = pose(counter, false).at;
    const lowering = smoothstep(progress, .64, .79);
    packet.position.set(lerp(sx, px, transfer), lerp(1.54, .27, lowering), lerp(-4.05, pz - .40, transfer));
    packet.rotation.set(-.20 * lowering, 0, 0);
    return;
  }
  const lift = Math.sin(direction * Math.PI);
  packet.position.set(lerp(customer[0], target[0], direction), lerp(customer[1], target[1], direction) + lift * .46,
    lerp(customer[2], target[2], direction));
  packet.rotation.set(move.target === 'tank' && move.inward ? -lift * 1.2 : 0, lift * .32, 0);
}

export function createInterior({ engine, showDetail }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#24302e');
  // 将主体对准抽屉左侧的可用区域。
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 90);
  camera.position.set(8.2, 6.4, 25.8);
  camera.lookAt(5.55, 3.32, -3.45);
  scene.add(new THREE.HemisphereLight('#e3eee5', '#776354', 1.75));
  const fill = new THREE.DirectionalLight('#ffe6c8', 1.38);
  fill.position.set(-3, 8, 7);
  scene.add(fill);
  const materials = hall(scene);
  dressLendingHall(scene, materials, WINDOWS);
  sign(scene, 10.28, 1.05, 0, 7.10, -7.01,
    { aspectCorrect: true, fill: '#202e2d', border: '#b5915a', ink: '#ffe6b4', size: 145 }).paint(() => t('cityPlace_lending'));
  const counters = WINDOWS.map((x, index) => createCounter(scene, x, index, materials));
  for (const counter of counters) {
    counter.front = materials.desks[counter.index];
    for (const target of [counter.glass, counter.rate.face, counter.door]) target.userData.counter = counter.index;
  }
  // 每个柜台分别取背景与招牌、前台面、水箱和保险柜的包围角点。
  const focusPoints = WINDOWS.flatMap(center => [
    [[-3.66, 3.66], [.355, 6.33], [-7.60, -7.08]],
    [[-2.81, 2.81], [0, 1.425], [-2.88, -1.277]],
    [[-2.46, 2.84], [0, 5.61], [-5.98, -4.16]],
  ].flatMap(([xs, ys, zs]) => xs.flatMap(x =>
    ys.flatMap(y => zs.map(z => new THREE.Vector3(center + x, y, z))))));
  const projected = new THREE.Vector3();
  function focusBounds() {
    const canvas = engine.renderer?.domElement;
    if (!canvas) return null;
    const { left, width } = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    const xs = focusPoints.map(point => left + (projected.copy(point).project(camera).x + 1) * width / 2);
    return { left: Math.min(...xs), right: Math.max(...xs) };
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let markets = [], displayed = [], notice, started = 0;
  let idle = false;
  const actors = counters.flatMap(counter => [
    { pose: () => pose(counter, true),
      chooseAction: (action, clock) => idle && !counter.job ?
        ['sort', 'stamp'][(Math.floor(clock / 5) + counter.index) % 2] : action,
      appearance: { clothing: '#526d67', tie: '#b18d5b' }, scale: 1.08 },
    { pose: () => pose(counter, false), appearance: { clothing: COLORS[counter.index + 1] }, scale: 1.02 },
    { loop: [work('wait', [counter.x + .20, 0, 3.20], Math.PI / 2)], scale: .99 },
  ]);
  actors.push({ loop: patrol([-11.5, 0, 7.5], [-12.2, 0, 3.2], [-12, 0, .30]), phase: .68 },
    { loop: patrol([7.2, 0, 7.8], [4.03, 0, 9.45], [-3.6, 0, 9.45]), phase: .38 });
  const ambient = createAmbient({ scene, actors, seed: 836, minimum: actors.length, blockPicking: true });

  function localize() {
    if (notice) notice.textContent = t('lendingNotice');
    const largest = Math.max(0, ...displayed.map(marketSupply));
    counters.forEach((counter, i) => paintCounter(counter, displayed[i], largest));
  }

  return {
    scene, camera, grade: GRADE, ambient,
    interaction: {
      blockers: ambient.pickBlockers,
      targets: () => counters.flatMap(counter => displayed[counter.index]
        ? [counter.front, counter.glass, counter.rate.face, counter.door] : []),
      resolve(hit) {
        for (let object = hit.object; object; object = object.parent) {
          const index = object.userData.counter;
          if (index != null) return pickTarget(hit, displayed[index], object);
        }
      },
      onSelect: ({ value }) => showDetail({ marketId: value.id, key: value.id }),
    },
    setQuiet(value) { idle = value.idle; },
    apply(actions, state, { active } = {}) {
      markets = rankedMarkets(state);
      displayed = markets.slice(0, counters.length);
      counters.forEach((counter, i) => {
        if (counter.id !== displayed[i]?.id) {
          counter.id = displayed[i]?.id;
          counter.job = null;
          counter.queue.length = 0;
          counter.flashUntil = 0;
        }
      });
      localize();
      if (!active) return;
      for (const event of actions) {
        if (event.animate === false) continue;
        const counter = counters.find(item => item.id === event.market);
        if (!counter) continue;
        if (event.kind === 'lendingAccrueInterest') counter.flashUntil = performance.now() + 620;
        else if (counter.queue.length < MAX_QUEUE) counter.queue.push(event.kind);
      }
    },
    update(_dt, now) {
      for (const counter of counters) {
        if (counter.job?.progress >= 1) counter.job = null;
        if (!counter.job && counter.queue.length) {
          const kind = counter.queue.shift(), move = moves[kind];
          counter.job = { kind, move, start: now, progress: 0 };
          started++;
          bus.emit('market:sound', { place: 'lending', kind: move.alarm ? 'lendingAlarm' : 'lendingCash' });
        }
        if (counter.job) counter.job.progress = clamp((now - counter.job.start) / 2600, 0, 1);
        animate(counter, now, reduced.matches);
        const wave = idle && !reduced.matches ? Math.sin(now / 1400 + counter.index) : 0;
        const { available, borrowed, reflections, height } = counter;
        const surface = available.visible ? available : borrowed;
        // 让水面在原水位附近轻摆，保留水量及比例读数。
        available.rotation.z = available.visible ? wave * .012 : 0;
        borrowed.rotation.z = surface === borrowed && borrowed.visible ? wave * .012 : 0;
        reflections[0].position.y = TANK_BASE + height * .52 + wave * .045;
        reflections[1].position.y = TANK_BASE + height * .58 - wave * .031;
      }
    },
    mountHud(overlay) {
      notice = overlay.ownerDocument.createElement('p');
      notice.className = 'lending-notice';
      overlay.append(notice);
      localize();
    },
    localize,
    suspend() {
      for (const counter of counters) {
        counter.queue.length = 0;
        counter.job = null;
        counter.flashUntil = 0;
        counter.packet.visible = false;
      }
    },
    // 用柜台上方的利率牌定位可点区域，柜台正面可能被排队人物挡住。
    stats: () => ({ pickPoint: displayed.length && pickPoint(counters[Math.min(1, displayed.length - 1)].rate.face, camera, engine.renderer.domElement),
      focusBounds: focusBounds(),
      counters: displayed.length, markets: Object.fromEntries(markets.map(({ id, status }) => [id, utilization(status)])),
      queued: counters.reduce((sum, counter) => sum + counter.queue.length, 0),
      activeKinds: counters.flatMap(counter => counter.job ? [counter.job.kind] : []),
      visiblePackets: counters.filter(counter => counter.packet.visible).length, started,
    }),
    dispose() { disposeMarket(scene); },
  };
}
