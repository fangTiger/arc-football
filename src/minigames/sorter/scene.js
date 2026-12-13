import * as T from 'three';
import { getRenderQuality } from '../../render/engine.js';
import { createNameplates } from './nameplates.js';
import { batch, cube, disposeMarket, instance, mesh } from '../../venue/market-scene.js';
import { canvasTexture } from '../../venue/scene-kit.js';
import { MAILBOXES, STEP } from './rules.js';
import { createFleet } from './fleet.js';
import { buildStreet, buildMailboxes, INKS, plaque } from './street.js';
import { createBoundsProjector, createStreetView } from './view.js';

const { lerp } = T.MathUtils;
const BOX_INDEX = Object.fromEntries(MAILBOXES.map((b, i) => [b.bag, i]));
const TAU = Math.PI * 2;
const FLIGHT = .52;
const PERK_COLORS = ['#70f8d7', '#ffd279', '#e9a6f8'];

const STREET_MAIL_SCALE = 1.13;
export function goldHaloRadius(time, reduced) {
  return reduced ? 1.46 : 1.46 + .17 * Math.sin(time * TAU);
}

// 信封翻落后保留各自的朝向，同时让封口始终朝向斜俯视镜头。
export function scatterYaw(id) { return .67 * Math.sin(id * 2.39996); }

function mailTexture(parcel, seal) {
  return canvasTexture(128, 96, (g, w, h) => {
    if (seal) {
      const foil = g.createLinearGradient(0, 0, w, h);
      foil.addColorStop(0, '#ffe17b'); foil.addColorStop(.29, '#fff4ac');
      foil.addColorStop(.55, '#ffcc40'); foil.addColorStop(1, '#e99c18');
      g.fillStyle = foil;
    } else g.fillStyle = parcel ? '#cebba0' : '#fff6e6';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = seal ? '#a8630b' : '#594f51'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
    if (parcel) {
      g.fillStyle = '#ffeece'; g.fillRect(w * .39, 2, w * .2, h - 4);
      g.fillRect(2, h * .42, w - 4, h * .15);
    } else {
      g.beginPath(); g.moveTo(2, 8); g.lineTo(w / 2, h * .62); g.lineTo(w - 2, 8); g.stroke();
      g.beginPath(); g.moveTo(2, h - 4); g.lineTo(w * .36, h * .49);
      g.moveTo(w - 2, h - 4); g.lineTo(w * .64, h * .49); g.stroke();
      g.fillStyle = seal || '#fffdf1'; g.fillRect(w * .78, 7, 17, 19);
      if (seal) {
        g.strokeRect(w * .78, 7, 17, 19);
        g.beginPath(); g.arc(w / 2, h * .59, 9, 0, TAU); g.fill(); g.stroke();
      }
    }
  }).texture;
}

function softSpot() {
  return canvasTexture(64, 64, g => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, '#ffffffee'); grad.addColorStop(.45, '#ffffff78'); grad.addColorStop(1, '#ffffff00');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  }).texture;
}

function stunStar() {
  const points = [0, 0, 0], faces = [];
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5, radius = i % 2 ? .43 : 1;
    points.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    faces.push(0, i + 1, (i + 1) % 10 + 1);
  }
  const star = new T.BufferGeometry();
  star.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  star.setIndex(faces);
  return star.rotateX(-.88);
}

function buildGates(scene, labels) {
  const arches = PERK_COLORS.map(color => {
    const group = new T.Group();
    group.visible = false; scene.add(group);
    const metal = new T.MeshLambertMaterial({ color: '#314655' });
    const neon = new T.MeshBasicMaterial({ color });
    for (const side of [-1, 1]) {
      mesh(group, cube, metal, side * 1.20, .18, 0, .43, .35, .73);
      mesh(group, cube, metal, side * 1.20, 1.24, 0, .19, 2.3, .23);
      mesh(group, cube, neon, side * 1.20, 1.27, .13, .09, 2.33, .04);
    }
    mesh(group, new T.TorusGeometry(1.2, .09, 6, 20, Math.PI), neon, 0, 2.34, 0);
    const sign = plaque(group, 3.38, .72, '', color);
    sign.face.position.set(0, 3.05, .18); sign.face.rotation.x = -.49;
    return { group, sign, color, perk: null };
  });
  return gates => {
    for (const [i, arch] of arches.entries()) {
      const gate = gates[i];
      arch.group.visible = Boolean(gate);
      if (!gate) continue;
      arch.group.position.set(gate.x, 0, gate.z);
      if (arch.perk !== gate.perk) {
        arch.sign.paint(labels.perks[gate.perk], arch.color); arch.perk = gate.perk;
      }
    }
  };
}

