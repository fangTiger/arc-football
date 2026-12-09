import { createAmbient, work } from '../ambient.js';
import * as THREE from 'three';
import { activeKeyHint } from '../key-hints.js';
import { bus } from '../../bus.js';
import { formatSummaryAmount } from '../amount.js';
import { t } from '../../world/i18n-city.js';
import { cameraFollow } from '../camera-follow.js';
import { canvasTexture, createGlow, VENUE_GRADE } from '../scene-kit.js';
import { buildHall, COUNTERS, DOOR_X, placard } from './hall.js';
import { buildBoard } from './board.js';
import { EQUIPMENT_MS, settlementCounter } from './settlement-props.js';
import { counterLabels } from './hud.js';
import { fxReport, seatText } from './report.js';
import { summarize, PERIOD_MS, LANTERN_MS, visibleLanterns } from './rules.js';

const { Vector3, MathUtils } = THREE;
const grade = { ...VENUE_GRADE, exposure: 1.03, bloom: [.44, .32, .86], contrast: 1.06 };
const sound = kind => bus.emit('fx:sound', kind);

function disposeScene(scene) {
  const resources = new Set();
  scene.traverse(object => {
    if (object.isInstancedMesh) object.dispose();
    if (object.geometry) resources.add(object.geometry);
    if (object.material) {
      resources.add(object.material);
      for (const value of Object.values(object.material)) if (value?.isTexture) resources.add(value);
    }
  });
  resources.forEach(resource => resource.dispose());
  scene.clear();
}

function buildLanterns(scene, markTransaction) {
  const paper = canvasTexture(256, 128, (ctx, w, h) => {
    const light = ctx.createLinearGradient(0, 0, 0, h);
    light.addColorStop(0, '#cb6637');
    light.addColorStop(.45, '#ffd795');
    light.addColorStop(.62, '#ffe5af');
    light.addColorStop(1, '#de854a');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#81452255';
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 2, h);
  }).texture;
  const body = new THREE.SphereGeometry(1, 16, 10).scale(.41, .5, .41);
  const frame = new THREE.CylinderGeometry(.32, .32, .11, 16);
  const threads = [];
  for (let i = -3; i <= 3; i++) threads.push(0, -.51, 0, i * .032, -.92 + Math.abs(i) * .016, .025);
  const fringe = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(threads, 3));
  const cord = new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute([0, 0, .2, 0, -.17, .26], 3));
  const slots = Array.from({ length: 15 }, () => {
    const root = new THREE.Group();
    scene.add(root);
    const glow = new THREE.Mesh(body, new THREE.MeshBasicMaterial({
      map: paper, color: new THREE.Color(1.85, 1.45, 1.12), toneMapped: false, transparent: true,
    }));
    const wood = new THREE.MeshStandardMaterial({ color: '#66381f', roughness: .82, transparent: true });
    const upper = new THREE.Mesh(frame, wood), lower = new THREE.Mesh(frame, wood);
    upper.position.y = .44;
    lower.position.y = -.44;
    const tassel = new THREE.LineSegments(fringe, new THREE.LineBasicMaterial({ color: '#d75837', transparent: true }));
    const tag = placard(root, { x: 0, y: -.75, z: .26, width: 1.05, height: .26, resolution: 384,
      ink: '#472318', fill: '#ffe8bd' });
    const hanger = new THREE.LineSegments(cord, new THREE.LineBasicMaterial({ color: '#9b542c', transparent: true }));
    hanger.position.y = -.48;
    // 纸签和木框共用透明度，流苏只出现在大灯笼上。
    root.add(glow, upper, lower, tassel, hanger);
    root.visible = false;
    return { root, glow, wood, tassel, tag, hanger };
  });

  return (rows, now, focus) => {
    const visible = [];
    let focused = false;
    slots.forEach((slot, i) => {
      const { root, glow, wood, tassel, tag, hanger } = slot;
      const row = rows[i];
      root.visible = !!row;
      if (!row) return;
      const { large, overflow, until, amount } = row;
      const phase = MathUtils.clamp(1 - (until - now) / LANTERN_MS, 0, 1);
      const spread = Math.min(1, phase * 4.8);
      const lane = overflow ? 3.25 : (i % 5) - 2;
      const level = overflow ? 0 : Math.floor(i / 5);
      const scale = large || overflow ? Math.cbrt(2) : 1;
      root.scale.setScalar(scale);
      root.position.set(DOOR_X - 5.1 * phase + lane * spread * 1.04,
        2.7 + 1.55 * Math.sin(phase * Math.PI / 2) + level * spread * .24,
        -3.15 + 9.7 * phase - level * spread * 1.33 + lane * spread * .18);
      root.rotation.z = Math.sin(phase * Math.PI * 3 + i * 1.4) * .12;
      const fade = MathUtils.smoothstep(phase, 0, .12) * (1 - MathUtils.smoothstep(phase, .74, 1));
      glow.material.opacity = wood.opacity = tag.mesh.material.opacity = tassel.material.opacity = hanger.material.opacity = fade;
      tassel.visible = large && !overflow;
      tag.mesh.position.y = tassel.visible ? -1.04 : -.75;
      // 大灯笼纸签挂在流苏下方。
      hanger.scale.y = tassel.visible ? 2.55 : 1;
      if (slot.amount !== amount || slot.overflow !== overflow) {
        slot.label = overflow ? '+' + overflow : formatSummaryAmount(amount) + ' EURC';
        tag.paint(slot.label);
        slot.amount = amount;
        slot.overflow = overflow;
      }
      if (large && !overflow && focus && !focused) {
        focus.copy(root.position);
        focused = true;
      }
      if (!overflow && fade > .6 && phase < .64) markTransaction(row, root.position, large ? 74 : 50);
      visible.push({ large, overflow: overflow ?? 0, label: slot.label, scale });
    });
    return visible;
  };
}

