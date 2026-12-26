import * as T from 'three';
import { getRenderQuality } from '../../render/engine.js';
import { createNameplates } from './nameplates.js';
import { batch, cube, disposeMarket, instance } from '../../venue/market-scene.js';
import { canvasTexture } from '../../venue/scene-kit.js';
import { MAILBOXES, STEP } from './rules.js';
import { CAR_COLORS } from './palette.js';
import { createFleet } from './fleet.js';
import { dressNight } from '../shared/night-loader.js';
import { buildStreet, buildMailboxes, INKS } from './street.js';
import { createBoundsProjector, createStreetView } from './view.js';

const { lerp } = T.MathUtils;
const TAU = Math.PI * 2;
const FLIGHT = .62;
const SPARKS = ['#65dafc', '#51cbff', '#ff9c30', '#c26bff'];

// 地面普通信的宽度约一米，与取件点的最小间距相配。
const STREET_MAIL_SCALE = .72;
const TAIL_SCALES = [.34, .37, .40, .43];
export const tailLetterScale = model => TAIL_SCALES[model];
export function goldHaloRadius(time, reduced) {
  return reduced ? 1.46 : 1.46 + .17 * Math.sin(time * TAU);
}

// 信封翻落后保留各自的朝向，同时让封口始终朝向斜俯视镜头。
export function scatterYaw(id) { return .67 * Math.sin(id * 2.39996); }

// 只记住画面中真正出现过的信。捡走的信已经挂上车尾，只有街面替换需要残影。
export function createStreetMailTransitions() {
  const current = new Map(), retiring = new Map();
  let initialized = false;
  return {
    reset() { current.clear(); retiring.clear(); initialized = false; },
    collected(id) { current.delete(id); },
    update(letters, time) {
      const seen = new Set(), fading = [];
      for (const letter of letters) {
        seen.add(letter.id);
        if (!current.has(letter.id)) current.set(letter.id, { letter, start: initialized ? time : -1 });
      }
      for (const [id, entry] of current) {
        if (seen.has(id)) continue;
        current.delete(id);
        if (!entry.letter.gold) retiring.set(id, { letter: entry.letter, start: time });
      }
      for (const [id, entry] of retiring) {
        const opacity = 1 - (time - entry.start) / .3;
        if (opacity > 0) fading.push({ letter: entry.letter, opacity: Math.min(1, opacity) });
        else retiring.delete(id);
      }
      initialized = true;
      return { fading, birth: id => T.MathUtils.clamp((time - current.get(id).start) / .26, 0, 1) };
    },
  };
}

// 整列信每收取一封就向前紧一格，视觉上离开地面的格子在长龙末端。
export function deliveryFlight(from, box, p, point) {
  const dx = box.x - from.x, dz = box.z + .84 - from.z;
  const distance = Math.max(.01, Math.hypot(dx, dz));
  const arch = 4 * p * (1 - p);
  const sweep = Math.min(2.4, distance * .15) * arch * (dx < 0 ? 1 : -1);
  return point.set(from.x + dx * p - dz / distance * sweep,
    lerp(.45, 1.65, p) + arch * Math.min(5.4, 2.7 + distance * .17),
    from.z + dz * p + dx / distance * sweep);
}

