import * as THREE from 'three';
import { getRenderQuality } from '../../render/engine.js';
import { batch, cube, disposeMarket, instance, lit, mesh, surface } from '../../venue/market-scene.js';
import { canvasTexture } from '../../venue/scene-kit.js';
import { BAG_LIP, BAG_Z, CURRENCIES, bagX, buildSortingStation } from '../../venue/post/station.js';
import { makeLetter } from '../../venue/post/letter.js';
import { beltElapsed, BELT_MS } from './rules.js';
import { dressWorkroom } from './workroom.js';

const { clamp, lerp } = THREE.MathUtils;
const BELT_Y = 1.46, BELT_Z = .96, LEFT = -4.05, RIGHT = 4.03;
const BELT_LENGTH = 9.45, BELT_TRAVEL = RIGHT - LEFT;
const ROLLER_RADIUS = .14;
const FLIGHT_MS = 430, BURST_MS = 500;
const tierScale = { small: 1.06, medium: 1.17, large: 1.29 };
const position = new THREE.Vector3();

function radialTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gradient.addColorStop(0, '#ffffffe8');
    gradient.addColorStop(.49, '#ffffff70');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
  }).texture;
}

function buildSet(scene, labels, quality) {
  const station = buildSortingStation(scene, {
    detail: quality === 'high' ? 52 : quality === 'medium' ? 30 : 16,
    deskLabel: labels.desk, otherLabel: () => labels.bags.other, shadows: quality !== 'low',
  });
  const { bags, frame, gold, green, dark } = station;
  dressWorkroom(scene, station, quality);
  const floorMap = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#64786a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b7a68677'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, w, h);
    ctx.strokeStyle = '#e0d2ae29'; ctx.lineWidth = 2; ctx.strokeRect(11, 11, w - 22, h - 22);
    ctx.fillStyle = '#ab9978';
    for (const x of [14, w - 14]) for (const y of [14, h - 14]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -5, 10, 10); ctx.restore();
    }
  }).texture;
  floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(13, 10);
  const plane = new THREE.PlaneGeometry();
  const floor = mesh(scene, plane, surface('#aebbae', { map: floorMap }), 0, 0, 1, 20, 17);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;

  const rubber = canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#293b36'; ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = '#70827a52'; ctx.fillRect(x, 0, 3, h);
      ctx.fillStyle = '#101a17a0'; ctx.fillRect(x + 3, 0, 4, h);
      ctx.fillStyle = '#c4a97a'; ctx.fillRect(x + 10, 8, 15, 2); ctx.fillRect(x + 10, h - 10, 15, 2);
    }
    ctx.fillStyle = '#b2b5842a';
    for (let i = 0; i < 2600; i++) ctx.fillRect(i * 127 % w, i * (37 + i % 19) % h, 2, 1);
  }).texture;
  rubber.wrapS = THREE.RepeatWrapping;
  rubber.repeat.x = 2;
  rubber.anisotropy = quality === 'high' ? 8 : 2;
  const deck = mesh(scene, cube, frame, 0, 1.316, BELT_Z, 9.28, .192, 1.69);
  deck.castShadow = true;
  const belt = mesh(scene, plane, surface('#c0c5ac', { map: rubber }), 0, BELT_Y - .025, BELT_Z, BELT_LENGTH, 1.38);
  belt.rotation.x = -Math.PI / 2;
  belt.receiveShadow = true;
  for (const z of [BELT_Z - .77, BELT_Z + .77]) {
    mesh(scene, cube, frame, 0, 1.47, z, 9.98, .12, .10).castShadow = true;
    mesh(scene, cube, gold, 0, 1.531, z, 9.98, .026, .062);
  }
  const caps = new THREE.CylinderGeometry(.5, .5, 1, 24).rotateX(Math.PI / 2);
  const drumMaterial = surface('#68736a', { roughness: .34, metalness: .3 });
  const rollers = [-1, 1].map(side => {
    const roller = new THREE.Group();
    roller.position.set(side * (BELT_LENGTH / 2 + .015), BELT_Y - .025 - ROLLER_RADIUS, BELT_Z);
    scene.add(roller);
    mesh(roller, caps, drumMaterial, 0, 0, 0, 2 * ROLLER_RADIUS, 2 * ROLLER_RADIUS, 1.54);
    for (const z of [-.67, .67]) {
      mesh(roller, caps, gold, 0, 0, z, .29, .29, .045);
      mesh(roller, cube, dark, 0, .067, z, .047, .11, .052);
    }
    for (const z of [-.84, .84]) mesh(scene, caps, gold, roller.position.x, roller.position.y, BELT_Z + z, .20, .20, .14);
    return roller;
  });
  const rivets = batch(scene, caps, gold, 24);
  for (const z of [BELT_Z - .83, BELT_Z + .83]) for (let i = 0; i < 12; i++) {
    instance(rivets, rivets.count, (i - 5.5) * .84, 1.43, z, .037, .037, .034);
  }

  const bulb = lit('#fff1c5');
  const shade = new THREE.CylinderGeometry(.19, .49, .32, 28, 2, true);
  const radial = radialTexture();
  const shadow = new THREE.MeshBasicMaterial({ color: '#15221b', map: radial, transparent: true, opacity: .67, depthWrite: false });
  for (const [x, z, w, d] of [[0, .85, 12, 5], [-.27, BAG_Z, 9, 2.9]]) {
    mesh(scene, plane, shadow, x, .012, z, w, d).rotation.x = -Math.PI / 2;
  }
  const warmPool = new THREE.MeshBasicMaterial({
    color: '#ffb964', map: radial, transparent: true, opacity: .45,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  for (const x of [-4.86, 4.46]) {
    const height = x < 0 ? 3.12 : 3.53;
    mesh(scene, caps, frame, x, .095, -2.92, .48, .13, .43);
    mesh(scene, cube, frame, x, height / 2, -2.92, .064, height, .064);
    mesh(scene, cube, gold, x, height, -2.50, .073, .073, .88);
    mesh(scene, shade, surface('#b38451', { side: THREE.DoubleSide, roughness: .39 }), x, height - .15, -2.08);
    mesh(scene, plane, bulb, x, height - .305, -2.08, .63, .63).rotation.x = Math.PI / 2;
    const lamp = new THREE.PointLight('#ffcd91', 19, 7);
    lamp.position.set(x, height - .43, -2.08);
    scene.add(lamp);
    mesh(scene, plane, warmPool, x * .94, .018, -1.9, 3.1, 3.3).rotation.x = -Math.PI / 2;
    mesh(scene, plane, warmPool, x * .94, 1.246, -.12, 1.76, 1.28).rotation.x = -Math.PI / 2;
  }

  const base = mesh(scene, cube, green, -.27, .083, BAG_Z, 7.87, .16, 1.84);
  base.receiveShadow = true;
  const marker = mesh(scene, plane, new THREE.MeshBasicMaterial({
    color: '#ffcb6d', map: radial, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: .92,
  }), bagX(0), .167, BAG_Z + .25, 1.43, 1.14);
  marker.rotation.x = -Math.PI / 2;
  const ring = mesh(scene, new THREE.RingGeometry(.36, .385, 40), lit('#ffdf93'), bagX(0), .171, BAG_Z + .36);
  ring.rotation.x = -Math.PI / 2;
  const cursor = mesh(scene, new THREE.CylinderGeometry(0, .145, .245, 4), lit('#ffe2a0'), bagX(0), BAG_LIP + .49, BAG_Z);
  cursor.rotation.set(0, Math.PI / 4, Math.PI);
  return { bags, marker, ring, cursor, rubber, rollers, radial };
}

export function createSorterScene(container, labels) {
  const canvas = document.createElement('canvas');
  canvas.className = 'sorter-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const quality = matchMedia('(pointer: coarse), (max-width: 650px)').matches ? 'low' : getRenderQuality();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#162923');
  const camera = new THREE.OrthographicCamera();
  // 朝台面斜看，俯角约 43°；不同视口保持机位方向，只调整取景范围。
  camera.position.set(3.45, 12.7, 11.85);
  camera.lookAt(-.10, 1.18, -.23);
  const home = camera.position.clone();
  scene.add(new THREE.HemisphereLight('#fff1d4', '#a0b1a2', 1.75));
  const key = new THREE.DirectionalLight('#ffe3be', 1.9);
  key.position.set(-3.5, 7.5, 2.5);
  key.castShadow = quality !== 'low';
  key.shadow.mapSize.setScalar(quality === 'high' ? 1024 : 512);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .1, far: 16 });
  key.shadow.normalBias = .032;
  key.shadow.radius = 3;
  scene.add(key);
  const set = buildSet(scene, labels, quality);
  // 预算统计包含阴影通道和主场景。
  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = key.castShadow;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : quality === 'medium' ? 1.25 : 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.prepend(canvas);

  const amount = quality === 'high' ? 16 : 8;
  const particles = batch(scene, new THREE.OctahedronGeometry(1), lit('#fff0c4'), amount * 4 + 36);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    color: '#142218', map: set.radial, transparent: true, opacity: .72, depthWrite: false,
  });
  const gleam = new THREE.MeshBasicMaterial({
    color: '#ffbb4c', map: set.radial, transparent: true, opacity: .88,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const letterPlane = new THREE.PlaneGeometry();
  const leadGlow = mesh(scene, letterPlane, new THREE.MeshBasicMaterial({
    color: '#ffdb87', map: set.radial, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), 0, BELT_Y - .019, BELT_Z, 2.9, 1.82);
  leadGlow.rotation.x = -Math.PI / 2;
  leadGlow.visible = false;
  // 绘在信件阴影之后，让光晕在纸张的四边透出。
  leadGlow.renderOrder = 1;
  const slots = Array.from({ length: 12 }, () => {
    const model = makeLetter(scene, { paper: true, textureScale: quality === 'low' ? .5 : 1 });
    model.shadow = mesh(scene, letterPlane, shadowMaterial, 0, BELT_Y - .023, BELT_Z, 2.05, 1.24);
    model.shadow.rotation.x = -Math.PI / 2;
    model.shadow.visible = false;
    model.glow = mesh(model.root, letterPlane, gleam, 0, 0, -.014, 2.36, 1.49);
    return model;
  });
  const models = new Map(), flights = [], bursts = [];
  let shakeAt = -Infinity, width = 0, height = 0;

  function xAt(entry, at) {
    return lerp(LEFT, RIGHT, clamp((at - entry.enteredAt) / entry.duration, 0, 1));
  }

  function fit() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return false;
    if (w !== width || h !== height) {
      width = w; height = h;
      renderer.setSize(w, h, false);
      const halfWidth = Math.max(5.75, 3.60 * w / h);
      const halfHeight = halfWidth * h / w;
      Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight, near: .1, far: 42 });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    return true;
  }

  function remove(id) {
    const model = models.get(id);
    if (model) model.root.visible = model.shadow.visible = false;
    models.delete(id);
  }

  function show(entry) {
    if (models.has(entry.id)) return models.get(entry.id);
    const model = slots.find(slot => !slot.root.visible);
    if (!model) return;
    const { bag, category, tier, live } = entry.letter;
    model.paint({ currency: labels.bags[bag], category, live }, true);
    model.root.visible = model.shadow.visible = true;
    model.glow.visible = live;
    model.root.scale.setScalar(tierScale[tier] ?? 1);
    model.root.rotation.set(-Math.PI / 2, 0, -.04);
    models.set(entry.id, model);
    return model;
  }

  function toss(entry, bag, at) {
    show(entry);
    flights.push({ id: entry.id, x: xAt(entry, at), index: CURRENCIES.indexOf(bag), at });
  }

  function draw(state, at, { motion, landed }) {
    if (!fit()) return;
    const active = new Set(state.letters.map(entry => entry.id));
    for (const { id } of flights) active.add(id);
    for (const id of models.keys()) if (!active.has(id)) remove(id);
    particles.count = 0;
    const lead = state.letters[0];
    leadGlow.visible = Boolean(lead);
    if (lead) leadGlow.position.x = xAt(lead, state.at);
    for (const entry of state.letters) {
      const model = show(entry);
      if (!model) continue;
      const x = xAt(entry, state.at);
      model.root.position.set(x, BELT_Y, BELT_Z);
      model.shadow.position.x = x;
      if (entry.letter.live) {
        for (let j = 0; j < 3; j++) {
          const angle = j * 2.4 + at * .003, size = .021 + .019 * Math.sin(angle * 1.4) ** 2;
          instance(particles, particles.count, x + Math.cos(angle) * .89, BELT_Y + .13 + j * .075,
            BELT_Z + Math.sin(angle) * .56, size, size * 2.4, size, '#ffe19b', 0, angle);
        }
      }
    }

    for (let i = flights.length - 1; i >= 0; i--) {
      const { id, x, index, at: start } = flights[i];
      const p = clamp((at - start) / FLIGHT_MS, 0, 1);
      if (p >= 1) {
        remove(id); flights.splice(i, 1);
        bursts.push({ index, at: start + FLIGHT_MS });
        landed();
      } else {
        const model = models.get(id);
        if (!model) continue;
        model.shadow.visible = false;
        // 信件起飞时马上抬离皮带并立起一角，和仍可投递的信件区分开。
        const launch = 1 - p;
        model.root.position.set(lerp(x, bagX(index), p),
          lerp(BELT_Y + .29, BAG_LIP - .13, p) + 5.2 * p * launch, lerp(BELT_Z - .23, BAG_Z, p));
        model.root.rotation.set(-Math.PI / 2 + .55 * launch + Math.sin(p * Math.PI) * .42, -.25, -.22 - .43 * p);
      }
    }
    const selected = CURRENCIES.indexOf(state.selected);
    set.marker.position.x = set.ring.position.x = set.cursor.position.x = bagX(selected);
    set.cursor.position.y = BAG_LIP + .46 + (motion ? .055 * Math.sin(at * .005) : 0);
    const distance = beltElapsed(state) * BELT_TRAVEL / BELT_MS;
    set.rubber.offset.x = -(distance / BELT_LENGTH * set.rubber.repeat.x % 1);
    for (const roller of set.rollers) roller.rotation.z = -distance / ROLLER_RADIUS;
    const pulses = [0, 0, 0, 0, 0];
    while (bursts.length && at - bursts[0].at >= BURST_MS) bursts.shift();
    for (const burst of bursts.slice(-4)) {
      const p = clamp((at - burst.at) / BURST_MS, 0, 1), x = bagX(burst.index);
      pulses[burst.index] = Math.max(pulses[burst.index], Math.sin(Math.PI * p));
      for (let j = 0; j < amount; j++) {
        const angle = j * 2.39996, spread = (.32 + j % 4 * .07) * p;
        const size = .038 * (1 - p);
        instance(particles, particles.count, x + Math.cos(angle) * spread, BAG_LIP + p * (1 - p) * 2.6,
          BAG_Z + Math.sin(angle) * spread, size, size * 1.7, size, j % 2 ? '#ffd66b' : '#fff0bc');
      }
    }
    const target = lead && state.roundStartedAt === null ? CURRENCIES.indexOf(lead.letter.bag) : -1;
    set.cursor.visible = target !== selected;
    set.bags.forEach((bag, i) => {
      const pulse = pulses[i];
      bag.swell(1 + pulse * .12, pulse);
      bag.light(i === selected || i === target ? 1 : pulse);
    });
    const shake = motion ? Math.max(0, 1 - (at - shakeAt) / 180) : 0;
    camera.position.x = home.x + Math.sin((at - (shake ? shakeAt : at)) * .09) * shake * .055;
    renderer.info.reset();
    renderer.render(scene, camera);
  }

  function screenPoint(x, y, z) {
    position.set(x, y, z).project(camera);
    return { left: (position.x + 1) * 50, top: (1 - position.y) * 50 };
  }

  function bagBounds(index) {
    // 投影袋身的角点，使按钮的点击区和焦点环随构图缩放。
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const dx of [-.56, .56]) for (const y of [1.01, BAG_LIP + .29]) for (const dz of [-.45, .64]) {
      position.set(bagX(index) + dx, y, BAG_Z + dz).project(camera);
      const x = (position.x + 1) * 50;
      const screenY = (1 - position.y) * 50;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, screenY); bottom = Math.max(bottom, screenY);
    }
    return { left, top, width: right - left, height: bottom - top };
  }

  return {
    draw, toss, bagBounds, fit,
    letterAnchor: (entry, at) => screenPoint(xAt(entry, at), BELT_Y + .16, BELT_Z - .61),
    bagAnchor: index => screenPoint(bagX(index), BAG_LIP + .63, BAG_Z),
    shake(at) { shakeAt = at; },
    reset() { for (const id of models.keys()) remove(id); flights.length = bursts.length = 0; shakeAt = -Infinity; },
    stats() { const { calls, triangles } = renderer.info.render; return { calls, triangles }; },
    dispose() {
      key.shadow.dispose();
      disposeMarket(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