export function createSorterScene(container, labels) {
  const canvas = document.createElement('canvas');
  canvas.className = 'sorter-canvas'; canvas.setAttribute('aria-hidden', 'true');
  const quality = matchMedia('(pointer: coarse), (max-width: 650px)').matches ? 'low' : getRenderQuality();
  const low = quality === 'low', reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  const scene = new T.Scene();
  function dispose() {
    disposeMarket(scene);
    renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
  }
  try {
    return mount();
  } catch (error) {
    dispose();
    throw error;
  }

  function mount() {
    canvas.style.touchAction = 'none';
    container.prepend(canvas);
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.5 : 1));
    scene.background = new T.Color('#182532');
    const view = createStreetView(); scene.add(view.camera);
    const playerBounds = createBoundsProjector(view.camera);
    const rivalBounds = createBoundsProjector(view.camera);
    const obstacles = [];
    const sky = new T.HemisphereLight('#e1edff', '#bd9a91', 1.56);
    const moon = new T.DirectionalLight('#ffeece', 1.55); moon.position.set(-7, 12, 8);
    scene.add(sky, moon);
    const { pavement, revealTrain } = buildStreet(scene, low);
    const boxes = buildMailboxes(scene, labels), gates = buildGates(scene, labels), fleet = createFleet(scene);
    const plates = low ? null : createNameplates(scene, view, labels);
    const grudges = new Float64Array(6);
    const stars = batch(scene, stunStar(), new T.MeshBasicMaterial({ color: '#ffe85b',
      side: T.DoubleSide, depthTest: false, depthWrite: false }), 18);
    stars.renderOrder = 6;
    const flat = new T.PlaneGeometry().rotateX(-Math.PI / 2);
    const glows = batch(scene, flat, new T.MeshBasicMaterial({ map: softSpot(), transparent: true,
      depthWrite: false, blending: T.AdditiveBlending, opacity: .57 }), 768);
    const shadows = batch(scene, flat, new T.MeshBasicMaterial({ map: softSpot(), transparent: true,
      depthWrite: false, opacity: .72, color: '#090f1b' }), 768);
    const letters = batch(scene, new T.PlaneGeometry().rotateX(-.88), new T.MeshBasicMaterial({ map: mailTexture(false),
      side: T.DoubleSide }), 768);
    const parcels = batch(scene, cube, new T.MeshLambertMaterial({ map: mailTexture(true) }), 768);
    const goldEnvelopes = new Map(), liveMail = [];
    const rings = batch(scene, new T.RingGeometry(.935, 1, 48).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: '#ffdc60', transparent: true, opacity: .9, depthWrite: false }), 768);
    const crumbs = batch(scene, cube, new T.MeshBasicMaterial(), 256);
    const effects = [], pulses = new Float64Array(5);
    const tint = new T.Color(), silver = new T.Color('#8f9ca3'), white = new T.Color(0xffffff);
    const day = sky.color.clone();
    let width = 0, height = 0, haloRadius = 1;

    function spot(layer, x, z, w, d, ink, yaw = 0) {
      if (layer.count < layer.instanceMatrix.count) instance(layer, layer.count, x, layer === shadows ? .022 : .032,
        z, w, 1, d, ink, yaw);
    }

    function goldEnvelope(bag) {
      if (!goldEnvelopes.has(bag)) {
        const foil = new T.MeshBasicMaterial({ map: mailTexture(false, INKS[bag]), side: T.DoubleSide });
        goldEnvelopes.set(bag, batch(scene, letters.geometry, foil, 768));
      }
      return goldEnvelopes.get(bag);
    }

    function mail(m, x, y, z, scale, yaw = 0, location = 'street') {
      const large = m.tier === 'large' && (!m.gold || location !== 'street');
      const group = large ? parcels : m.gold ? goldEnvelope(m.bag) : letters;
      if (group.count >= group.instanceMatrix.count) return;
      tint.set(m.gold ? (large ? '#ffcd49' : '#ffffff') : INKS[m.bag]).lerp(silver, m.gray || 0);
      if (m.gold) {
        scale *= 1.3;
        if (location !== 'flight') {
          liveMail.push({ id: m.id, bag: m.bag, x, y, z, remaining: m.remaining });
          const r = haloRadius * scale / (STREET_MAIL_SCALE * 1.3);
          if (rings.count < rings.instanceMatrix.count) instance(rings, rings.count, x, .055, z, r, 1, r);
        }
      }
      if (m.gold || location === 'flight') spot(glows, x, z, 3 * scale, 2.4 * scale, m.gold ? '#ffbd47' : tint, yaw);
      spot(shadows, x + .07, z + .09, 1.45 * scale, 1.05 * scale, null, yaw);
      if (large) instance(group, group.count, x, y, z, scale, scale * .77, scale * .84, tint, yaw);
      else instance(group, group.count, x, y, z, scale * 1.38, scale, scale, tint, yaw);
      return group;
    }

    function carParts(old, car, alpha, time, ranking, measure = false) {
      const x = lerp(old.x, car.x, alpha), z = lerp(old.z, car.z, alpha);
      const heading = lerp(old.heading, car.heading, alpha);
      const body = fleet.draw(car, x, z, heading, time, reduced.matches);
      if (!body) return;
      const plate = plates?.draw(car, x, z, ranking, grudges[car.id] > time, width, height);
      if (measure && plate) obstacles.push(plate);
      if (car.stun > 0) {
        for (let i = 0; i < 3; i++) {
          const a = i * TAU / 3 + (reduced.matches ? 0 : time * 7);
          instance(stars, stars.count, x + Math.cos(a) * .81, 2.9 + Math.sin(a) * .17,
            z + Math.sin(a) * .5, .34, .34, .34);
        }
      }
      if (measure) {
        if (car.id === 0) playerBounds.include(body, body.count - 1);
        else {
          rivalBounds.reset(); rivalBounds.include(body, body.count - 1);
          obstacles.push(rivalBounds.pixels(width, height));
        }
      }
      spot(shadows, x + .08, z + .16, car.vehicle > 1 ? 4.18 : 3.12, 1.78, null, -heading);
      if (!car.eliminated && (!car.id || car.dashLeft > 0)) spot(glows, x, z, 4.68, 3.12, car.id ? '#d390a9' : '#71fff1', -heading);
      let i = 0;
      for (const item of car.cargo) {
        // 大包裹占三格，只在中间一格画一只完整箱子。
        const large = item.tier === 'large', slot = i + (large ? 1 : 0);
        const here = car.tail[slot], prev = old.tail[slot]?.id === here.id ? old.tail[slot] : here;
        const part = mail(item, lerp(prev.x, here.x, alpha), .62, lerp(prev.z, here.z, alpha),
          STREET_MAIL_SCALE * .75, Math.sin(item.id) * .08, 'tail');
        if (measure && car.id === 0 && part) playerBounds.include(part, part.count - 1);
        i += large ? 3 : 1;
      }
    }

    function event(e, before, after) {
      const time = after.tick * STEP;
      if (e.type === 'deliver') {
        pulses[BOX_INDEX[e.bag]] = time + FLIGHT;
        const car = e.id ? before.rivals.find(v => v.id === e.id) ?? after.rivals.find(v => v.id === e.id) : before.player;
        let count = 0, lastId;
        for (const segment of car.tail) {
          if (segment.id === lastId || segment.bag !== e.bag) continue;
          lastId = segment.id;
          effects.push({ type: 'flight', from: segment, to: e, start: time + count++ * .014 });
        }
        // 同一步在投递圈里捡到的信还没有上一帧的车尾坐标。
        if (!count) effects.push({ type: 'flight', from: { x: car.x, z: car.z, bag: e.bag }, to: e, start: time });
      } else if (e.type === 'scatter') {
        if (e.victim === 0) grudges[e.attacker] = time + 12;
        effects.push({ type: 'paper', x: e.x, z: e.z, start: time });
      } else if (e.type === 'bump') {
        effects.push({ type: 'spark', x: e.x, z: e.z, start: time });
      }
      if (effects.length > 220) effects.splice(0, effects.length - 220);
    }

    function drawEffects(time) {
      for (let i = effects.length - 1; i >= 0; i--) {
        const fx = effects[i], life = fx.type === 'flight' ? FLIGHT : .51;
        const p = Math.max(0, (time - fx.start) / life);
        if (p >= 1) { effects.splice(i, 1); continue; }
        if (fx.type === 'flight') {
          const { from, to } = fx;
          mail(from, lerp(from.x, to.x, p), lerp(.44, 1.77, p) + 9 * p * (1 - p),
            lerp(from.z, to.z, p), 1 - .37 * p, p * 1.6, 'flight');
        } else if (fx.type === 'spark') {
          for (let j = 0; j < (low ? 5 : 10) && crumbs.count < 256; j++) {
            const angle = j * 2.39996, radius = .65 + (1.7 + j % 3 * .6) * p;
            instance(crumbs, crumbs.count, fx.x + Math.cos(angle) * radius, .95 + 1.3 * Math.sin(Math.PI * p),
              fx.z + Math.sin(angle) * radius, .62 * (1 - p), .12 * (1 - p), .15 * (1 - p),
              j % 2 ? '#ffea6e' : '#ff893d', -angle, .28);
          }
        } else {
          for (let j = 0; j < (low ? 6 : 12) && crumbs.count < 256; j++) {
            const angle = j * 2.39996, radius = (1.2 + j % 3 * .47) * p;
            instance(crumbs, crumbs.count, fx.x + Math.cos(angle) * radius, .21 + 7 * p * (1 - p),
              fx.z + Math.sin(angle) * radius, .22 * (1 - p), .04, .13, j % 2 ? '#ffdb99' : '#e5f5ff', angle + p * 3, p * 4);
          }
        }
      }
    }

    function draw(previous, current, alpha, playing = true, feedback = false) {
      const w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      if (width !== w || height !== h) {
        width = w; height = h; renderer.setSize(w, h, false); view.fit(w, h);
      }
      const time = lerp(previous.tick, current.tick, alpha) * STEP;
      // 开局先让六位邮差同框，再靠近驾驶位；低动态只在开局后切一次镜头。
      const overview = current.shift === 1 ? reduced.matches ? Number(time < 2) : 1 - T.MathUtils.smoothstep(time, 1.8, 4) : 0;
      view.follow(previous.player, current.player, alpha, overview);
      revealTrain(view.camera, current.player);
      const hue = current.rush && INKS[current.rush.bag];
      sky.color.copy(day); pavement.color.copy(white);
      if (hue) {
        tint.set(hue); sky.color.lerp(tint, .67); pavement.color.lerp(tint, .42);
      }
      stars.count = 0;
      letters.count = parcels.count = glows.count = shadows.count = crumbs.count = rings.count = 0;
      for (const group of goldEnvelopes.values()) group.count = 0;
      liveMail.length = 0;
      haloRadius = goldHaloRadius(time, reduced.matches);
      fleet.begin(); plates?.begin();
      current.letters.forEach(m => {
        const bob = reduced.matches ? 0 : Math.sin(time * 2.4 + m.id) * .055;
        mail(m, m.x, (m.gold ? .74 : .52) + bob, m.z, STREET_MAIL_SCALE, Math.sin(m.id) * .19);
        if (!m.gold) spot(glows, m.x, m.z, 2.05, 1.63, INKS[m.bag]);
      });
      for (const m of current.scattered) {
        const old = previous.scattered.find(p => p.id === m.id) || m;
        mail(m, lerp(old.x, m.x, alpha), .34, lerp(old.z, m.z, alpha), .91, scatterYaw(m.id));
      }
      if (playing) { playerBounds.reset(); obstacles.length = 0; }
      carParts(previous.player, current.player, alpha, time, current.ranking, playing);
      current.rivals.forEach((car, i) => carParts(previous.rivals[i] ?? car, car, alpha, time, current.ranking, feedback));
      gates(current.gates); drawEffects(time);
      boxes.forEach((box, i) => {
        const p = (time - pulses[i]) / .36;
        const bump = p > 0 && p < 1 ? Math.sin(p * Math.PI) : 0;
        box.scale.set(1 + bump * .20, 1 + bump * .12, 1 + bump * .20);
      });
      renderer.render(scene, view.camera);
      if (playing) return { ...playerBounds.pixels(width, height), obstacles };
    }

    function direction(clientX, clientY, player) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return view.direction((clientX - rect.left) * 2 / rect.width - 1,
        1 - (clientY - rect.top) * 2 / rect.height, player);
    }

    function reset() { effects.length = liveMail.length = 0; pulses.fill(-Infinity); grudges.fill(-Infinity); }
    reset();
    return { canvas, draw, event, project: view.project, liveMail: () => liveMail, direction, reset, dispose,
      stats() { const { calls, triangles } = renderer.info.render; return { calls, triangles, quality }; } };
  }
}