function mailTexture(seal, winter) {
  return canvasTexture(128, 96, (g, w, h) => {
    if (winter) {
      g.fillStyle = seal ? '#d09237' : '#963e54';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4d485';
      g.fillRect(w * .40, 0, w * .13, h);
      g.fillRect(0, h * .39, w, h * .17);
      g.strokeStyle = '#f4d485';
      g.lineWidth = 6;
      for (const side of [-1, 1]) {
        g.beginPath(); g.ellipse(w * .47 + side * 15, h * .47, 17, 9, side * .46, 0, TAU); g.stroke();
      }
      return;
    }
    if (seal) {
      const foil = g.createLinearGradient(0, 0, w, h);
      foil.addColorStop(0, '#ffe17b'); foil.addColorStop(.29, '#fff4ac');
      foil.addColorStop(.55, '#ffcc40'); foil.addColorStop(1, '#e99c18');
      g.fillStyle = foil;
    } else g.fillStyle = '#fff6e6';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = seal ? '#a8630b' : '#594f51'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
    g.beginPath(); g.moveTo(2, 8); g.lineTo(w / 2, h * .64); g.lineTo(w - 2, 8); g.stroke();
    g.beginPath(); g.moveTo(2, h - 4); g.lineTo(w * .36, h * .49);
    g.moveTo(w - 2, h - 4); g.lineTo(w * .64, h * .49); g.stroke();
    g.fillStyle = seal || '#fffdf1'; g.fillRect(w * .78, 7, 17, 19);
    if (seal) {
      g.strokeRect(w * .78, 7, 17, 19);
      g.beginPath(); g.arc(w / 2, h * .59, 9, 0, TAU); g.fill(); g.stroke();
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

export function createSorterScene(container, labels, motionPreference, winter) {
  const canvas = document.createElement('canvas');
  canvas.className = 'sorter-canvas'; canvas.setAttribute('aria-hidden', 'true');
  const quality = matchMedia('(pointer: coarse), (max-width: 650px)').matches ? 'low' : getRenderQuality();
  const low = quality === 'low', systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const isReduced = motionPreference || (() => systemMotion.matches);
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
  } catch {
    return null;
  }

  const scene = new T.Scene();
  let night;
  function dispose() {
    night?.dispose();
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
    const { pavement, revealTrain, backdrop, replace } = buildStreet(scene, low);
    night = dressNight('sorter', { renderer, scene, camera: view.camera, hide: backdrop, high: quality === 'high', onShow: made => replace(made.solid) });
    const boxes = buildMailboxes(scene, labels, winter), fleet = createFleet(scene);
    const plates = createNameplates(scene, view, labels);
    const stars = batch(scene, stunStar(), new T.MeshBasicMaterial({ color: '#ffe85b',
      side: T.DoubleSide, depthTest: false, depthWrite: false }), 24);
    stars.renderOrder = 6;
    const flat = new T.PlaneGeometry().rotateX(-Math.PI / 2), spotMap = softSpot();
    const glows = batch(scene, flat, new T.MeshBasicMaterial({ map: spotMap, transparent: true,
      depthWrite: false, blending: T.AdditiveBlending, opacity: .76 }), 1536);
    const shadows = batch(scene, flat, new T.MeshBasicMaterial({ map: spotMap, transparent: true,
      depthWrite: false, opacity: .68, color: '#090f1b' }), 1536);
    const face = new T.PlaneGeometry().rotateX(-.88);
    const letters = batch(scene, face, new T.MeshBasicMaterial({ map: mailTexture(undefined, winter?.enabled()), side: T.DoubleSide }), 2048);
    const outline = batch(scene, face, new T.MeshBasicMaterial({ side: T.DoubleSide }), 640);
    const ghostFace = face.clone();
    const alphaValues = new T.InstancedBufferAttribute(new Float32Array(64), 1);
    ghostFace.setAttribute('letterAlpha', alphaValues);
    const fadeMaterial = letters.material.clone();
    fadeMaterial.transparent = true; fadeMaterial.depthWrite = false;
    fadeMaterial.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float letterAlpha; varying float fade;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n fade = letterAlpha;');
      shader.fragmentShader = 'varying float fade;\n' + shader.fragmentShader
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n diffuseColor.a *= fade;');
    };
    const ghosts = batch(scene, ghostFace, fadeMaterial, 64);
    const goldEnvelopes = new Map(), liveMail = [];
    winter?.onDisable(() => {
      function restore(material, seal) {
        material.map.dispose();
        material.map = mailTexture(seal);
      }
      restore(letters.material);
      ghosts.material.map = letters.material.map;
      for (const [bag, mail] of goldEnvelopes) restore(mail.material, INKS[bag]);
    });
    const rings = batch(scene, new T.RingGeometry(.935, 1, 40).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: '#ffdc60', transparent: true, opacity: .9, depthWrite: false }), 96);
    const crumbs = batch(scene, cube, new T.MeshBasicMaterial(), 640);
    const effects = [], pulses = new Float64Array(5), releaseTier = new Uint8Array(8);
    const airborne = new T.Vector3(), wake = new T.Vector3();
    const wreckModels = new Uint8Array(8);
    const transitions = createStreetMailTransitions();
    const tint = new T.Color(), white = new T.Color(0xffffff), day = sky.color.clone();
    let width = 0, height = 0, haloRadius = 1, lastTime = null, boostZoom = 0, impact = -1;
    let reduced = false, driftSparks = 0, paper = 0, flights = 0;

    function spot(layer, x, z, w, d, ink, yaw = 0) {
      if (layer.count < layer.instanceMatrix.count) instance(layer, layer.count, x, layer === shadows ? .022 : .032,
        z, w, 1, d, ink, yaw);
    }

    function goldEnvelope(bag) {
      if (!goldEnvelopes.has(bag)) {
        const foil = new T.MeshBasicMaterial({ map: mailTexture(INKS[bag], winter?.enabled()), side: T.DoubleSide });
        goldEnvelopes.set(bag, batch(scene, letters.geometry, foil, 768));
      }
      return goldEnvelopes.get(bag);
    }

    function mail(m, x, y, z, scale, yaw = 0, location = 'street') {
      const group = m.gold ? goldEnvelope(m.bag) : letters;
      if (group.count >= group.instanceMatrix.count) return;
      tint.set(m.gold ? '#ffffff' : INKS[m.bag] ?? '#f4e8cd');
      if (location === 'flight') tint.lerp(white, .38);
      if (m.gold) {
        scale *= 1.3;
        if (location === 'street') {
          liveMail.push({ id: m.id, bag: m.bag, x, y, z, remaining: m.remaining });
          const r = haloRadius * scale / (STREET_MAIL_SCALE * 1.3);
          if (rings.count < rings.instanceMatrix.count) instance(rings, rings.count, x, .055, z, r, 1, r);
        }
      }
      if (m.gold || location === 'flight') spot(glows, x, z, 3 * scale, 2.4 * scale, m.gold ? '#ffbd47' : tint, yaw);
      if (location !== 'tail') spot(shadows, x + .07, z + .09, 1.45 * scale, 1.05 * scale, null, yaw);
      instance(group, group.count, x, y, z, scale * 1.38, scale, scale, tint, yaw);
      return group;
    }

    function wheelSparks(car, x, z, heading, time) {
      if (car.crashed || (!car.drift.seconds && !car.driftBoostLeft)) return;
      const jet = car.driftBoostLeft > 0, tier = jet ? releaseTier[car.id] : car.drift.tier;
      const color = SPARKS[tier], level = .7 + tier * .34;
      const dx = Math.cos(heading), dz = Math.sin(heading);
      const base = [.82, .9, 1.25, 1.6][car.vehicle] * (car.id ? 1.14 : 1.47);
      for (const side of [-1, 1]) {
        const tx = x - dx * base - dz * side * .45, tz = z - dz * base + dx * side * .45;
        spot(glows, tx, tz, 2.7 * level, 1.85 * level, color, -heading);
        const count = reduced ? 1 : jet ? 6 : 5 + tier * 2;
        for (let j = 0; j < count && crumbs.count < 640; j++) {
          const t = reduced ? .36 : (time * (jet ? 3 : 2.8) + j / count) % 1;
          const radius = t * level * (jet ? 2.9 : 1.55);
          const spread = side * (jet ? .07 : .36) * radius;
          const size = Math.max(.045, 1 - t);
          instance(crumbs, crumbs.count, tx - dx * radius - dz * spread, .3 + Math.sin(t * Math.PI) * (jet ? .12 : .75),
            tz - dz * radius + dx * spread, level * size * (jet ? .94 : .5), size * .16, size * .17,
            j % 4 === 0 ? '#fff5dc' : color, -heading + side * .2, jet ? 0 : .37);
          driftSparks++;
        }
      }
    }

    function carParts(old, car, alpha, time, ranking, measure) {
      if (old.crashed && !car.crashed) old = car;
      const x = lerp(old.x, car.x, alpha), z = lerp(old.z, car.z, alpha);
      const heading = lerp(old.heading, car.heading, alpha);
      const body = fleet.draw(car, x, z, heading, time, reduced, car.crashed ? wreckModels[car.id] : car.vehicle);
      const plate = plates.draw(car, x, z, ranking, width, height);
      if (measure && plate) obstacles.push(plate);
      const bounds = car.id ? rivalBounds : playerBounds;
      if (measure) {
        bounds.reset();
        bounds.include(body, 0);
      }
      if (car.stun > 0) {
        for (let i = 0; i < 3; i++) {
          const a = i * TAU / 3 + (reduced ? 0 : time * 7);
          instance(stars, stars.count, x + Math.cos(a) * .81, 2.9 + Math.sin(a) * .17,
            z + Math.sin(a) * .5, .34, .34, .34);
        }
      }
      spot(shadows, x + .08, z + .16, car.vehicle > 1 ? 4.18 : 3.12, 1.78, null, -heading);
      if (!car.id || car.boosting) spot(glows, x, z, 4.68, 3.12, CAR_COLORS[car.id], -heading);
      wheelSparks(car, x, z, heading, time);
      const flash = car.invulnerable && !reduced && Math.cos(time * 19) < 0;
      const scale = tailLetterScale(car.vehicle);
      for (let i = 0; i < car.tail.length; i++) {
        const here = car.tail[i], prev = old.tail[i]?.id === here.id ? old.tail[i] : here;
        const tx = lerp(prev.x, here.x, alpha), tz = lerp(prev.z, here.z, alpha);
        const yaw = Math.sin(here.id) * .16;
        const part = mail(here, tx, .45, tz, scale, yaw, 'tail');
        if (measure && part) bounds.include(part, part.count - 1);
        if (car.id || car.invulnerable) {
          const w = scale * (here.gold ? 1.3 : 1);
          instance(outline, outline.count, tx, .429, tz, 1.62 * w, 1.27 * w, 1.27 * w,
            flash ? '#ffffff' : CAR_COLORS[car.id], yaw);
          spot(glows, tx, tz, 2.6 * w, 2.3 * w, CAR_COLORS[car.id], yaw);
        }
      }
      if (measure && car.id) obstacles.push(bounds.pixels(width, height));
    }

    function event(e, before, after) {
      const time = after.tick * STEP;
      if (e.type === 'pickup') transitions.collected(e.letterId);
      if (e.type === 'driftRelease') releaseTier[e.id] = e.tier;
      if (e.type === 'vacuum') {
        const car = e.id ? before.rivals[e.id - 1] : before.player;
        pulses[e.box] = time;
        const last = car.tail.at(-1) ?? car;
        const letter = car.tail[0] ?? { bag: 'other' };
        effects.push({ type: 'flight', from: { ...letter, x: last.x, z: last.z }, to: MAILBOXES[e.box], start: time });
      } else if (e.type === 'crash') {
        if (!e.by || !e.victim) impact = time;
        const car = e.victim ? before.rivals[e.victim - 1] : before.player;
        wreckModels[e.victim] = car.vehicle;
        effects.push({ type: 'paper', x: e.x, z: e.z, start: time, owner: e.victim });
        for (let i = 1; i < car.tail.length; i += 4) {
          const { x, z } = car.tail[i];
          effects.push({ type: 'paper', x, z, start: time, owner: e.victim });
        }
      } else if (e.type === 'bump' || e.type === 'burn') {
        effects.push({ type: 'spark', x: e.x, z: e.z, start: time });
      }
      if (effects.length > 240) effects.splice(0, effects.length - 240);
    }

    function drawEffects(time) {
      for (let i = effects.length - 1; i >= 0; i--) {
        const fx = effects[i], life = fx.type === 'flight' ? FLIGHT : .57;
        const p = Math.max(0, (time - fx.start) / life);
        if (p >= 1) { effects.splice(i, 1); continue; }
        if (reduced) continue;
        if (fx.type === 'flight') {
          const { from, to } = fx;
          deliveryFlight(from, to, p, airborne);
          deliveryFlight(from, to, Math.max(0, p - .044), wake);
          const dx = airborne.x - wake.x, dz = airborne.z - wake.z, dy = airborne.y - wake.y;
          const span = airborne.distanceTo(wake);
          if (span > .01 && crumbs.count < 640) {
            instance(crumbs, crumbs.count, (airborne.x + wake.x) / 2, (airborne.y + wake.y) / 2,
              (airborne.z + wake.z) / 2, span, .045, .067, '#ffe6a2', -Math.atan2(dz, dx),
              Math.atan2(dy, Math.hypot(dx, dz)));
          }
          mail(from, airborne.x, airborne.y, airborne.z, .64 - .26 * p, .23 * Math.sin(p * TAU), 'flight');
          flights++;
        } else {
          const isPaper = fx.type === 'paper';
          for (let j = 0; j < (low ? 5 : 9) && crumbs.count < 640; j++) {
            const angle = j * 2.39996 + fx.x * .9, radius = .48 + (1.6 + j % 3 * .8) * p;
            const ink = isPaper ? (j % 3 ? '#fff2da' : CAR_COLORS[fx.owner]) : j % 2 ? '#ffed83' : '#ff903e';
            instance(crumbs, crumbs.count, fx.x + Math.cos(angle) * radius, .72 + 8 * p * (1 - p),
              fx.z + Math.sin(angle) * radius, .38 * (1 - p), .06, .20 * (1 - p), ink, angle + p * 4, p * 6);
            if (isPaper) paper++;
          }
        }
      }
    }

    function draw(previous, current, alpha, playing = true) {
      const w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      if (width !== w || height !== h) {
        width = w; height = h; renderer.setSize(w, h, false); view.fit(w, h);
      }
      reduced = isReduced();
      const time = lerp(previous.tick, current.tick, alpha) * STEP;
      const dt = Math.max(0, Math.min(.25, time - (lastTime ?? time - STEP)));
      lastTime = time;
      const target = Number(current.player.boosting && !reduced);
      boostZoom = reduced ? 0 : lerp(boostZoom, target, 1 - Math.exp(-dt * 13));
      const impactAge = time - impact;
      const shake = !reduced && impactAge >= 0 && impactAge < .24 ? Math.sin(impactAge * 100) * .28 * (1 - impactAge / .24) : 0;
      const overview = reduced ? Number(time < 2) : 1 - T.MathUtils.smoothstep(time, 1.8, 4);
      view.follow(previous.player, current.player, alpha, overview, boostZoom, shake);
      revealTrain(view.camera, current.player);
      sky.color.copy(day); pavement.color.copy(white);
      if (current.rush) { tint.set('#ffbb8c'); sky.color.lerp(tint, .37); pavement.color.lerp(tint, .22); }
      driftSparks = paper = flights = stars.count = 0;
      ghosts.count = outline.count = letters.count = glows.count = shadows.count = crumbs.count = rings.count = 0;
      for (const group of goldEnvelopes.values()) group.count = 0;
      liveMail.length = 0;
      haloRadius = goldHaloRadius(time, reduced);
      fleet.begin(); plates.begin();
      const ground = transitions.update(current.letters, time);
      for (const m of current.letters) {
        const birth = reduced ? 1 : ground.birth(m.id);
        const bob = reduced ? 0 : Math.sin(time * 2.4 + m.id) * .05;
        const y = (m.gold ? .74 : .52) * birth + Math.sin(birth * Math.PI) * .64 + bob;
        mail(m, m.x, y, m.z, STREET_MAIL_SCALE * (.18 + birth * .82), Math.sin(m.id) * .19);
        if (!m.gold) spot(glows, m.x, m.z, 1.9 * birth, 1.45 * birth, INKS[m.bag]);
      }
      for (const { letter: m, opacity } of ground.fading) {
        if (ghosts.count >= 64) break;
        const scale = STREET_MAIL_SCALE * (reduced ? 1 : .2 + .8 * opacity);
        alphaValues.setX(ghosts.count, opacity);
        instance(ghosts, ghosts.count, m.x, .52, m.z, scale * 1.38, scale, scale, INKS[m.bag], Math.sin(m.id) * .19);
      }
      if (ghosts.count) alphaValues.needsUpdate = true;
      for (const m of current.scattered) {
        const age = Math.max(0, time - m.dropped * STEP), p = Math.min(1, age / .46);
        const pop = reduced ? 0 : Math.sin(Math.PI * p);
        const yaw = scatterYaw(m.id);
        mail(m, m.x + pop * Math.cos(m.id) * .5, .34 + pop * 1.2, m.z + pop * Math.sin(m.id) * .5, .64, yaw + pop * .5);
      }
      if (playing) obstacles.length = 0;
      carParts(previous.player, current.player, alpha, time, current.ranking, playing);
      current.rivals.forEach((car, i) => carParts(previous.rivals[i] ?? car, car, alpha, time, current.ranking, playing));
      drawEffects(time);
      boxes.update(current, time, pulses, reduced);
      night.update({ time, ice: Boolean(winter?.enabled()) });
      renderer.render(scene, view.camera);
      if (playing) return { ...playerBounds.pixels(width, height), obstacles };
    }

    function direction(clientX, clientY, player) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return view.direction((clientX - rect.left) * 2 / rect.width - 1,
        1 - (clientY - rect.top) * 2 / rect.height, player);
    }

    function reset() {
      effects.length = liveMail.length = 0; pulses.fill(-Infinity); releaseTier.fill(0); wreckModels.fill(0);
      impact = -1; boostZoom = 0; lastTime = null; transitions.reset();
    }
    reset();
    return { canvas, draw, event, project: view.project, liveMail: () => liveMail, direction, reset, dispose,
      stats() { const { calls, triangles } = renderer.info.render; return { calls, triangles, quality, night: night.active, time: lastTime, fov: view.camera.fov, driftSparks, flights, paper, fading: ghosts.count }; } };
  }
}