export function createInterior({ markTransaction, engine, showReport, showDetail, net, runtime }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#201e18');
  scene.fog = new THREE.FogExp2('#211e19', .009);
  const hall = buildHall(scene);
  scene.add(new THREE.HemisphereLight('#f1dfbd', '#6c675d', 1.86));
  const light = new THREE.DirectionalLight('#f6d6a2', 2.2);
  light.position.set(-5, 8, 12);
  scene.add(light);
  const fill = new THREE.DirectionalLight('#bdd6d6', .74);
  fill.position.set(11, 5, -2);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(47, innerWidth / innerHeight, .12, 60);
  const home = new Vector3(.3, 3.89, 15.7), look = new Vector3(.22, 4.43, -2.75);
  camera.position.copy(home);
  camera.lookAt(look);
  let environment;
  if (engine.webgl) {
    const pmrem = new THREE.PMREMGenerator(engine.renderer);
    environment = pmrem.fromScene(scene, .055, .1, 75, { size: 64, position: new Vector3(-1, 3.2, 4) });
    pmrem.dispose();
    scene.environment = environment.texture;
    scene.environmentIntensity = .57;
  }

  const board = buildBoard(scene);
  const signs = COUNTERS.map(x => placard(scene, { x, y: .62, z: .663, width: 2.06, height: .34 }));
  const euro = placard(scene, { x: DOOR_X, y: 4.41, z: -3.22, width: 3.24, height: .55, ink: '#ace5ea' });
  const lamps = Array.from({ length: 8 }, (_, i) => placard(scene, {
    x: -5.8 + i * 1.62, y: 7.7, z: -4.05 + ((i - 3.5) / 3.5) ** 2 * .77,
    width: 1.51, height: .43, resolution: 384,
  }));
  const approvalSign = placard(scene, { x: DOOR_X, y: 3.53, z: -2.93, width: 3.8, height: .62, ink: '#ffe2a3', fill: '#532e19' });
  approvalSign.mesh.visible = false;
  const card = placard(scene, { x: 0, y: 0, z: 0, width: .94, height: .63, resolution: 512, ink: '#3e270c', fill: '#ffe8ad' });
  const glow = createGlow('#ffbf6b', { size: 2.28, opacity: .57 });
  scene.add(glow);
  card.mesh.visible = glow.visible = false;
  const lanterns = buildLanterns(scene, markTransaction);
  const lanternFocus = new URLSearchParams(location.search).get('capture') === 'fx-lantern' ? new Vector3() : null;
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  let state, summary, bounds, minute, animation, actionAt = -Infinity, pushedAt = -Infinity, currentSeat;
  let cardQueue = [], lastCard, renderedLanterns = [], active = false, handlers, printedSeat, visibleStage;
  const canvas = engine.renderer.domElement;
  const equipmentStarted = COUNTERS.map(() => -Infinity);
  const equipmentPending = COUNTERS.map(() => 0);
  let displayedRate;

  // 各队位沿现有隔离栏排开。柜台前横向通道和右侧门廊留空。
  const slots = Array.from({ length: 5 }, (_, i) => [2.87, .03, 2.25 + i * 1.08]);
  const door = [DOOR_X, .03, -5.52];
  const line = slots.map((at, i) => ({ position: at, slot: i, route: [], yaw: Math.PI / 2 }));
  let idle = false, idleSeconds = 0;
  let serving, counter = 2, rest = 1.6, activeCounter = -1;
  const matches = (position, at) => position.distanceToSquared(queuePoint.set(...at)) < .0016;
  const queuePoint = new Vector3();
  function leaveCounter(person, position) {
    person.dwell = 0;
    person.leaving = true;
    person.route = [[position.x, .03, 1.54], [5.37, .03, 1.54], [DOOR_X, .03, .32],
      door, [DOOR_X, .03, .32], [5.42, .03, 1.54], [5.1, .03, 7.45],
      [2.87, .03, 7.45], slots.at(-1)];
  }
  function lineStep(person, position, dt) {
    let recast = false;
    if (person.route.length && matches(position, person.route[0])) {
      recast = person.route[0] === door;
      person.route.shift();
      if (!person.route.length && person === serving) {
        if (person.leaving) {
          person.leaving = false;
          person.slot = line.length - 1;
          serving = null;
          rest = 1.5;
        } else {
          person.dwell = 2.1;
          person.yaw = Math.PI / 2;
        }
      }
    }
    if (person === serving && person.dwell > 0) {
      person.dwell -= dt;
      if (person.dwell <= 0) leaveCounter(person, position);
    }
    if (person === serving && activeCounter === counter && !person.leaving) leaveCounter(person, position);
    if (person.slot === 0 && !serving && matches(position, slots[0])) {
      rest -= dt;
      if (rest <= 0) {
        const available = [3, 2, 1, 0].filter(index => index !== activeCounter);
        counter = available[0];
        serving = person;
        person.slot = -1;
        person.route = [[2.87, .03, 1.51], [COUNTERS[counter], .03, 1.51], [COUNTERS[counter], .03, 1.2]];
        for (const entry of line) if (entry !== person) entry.slot--;
      }
    }
    return { at: person.route[0] ?? (person === serving ? [COUNTERS[counter], .03, 1.2] : slots[person.slot]),
      action: person.dwell > 0 ? 'write' : 'wait', yaw: person.yaw, recast };
  }
  function trackLine(person, index, position, dt) {
    if (person.reset) {
      person.reset = false;
      return { at: slots[index], action: 'wait', yaw: person.yaw, snap: true };
    }
    if (!idle) return lineStep(person, position, dt);
    if (index < 2) return { at: slots[index], action: 'wait', yaw: person.yaw };
    if (!person.route.length && idleSeconds >= (line.length - 1 - index) * 1.3) {
      person.route = [[3.50, .03, position.z], [3.50, .03, 1.54], [5.37, .03, 1.54],
        [DOOR_X, .03, .32], door];
    }
    if (person.route.length && matches(position, person.route[0])) {
      person.hidden = person.route.shift() === door;
    }
    return { at: person.route[0] ?? person.position, action: 'wait', yaw: person.yaw };
  }

  const ambient = createAmbient({ scene, seed: 351, baseline: 16, minimum: 9,
    recent: () => state?.settlements ?? [],
    actors: [
      ...COUNTERS.map((x, i) => ({ scale: 1.27,
        chooseAction: (action, clock) => idle ? ['read', 'sip', 'sort'][(Math.floor(clock / 5) + i) % 3] : action,
        held: [
          ['read', 'box', [.32, .016, .26], '#c6bba3'],
          ['sip', 'round', [.11, .13, .11], '#a09d80'],
          ['sort', 'box', [.19, .014, .12], '#ad9f88'],
        ],
        loop: [
        work('write', [x + .08, .22, -1.28], -Math.PI / 2),
        work('operate', [x + .08, .22, -1.28], -Math.PI / 2, [1.65 + i * .12, 2.7]),
      ] })),
      ...line.map((person, index) => ({
        speed: 1.92, loop: [work('wait', person.position, person.yaw)],
        visible: () => !person.hidden,
        track: (position, dt) => trackLine(person, index, position, dt),
      })),
      { scale: .95, loop: [work('sit', [-10.23, .02, 9.32], 0)] },
    ],
  });

  function timePaint(now, force = false) {
    const tick = Math.floor(now / 60_000);
    const rate = state?.latest?.rate;
    if (force || tick !== minute) hall.paintClock(now);
    if (force || tick !== minute || rate !== displayedRate) {
      hall.paintWallDisplays(now, rate);
      displayedRate = rate;
    }
    minute = tick;
    board.paint(summary, !!state?.replay, state?.latest && Math.max(0, Math.floor((now - state.latest.at) / 60_000)), force);
  }

  function paintSeats() {
    const used = state?.seats.size ?? 0;
    lamps.forEach((lamp, index) => {
      const seat = String.fromCharCode(65 + index), occupied = index < used;
      const hit = seat === currentSeat;
      lamp.paint(seatText(seat), hit ? '#201a13' : occupied ? '#ecd29d' : '#b5ab8d',
        hit ? '#f4c66d' : occupied ? '#3e3926' : '#162323');
    });
    printedSeat = currentSeat;
  }

  function captureCard(action, ms) {
    animation = action;
    actionAt = ms;
    visibleStage = action.counter;
    lastCard = action;
    card.paint('#' + action.tradeId);
    card.mesh.visible = glow.visible = true;
  }

  function localize() {
    signs.forEach((sign, i) => sign.paint(t(counterLabels[i])));
    euro.paint(t('fxEurc'));
    approvalSign.paint(t('cityHintFx'));
    paintSeats();
    timePaint(Date.now(), true);
  }

  return {
    scene, camera, ambient, grade,
    setQuiet({ idle: value }) {
      if (idle === value) return;
      idle = value;
      idleSeconds = 0;
      serving = null;
      rest = 1.5;
      line.forEach((person, index) => {
        person.slot = index;
        person.dwell = 0;
        person.leaving = false;
        person.route = [];
        // 回填也会更新空闲判定，恢复队位时不播放进场动作。
        person.reset = !idle;
        person.hidden = false;
      });
    },
    apply(actions, next, { active: running }) {
      state = next;
      const now = Date.now(), ms = performance.now();
      const start = Math.floor(now / PERIOD_MS) * PERIOD_MS;
      if (!bounds || bounds.start !== start || next.settlements !== bounds.settlements) {
        bounds = { start, end: start + PERIOD_MS, settlements: next.settlements };
        summary = summarize(next, bounds);
      }
      const real = actions.filter(action => action.animate !== false);
      const settlements = real.filter(action => action.kind === 'settlement');
      const observed = settlements.at(-1);
      if (running && observed) {
        for (const settlement of settlements) {
          const index = settlementCounter(settlement);
          if (index !== null) equipmentPending[index]++;
        }
        pushedAt = ms;
        currentSeat = next.trades.get(observed.tradeId)?.seat;
        sound('settle');
      }
      const liveCounters = real.filter(action => action.kind === 'counter');
      if (running && liveCounters.length) {
        cardQueue.push(...liveCounters);
        cardQueue = cardQueue.slice(-24);
      }
      const animate = running && (!!observed || actions.some(action => action.kind === 'replay'));
      board.setPrice((next.replay ?? next.latest)?.rate, ms, animate);
      timePaint(now);
      if (currentSeat !== printedSeat || actions.some(action => action.kind === 'counter')) paintSeats();
    },
    update(dt, ms) {
      if (idle) idleSeconds += Math.min(.1, dt);
      const time = ms / 1000, now = Date.now();
      approvalSign.mesh.visible = Boolean(activeKeyHint('fx', now));
      // 同一柜台逐笔出票，后到的结算不打断已在吐出的凭条。
      equipmentPending.forEach((pending, i) => {
        if (pending > 0 && ms - equipmentStarted[i] >= EQUIPMENT_MS) {
          equipmentStarted[i] = ms;
          equipmentPending[i]--;
        }
      });
      hall.frameEquipment(ms, equipmentStarted);
      const sinceAction = ms - actionAt;
      if (cardQueue.length && (!animation || sinceAction > 1070)) captureCard(cardQueue.shift(), ms);
      activeCounter = animation && sinceAction < 1070 ? animation.counter - 1 : -1;
      if (animation) {
        const x = COUNTERS[animation.counter - 1];
        const from = animation.from ? COUNTERS[animation.from - 1] : x;
        const move = MathUtils.smoothstep(ms - actionAt, 0, 660);
        card.mesh.position.set(MathUtils.lerp(from, x, move), 1.84 + .32 * Math.sin(move * Math.PI),
          .41 + .17 * Math.sin(time * 2.1));
        card.mesh.rotation.set(-.12, .18 * Math.sin(time * 1.4), -.13 * (1 - move));
        glow.position.copy(card.mesh.position).z -= .06;
        if (ms - actionAt > 7500) {
          animation = lastCard = null; visibleStage = undefined;
          card.mesh.visible = glow.visible = false;
        }
      }

      if (animation && ms - actionAt < 3200) markTransaction(animation, card.mesh.position, 60);
      board.frame(ms, () => { if (active) sound('flip'); });
      renderedLanterns = lanterns(visibleLanterns(state?.lanterns.filter(row => row.until > now) ?? []), now, lanternFocus);

      const pushAge = ms - pushedAt;
      const push = cameraFollow.get() && pushAge < 2400 ? Math.sin(Math.PI * MathUtils.smoothstep(pushAge, 0, 2400)) : 0;
      camera.position.copy(home);
      camera.position.x += .16 * Math.sin(time * .35) - push * .52;
      camera.position.y += .07 * Math.sin(time * .51) + push * .4;
      camera.position.z += .16 * Math.cos(time * .31) - push * 1.72;
      camera.lookAt(look.x - push * .89, look.y + push * .48, look.z);
      if (lanternFocus && renderedLanterns.some(row => row.large && !row.overflow)) {
        camera.position.set(lanternFocus.x - .95, lanternFocus.y + .24, lanternFocus.z + 3.65);
        camera.lookAt(lanternFocus.x, lanternFocus.y - .22, lanternFocus.z);
      }
      if (currentSeat && pushAge > 3200) { currentSeat = undefined; paintSeats(); }
      const ratio = innerWidth / innerHeight;
      if (camera.aspect !== ratio) { camera.aspect = ratio; camera.updateProjectionMatrix(); }
    },
    localize,
    snapshot: (bounds, state) => summarize(state, bounds),
    roll(snapshot) { runtime.report = () => showReport(fxReport(snapshot, net)); },
    resume() {
      active = true;
      handlers = new AbortController();
      canvas?.addEventListener('click', event => {
        if (!lastCard || !card.mesh.visible) return;
        const rect = canvas.getBoundingClientRect();
        pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
        ray.setFromCamera(pointer, camera);
        if (ray.intersectObject(card.mesh).length) showDetail(lastCard);
      }, { signal: handlers.signal });
    },
    suspend() {
      active = false;
      handlers?.abort();
      cardQueue = [];
      equipmentStarted.fill(-Infinity);
      equipmentPending.fill(0);
    },
    dispose() { handlers?.abort(); environment?.dispose(); disposeScene(scene); },
    stats: () => ({ counter: visibleStage, card: lastCard?.tradeId, flipping: board.turning, replayLabel: board.replayLabel, lanterns: renderedLanterns.length,
      lanternDetails: renderedLanterns, seat: currentSeat }),
  };
}
