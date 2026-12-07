import * as THREE from 'three';
import { getRenderQuality } from '../../render/engine.js';
import { batch, cube, disposeMarket, instance, lit, mesh, surface } from '../../venue/market-scene.js';
import { canvasTexture } from '../../venue/scene-kit.js';
import { BAG_LIP, BAG_Z, CURRENCIES, bagX, buildSortingStation } from '../../venue/post/station.js';
import { makeLetter } from '../../venue/post/letter.js';
import { BELT_MS } from './rules.js';

const { clamp, lerp } = THREE.MathUtils;
const BELT_Y = 1.42, BELT_Z = .81, LEFT = -4.43, RIGHT = 3.9;
const FLIGHT_MS = 430, BURST_MS = 500;
const tierScale = { small: .78, medium: .89, large: 1 };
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
  const { bags, frame, gold } = buildSortingStation(scene, {
    detail: quality === 'high' ? 36 : quality === 'medium' ? 24 : 16,
    deskLabel: labels.desk, otherLabel: () => labels.bags.other,
  });
  const floorMap = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#263b34'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#a5825350'; ctx.lineWidth = 5; ctx.strokeRect(0, 0, w, h);
    ctx.strokeStyle = '#acc1ac09'; ctx.lineWidth = 1;
    for (let y = 7; y < h; y += 9) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }).texture;
  floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(10, 8);
  const plane = new THREE.PlaneGeometry();
  const floor = mesh(scene, plane, surface('#81968b', { map: floorMap }), 0, 0, 0, 15, 12);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;

  const rubber = canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#252f2d'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5f6c642b';
    for (let x = 0; x < w; x += 8) ctx.fillRect(x, 0, 2, h);
    ctx.strokeStyle = '#d3ac69'; ctx.setLineDash([9, 10]); ctx.lineWidth = 2;
    for (const y of [8, h - 8]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }).texture;
  rubber.wrapS = THREE.RepeatWrapping; rubber.repeat.x = 2;
  mesh(scene, cube, frame, -.27, 1.30, BELT_Z, 9.35, .18, 1.61).castShadow = true;
  const belt = mesh(scene, plane, surface('#ccd1ba', { map: rubber }), -.27, BELT_Y - .025, BELT_Z, 9.08, 1.38);
  belt.rotation.x = -Math.PI / 2;
  belt.receiveShadow = true;
  for (const z of [.05, 1.57]) mesh(scene, cube, gold, -.27, 1.42, z, 9.4, .065, .065);
  for (const x of [-4.84, 4.30]) mesh(scene, cube, frame, x, 1.40, BELT_Z, .18, .13, 1.6);

  const bulb = lit('#ffe9b6');
  const shade = new THREE.CylinderGeometry(.17, .45, .36, 24, 1, true);
  for (const x of [-4.52, 4.0]) {
    mesh(scene, cube, frame, x, 1.85, -3.1, .055, 3.7, .055);
    mesh(scene, cube, gold, x, 3.7, -2.73, .085, .085, .8);
    mesh(scene, shade, surface('#ad743f', { side: THREE.DoubleSide }), x, 3.48, -2.34);
    mesh(scene, plane, bulb, x, 3.30, -2.34, .48, .48).rotation.x = Math.PI / 2;
    const lamp = new THREE.PointLight('#ffd29b', 13, 9);
    lamp.position.set(x, 3.20, -2.34); scene.add(lamp);
  }

  const radial = radialTexture();
  const shadow = new THREE.MeshBasicMaterial({ color: '#111c17', map: radial, transparent: true, opacity: .66, depthWrite: false });
  for (const [x, z, w, d] of [[-.27, .78, 11.3, 3.5], [-.27, BAG_Z, 9, 2.5]]) {
    mesh(scene, plane, shadow, x, .012, z, w, d).rotation.x = -Math.PI / 2;
  }
  const marker = mesh(scene, plane, new THREE.MeshBasicMaterial({
    color: '#ffcb6d', map: radial, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: .93,
  }), bagX(0), .02, BAG_Z + .65, 1.6, 1.85);
  marker.rotation.x = -Math.PI / 2;
  const ring = mesh(scene, new THREE.RingGeometry(.43, .46, 40), lit('#ebad54'), bagX(0), .026, BAG_Z + .62);
  ring.rotation.x = -Math.PI / 2;
  return { bags, marker, ring, rubber };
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
  scene.fog = new THREE.FogExp2('#162923', .047);
  const camera = new THREE.OrthographicCamera();
  camera.position.set(-.27, 9.8, 11.2);
  camera.lookAt(-.27, 1.05, -.6);
  const home = camera.position.clone();
  scene.add(new THREE.HemisphereLight('#fff2d4', '#7d8573', 1.24));
  const key = new THREE.DirectionalLight('#ffe3b9', 2.05);
  key.position.set(-3.5, 7.5, 2.5);
  key.castShadow = quality !== 'low';
  key.shadow.mapSize.setScalar(quality === 'high' ? 1024 : 512);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .1, far: 16 });
  key.shadow.normalBias = .035;
  scene.add(key);
  const set = buildSet(scene, labels, quality);
  renderer.shadowMap.enabled = key.castShadow;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : quality === 'medium' ? 1.25 : 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.prepend(canvas);

  const amount = quality === 'high' ? 16 : 8;
  const particles = batch(scene, new THREE.OctahedronGeometry(1), lit('#ffce70'), amount * 4);
  const slots = Array.from({ length: 12 }, () => makeLetter(scene, { paper: true, textureScale: quality === 'low' ? .5 : 1 }));
  const models = new Map(), flights = [], bursts = [];
  let shakeAt = -Infinity, width = 0, height = 0;

  function xAt(entry, at) {
    return lerp(LEFT, RIGHT, clamp((at - entry.enteredAt) / BELT_MS, 0, 1));
  }

  function fit() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return false;
    if (w !== width || h !== height) {
      width = w; height = h;
      renderer.setSize(w, h, false);
      const halfWidth = Math.max(5.55, 3.75 * w / h);
      const halfHeight = halfWidth * h / w;
      Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight, near: .1, far: 42 });
      camera.updateProjectionMatrix();
    }
    return true;
  }

  function remove(id) {
    const model = models.get(id);
    if (model) model.root.visible = false;
    models.delete(id);
  }

  function show(entry) {
    if (models.has(entry.id)) return models.get(entry.id)?.root;
    const model = slots.find(slot => !slot.root.visible);
    if (!model) return;
    const { bag, category, tier, live } = entry.letter;
    model.paint({ currency: labels.bags[bag], category, live }, true);
    model.root.visible = true;
    model.root.scale.setScalar(tierScale[tier] ?? 1);
    model.root.rotation.set(-Math.PI / 2, 0, -.04);
    models.set(entry.id, model);
    return model.root;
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
    for (const entry of state.letters) show(entry)?.position.set(xAt(entry, at), BELT_Y, BELT_Z);

    for (let i = flights.length - 1; i >= 0; i--) {
      const { id, x, index, at: start } = flights[i];
      const p = clamp((at - start) / FLIGHT_MS, 0, 1);
      if (p >= 1) {
        remove(id); flights.splice(i, 1);
        bursts.push({ index, at: start + FLIGHT_MS });
        landed();
      } else {
        const root = models.get(id)?.root;
        root?.position.set(lerp(x, bagX(index), p), lerp(BELT_Y, BAG_LIP - .13, p) + 5.2 * p * (1 - p), lerp(BELT_Z, BAG_Z, p));
        root?.rotation.set(-Math.PI / 2 + Math.sin(p * Math.PI) * .68, -.23 * p, -.65 * p);
      }
    }
    const selected = CURRENCIES.indexOf(state.selected);
    set.marker.position.x = set.ring.position.x = bagX(selected);
    set.rubber.offset.x = -(at * .00030 % 1);
    const pulses = [0, 0, 0, 0, 0];
    particles.count = 0;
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
    set.bags.forEach((bag, i) => {
      const pulse = pulses[i];
      bag.swell(1 + pulse * .12, pulse);
      bag.light(i === selected ? 1 : pulse);
    });
    const shake = motion ? Math.max(0, 1 - (at - shakeAt) / 180) : 0;
    camera.position.x = home.x + Math.sin((at - (shake ? shakeAt : at)) * .09) * shake * .055;
    renderer.render(scene, camera);
  }

  function bagPoint(index) {
    position.set(bagX(index), 1.06, BAG_Z + .75).project(camera);
    return { x: (position.x + 1) * 50, y: (1 - position.y) * 50 };
  }

  function pickBag(event) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return -1;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((event.clientX - bounds.left) / bounds.width * 2 - 1,
      1 - (event.clientY - bounds.top) / bounds.height * 2), camera);
    // 以袋身包围盒拾取，点袋口和布面都可投递。
    for (let i = 0; i < CURRENCIES.length; i++) {
      const x = bagX(i);
      const hitbox = new THREE.Box3(new THREE.Vector3(x - .64, .9, BAG_Z - .58),
        new THREE.Vector3(x + .64, 2.7, BAG_Z + .64));
      if (ray.ray.intersectsBox(hitbox)) return i;
    }
    return -1;
  }

  return {
    canvas, draw, toss, bagPoint, pickBag, fit,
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
