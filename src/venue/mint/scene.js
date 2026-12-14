import { pickPoint, pickTarget } from '../interact.js';
import { createAmbient, patrol, walk, work } from '../ambient.js';
import { formatSummaryAmount as formatAmount } from '../amount.js';
import { mintLane, reasonForAction } from './reasons.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { rng } from '../../render/textures.js';
import { lang, t } from '../../world/i18n-city.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { advanceCoinBelt, createActionQueue } from './animation.js';
import { MINT_SHIFT_MS } from './config.js';
import { cameraFollow, shiftNumber } from './hud.js';
import { addMintProps } from './props.js';
import { buildShiftReport, summarizeMintShift } from './report.js';
import {
  BACK, BELT_V, BELT_Y, CHUTE, CROSS, EURC, FURN, HOLES, PRESS, addWindowLight, buildHall, buildMachines,
  buildParticles, coinFace, drawBoard, drawLed, milled, paintDial, readout,
} from './workshop.js';

const { Vector3, MathUtils } = THREE;
const { clamp, damp, smoothstep } = MathUtils;
const view = (position, target, fov) => ({ position: new Vector3(...position), target: new Vector3(...target), fov });
const overview = view([-7.3, 11.1, 35.5], [-3.0, 8.9, -7.8], 60);
const shots = {
  press: view([-9.8, 6.5, 11.6], [-12.3, 5.8, -3.8], 52),
  furnace: view([8.6, 8, 11], [12.8, 6.5, -7], 46),
  EURC: view([17, 5.5, 10.4], [20.8, 3, -2.2], 43),
};
const at = action => action.symbol === 'EURC' ? EURC : action.type === 'press' ? PRESS : FURN;
const exits = Object.fromEntries(Object.entries(HOLES).map(([lane, x]) => [lane, x - .55]));
const impact = .24;

export function isMintPropOccluded(scene, eye, center) {
  scene.updateMatrixWorld(true);
  const direction = center.clone().sub(eye);
  const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length());
  const solids = [];
  scene.traverseVisible(object => {
    if (object.isMesh && object.material.depthWrite) solids.push(object);
  });
  const first = ray.intersectObjects(solids, false)[0];
  for (let object = first?.object; object; object = object.parent) {
    if (object.name === 'mint-props') return true;
  }
  return false;
}

function checkPropOcclusion(scene) {
  const centers = {
    press: PRESS.clone().setY(2.38),
    furnace: FURN.clone().setY(4.4),
    EURC: EURC.clone().setY(2.1),
  };
  return {
    overview: Object.values(centers).some(center => isMintPropOccluded(scene, overview.position, center)),
    ...Object.fromEntries(Object.entries(shots).map(([name, shot]) =>
      [name, isMintPropOccluded(scene, shot.position, centers[name])])),
  };
}

function coinBatch(scene, symbol) {
  const geometry = new THREE.CylinderGeometry(.31, .31, .09, 20);
  const side = new THREE.MeshStandardMaterial({ map: milled(), metalness: .85, roughness: .30 });
  const face = new THREE.MeshStandardMaterial({ map: coinFace(symbol), metalness: .8, roughness: .26, envMapIntensity: 1.8 });
  const mesh = new THREE.InstancedMesh(geometry, [side, face, face], 640);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  return { mesh, links: [] };
}

function clearResources(scene) {
  const resources = new Set();
  scene.traverse(object => {
    if (object.isInstancedMesh) object.dispose();
    if (object.shadow) object.shadow.dispose();
    if (object.geometry) resources.add(object.geometry);
    for (const material of [object.material].flat()) {
      if (!material) continue;
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
  scene.clear();
}

export function createInterior({ markTransaction, engine, showReport, showDetail, showTab, net, runtime }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#111318');
  scene.fog = new THREE.FogExp2('#1a222e', .009);
  // 灯具、屋架和高窗都进入反射预滤波，环境贴图只在挂载时生成。
  const hall = buildHall(scene), machines = buildMachines(scene, hall);
  addMintProps(scene, BACK);
  const propOcclusion = checkPropOcclusion(scene);
  const renderer = engine.renderer;
  const camera = new THREE.PerspectiveCamera(overview.fov, innerWidth / innerHeight, .12, 125);
  const previousShadow = hall.shadow.castShadow;
  hall.shadow.castShadow = false;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(scene, .025, .1, 100, { size: 128, position: new Vector3(0, 2.5, -4) });
  pmrem.dispose();
  hall.shadow.castShadow = previousShadow;
  scene.environment = environment.texture;
  scene.environmentIntensity = .67;

  const cool = new THREE.DirectionalLight('#9ab5d3', 1.2);
  cool.position.set(8, 11, 17);
  scene.add(cool);
  addWindowLight(scene);
  const pressDesk = [-16.9, .01, .28], pickup = [-11.05, .01, .87];
  const cartPath = [[-14, .01, 5.4], [-7.4, .01, 5.4], [1.3, .01, 5.4]];
  const record = [-18, .01, 6.3];
  const records = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.06, 1.8),
    new THREE.MeshStandardMaterial({ color: '#454044', roughness: .72 }));
  records.position.set(-17.1, .53, 6.3);
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(.40, .015, .31),
    new THREE.MeshStandardMaterial({ color: '#cfc5a7', roughness: .89 }));
  sheet.position.set(-17.42, 1.07, 6.3);
  scene.add(records, sheet);
  const ambient = createAmbient({ scene, seed: 31, minimum: 5, baseline: 12,
    recent: () => state?.recentActions ?? [],
    actors: [
      { uniform: true, scale: 1.2, loop: [work('operate', pressDesk, 1.62), work('write', pressDesk, 1.62)] },
      { uniform: true, scale: 1.2, loop: [work('operate', pickup, 1.57), work('carry', pickup, 1.57)] },
      { uniform: true, scale: 1.14, speed: 1.4,
        loop: patrol([-8.4, .01, 1.26], [-4.3, .01, 1.26], [-.8, .01, 1.26]) },
      { uniform: true, scale: 1.08, prop: 'cart', loop: [
        { ...walk(...cartPath), action: 'push' }, { ...walk(...cartPath.toReversed()), action: 'push' },
      ] },
      { uniform: true, scale: 1.12, loop: [work('write', record, 0)] },
      { uniform: true, prop: 'box', loop: patrol([8, .02, 7.7], [13, .02, 7.4], [16.5, .02, 6.2])
        .map(step => ({ ...step, action: 'carry' })) },
    ],
  });

  const queue = createActionQueue(), batches = { USDC: coinBatch(scene, 'USDC'), EURC: coinBatch(scene, 'EURC') };
  const facilityRoots = new Map(machines.facilities.map(([id, root]) => [root, id]));
  const fixedTargets = [...facilityRoots.keys(), ...machines.beltTargets.keys()];
  const steam = buildParticles(scene, 'steam', 240), sparks = buildParticles(scene, 'spark', 220);
  const heat = buildParticles(scene, 'heat', 36);
  const effects = [], flying = [], particles = [];
  const random = rng(415), actor = new THREE.Object3D();
  const highlight = new Vector3();
  const target = new Vector3(), offset = new Vector3();
  const canvas = renderer.domElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let active, state, lastBatch, lastBoard, lastLed, lastRead, lastTime;
  let time = 0, played = 0, shiftAt = -Infinity, director, incomingPointer, yaw = 0, pitch = 0;
  runtime.animation = () => ({ played, queued: queue.size, effects: effects.length, coins: flying.length });

  function localize() {
    lastBoard = lastLed = lastRead = undefined;
    machines.dial.userData.redraw(paintDial);
  }

  function apply(actions, next, { active: visible } = {}) {
    state = next;
    if (lastBatch == null) lastBatch = state?.recentActions.at(-1)?.at;
    if (visible && actions.length) {
      queue.add(actions, runtime.mergeActions);
    }
    for (const action of actions) {
      lastBatch = Math.max(lastBatch ?? 0, action.at);
    }
  }

  function snapshot(bounds, current) {
    if (current.shift.start === bounds.start && current.shift.actions.length) {
      return summarizeMintShift(current.shift);
    }
  }

  function roll(report) {
    shiftAt = time;
    director = null;
    lastBoard = undefined;
    runtime.report = { ...report, open: () => showReport(() => buildShiftReport(report, { lang: lang(), net })) };
    bus.emit('mint:sound', 'shift');
    const origin = hall.whistle.position.clone().add(new Vector3(0, .4, .1));
    puff(origin, 34, 2.3, 5.5, 1.6);
  }

  function puff(origin, count, life, rise, scatter) {
    for (let i = 0; i < count; i++) {
      const velocity = new Vector3((random() - .5) * scatter, rise * (.6 + .65 * random()), (random() - .5) * scatter);
      particles.push({ origin, velocity, at: time + random() * .42, life: life * (.7 + random() * .55), kind: 'steam' });
    }
  }

  function startCoins(action) {
    const euro = action.symbol === 'EURC';
    const origin = euro ? new Vector3(EURC.x, 3.18, EURC.z + .4) : CHUTE[0];
    const hub = euro ? new Vector3(EURC.x - 1.5, BELT_Y + .07, CROSS.z)
      : new Vector3(CHUTE[1].x, BELT_Y + .07, CHUTE[1].z);
    const slide = euro ? .8 : .58;
    let emission = 0;
    for (const run of action.coinRuns ?? [action]) {
      for (let i = 0; i < run.coins; i++) {
        const starts = time + emission++ * .14;
        flying.push({ action: run, origin, hub, starts, slide, x: hub.x, depth: 0,
          lateral: (random() - .5) * .52, angle: random() * Math.PI });
      }
    }
  }

  function updateCoins(dt) {
    for (const batch of Object.values(batches)) { batch.mesh.count = 0; batch.links.length = 0; }
    for (let i = flying.length - 1; i >= 0; i--) {
      const coin = flying[i], age = time - coin.starts;
      if (age < 0) continue;
      const { action, hub, origin, slide, lateral, angle } = coin;
      let tilt = .04;
      if (age < slide) {
        const progress = age / slide;
        actor.position.lerpVectors(origin, hub, progress);
        actor.position.y += Math.sin(progress * Math.PI) * (.65 + angle * .12);
        actor.position.x += lateral;
        tilt = Math.sin(progress * Math.PI) * angle;
      } else {
        // 进入支线前允许按最新原因从当前位置改道，保留本帧到达分岔后剩余的路程。
        const lane = coin.lane ?? mintLane(reasonForAction(action, state).reason);
        advanceCoinBelt(coin, lane, exits, Math.min(dt, age - slide) * BELT_V * 1.7);
        actor.position.set(coin.x, hub.y, hub.z + lateral - coin.depth);
        if (actor.position.z < BACK - 1) { flying.splice(i, 1); continue; }
      }
      actor.rotation.set(tilt, angle, tilt * .3);
      actor.updateMatrix();
      const { mesh, links } = batches[action.symbol];
      if (mesh.count >= mesh.instanceMatrix.count) continue;
      mesh.setMatrixAt(mesh.count++, actor.matrix);
      links.push(action);
    }
    for (const { mesh } of Object.values(batches)) mesh.instanceMatrix.needsUpdate = true;
  }

  function activate(action) {
    played++;
    // 工位和压印设备之间只跨一步，沿设备外侧的检修通道进出。
    const station = at(action);
    if (station === PRESS) ambient.assist(pressDesk, 1.62, 2.2, [0]);
    director = { shot: shots[action.symbol === 'EURC' ? 'EURC' : action.type], at: time };
    for (const part of action.parts?.values() ?? [action]) {
      effects.push({ action: part, start: time, fired: false });
    }
  }

  function fire(effect) {
    effect.fired = true;
    const action = effect.action;
    bus.emit('mint:sound', action.type);
    if (action.type === 'press') startCoins(action);
    const origin = at(action).clone().add(new Vector3(0, action.symbol === 'EURC' ? 3.15 : action.type === 'press' ? 2.55 : 5.65, .7));
    puff(origin, 16, 1.45, 2.1, 4.4);
    for (let i = 0; i < 24; i++) {
      const velocity = new Vector3((random() - .5) * 10, 1.4 + random() * 4, (random() - .5) * 6);
      particles.push({ origin, velocity, at: time, life: .36 + random() * .43, kind: 'spark' });
    }
  }

  function updateEffects(dt) {
    let ram = 0, flash = 0, blue = 0, euro = 0, blueLink, euroLink;
    let blueHeight = 0, euroHeight = 0;
    heat.begin();
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i], { action } = effect, age = time - effect.start;
      const pressing = action.type === 'press';
      const duration = pressing ? 1.35 : 3.2;
      if (age > duration) { effects.splice(i, 1); continue; }
      if (age >= impact && !effect.fired) fire(effect);
      const pulse = smoothstep(age, impact, .56) * (1 - smoothstep(age, .9, duration));
      if (action.symbol === 'EURC') {
        if (pulse > euro) { euro = pulse; euroHeight = action.flame ?? 1.45; euroLink = action; }
      } else if (pressing) {
        ram = Math.max(ram, age < impact ? (age / impact) ** 2 : 1 - smoothstep(age, impact, .6));
        if (age >= impact) flash = Math.max(flash, Math.exp(-(age - impact) * 9));
      } else if (pulse > blue) {
        blue = pulse; blueHeight = action.flame; blueLink = action;
      }
      const origin = at(action);
      if (pulse > .01) for (let k = 0; k < 6; k++) {
        const q = (age * .7 + k / 6) % 1;
        const lip = action.symbol === 'EURC' ? 3.15 : pressing ? 2.55 : 5.6;
        heat.add(origin.x + Math.sin(k * 2.3 + time * 4) * (1 + q), lip + q * 3,
          origin.z + Math.cos(k * 2.3) * .8, .23 * pulse * (1 - q), .55 + q * 1.5);
      }
    }
    heat.end();
    // 低幅空转保留压头运动，只有真实压印触发闪光和出币。
    const idleStroke = .22 * (.5 - .5 * Math.cos(time * 1.5));
    machines.ram.position.y = MathUtils.lerp(machines.ramTop, machines.ramLow, Math.max(ram, idleStroke));
    machines.fly.rotation.x += dt * (.42 + 2.6 * ram);
    machines.flash.intensity = 180 * flash;
    machines.lamps[1].color.setRGB(ram > .05 ? 3 : .35, .08, .05);
    machines.blueL.intensity = 420 * blue;
    machines.fireL.intensity = 130 * (1 + .08 * Math.sin(time * 8)) * (1 - blue * .46);
    machines.eLight.intensity = 29 + euro * 75;
    machines.flameBlue.visible = machines.flameCore.visible = blue > .01;
    machines.flameBlue.userData.action = blueLink;
    machines.flameE.userData.action = euroLink;
    machines.flameBlue.scale.y = blueHeight * (.45 + blue * .55);
    machines.flameCore.scale.set(.56, machines.flameBlue.scale.y * .65, .56);
    machines.flameE.scale.y = 1.2 + euro * Math.max(0, euroHeight - 1.2);
    machines.flameBlue.material.uniforms.uK.value = blue * 1.06;
    machines.flameCore.material.uniforms.uK.value = blue * .4;
    machines.flameIdle.material.uniforms.uK.value = .56 - blue * .33;
    machines.flameE.material.uniforms.uK.value = .52 + euro * .91;
    for (const flame of [machines.flameIdle, machines.flameBlue, machines.flameCore, machines.flameE]) {
      flame.material.uniforms.uT.value = time;
    }
    machines.molten.uniforms.uT.value = machines.moltenE.uniforms.uT.value = time;
    machines.molten.uniforms.uK.value = .64 + blue * .15;
    machines.belt.offset.y = (machines.belt.offset.y + dt * (.13 + .6 * Number(flying.length > 0))) % 1;
    const switching = time - shiftAt < 3.5;
    hall.beacons.forEach(({ dome, beam }, index) => {
      beam.visible = switching;
      beam.material.opacity = .34;
      beam.parent.rotation.y = time * 7 + index * 2;
      dome.material.color.set(switching ? '#ffb43a' : '#3a2a10').multiplyScalar(switching ? 3 : 1);
    });
    for (const pool of [steam, sparks]) pool.begin();
    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i], age = time - particle.at, progress = age / particle.life;
      if (age < 0) continue;
      if (progress > 1) { particles.splice(i, 1); continue; }
      const { origin, velocity, kind } = particle;
      const spark = kind === 'spark', pool = spark ? sparks : steam;
      pool.add(origin.x + velocity.x * age, origin.y + velocity.y * age - (spark ? 4.9 * age * age : 0),
        origin.z + velocity.z * age, (1 - progress) * (spark ? .95 : .37), spark ? .065 : .38 + progress * 2);
    }
    for (const pool of [steam, sparks, heat]) {
      if (pool !== heat) pool.end();
      pool.pts.material.uniforms.uScale.value = canvas.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    }
  }

  function signs(dt) {
    const now = Date.now(), start = Math.floor(now / MINT_SHIFT_MS) * MINT_SHIFT_MS;
    const shift = state?.shift.start === start ? state.shift.totals.USDC : undefined;
    const net = shift?.net ?? 0, seconds = lastBatch == null ? null : Math.max(0, Math.floor((now - lastBatch) / 1000));
    machines.needle.rotation.z = damp(machines.needle.rotation.z, -clamp(net / 2e6, -1, 1) * 2.36, 5, dt);
    if (net !== lastRead) { readout(machines.read, net); lastRead = net; }
    const wiping = smoothstep(time - shiftAt, 0, .85), wipe = machines.wipe;
    wipe.visible = wiping < 1;
    wipe.material.opacity = .58 * Math.sin(wiping * Math.PI);
    wipe.position.x = -2.2 + 4.4 * wiping;
    const key = [start, net, shift?.minted, shift?.burned, seconds].join(':');
    if (wiping >= .67 && key !== lastBoard) {
      const clock = value => new Date(value).toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      machines.board.userData.redraw((g, w, h) => drawBoard(g, w, h, {
        no: shiftNumber(start), span: clock(start) + '–' + clock(start + MINT_SHIFT_MS),
        mint: shift?.minted ?? 0, burn: shift?.burned ?? 0,
        note: seconds == null ? t('mintNoBatch') : t('mintSince', { n: seconds }),
      }));
      lastBoard = key;
    }
    if ((state?.recentActions ?? null) !== lastLed) {
      lastLed = state?.recentActions ?? null;
      drawLed(machines.led, (lastLed ?? []).filter(action => action.amount >= 50_000).slice(-4).reverse().map(action => [
        `${t(action.type === 'press' ? 'mintPress' : 'mintFurnace')}  ${formatAmount(action.amount)} ${action.symbol}`,
        action.type === 'press' ? '#b8f0b9' : '#abcfff',
      ]));
    }
    machines.led.offset.x = (time * .047) % 1;
  }

  function cameraUpdate(dt, now) {
    const reduced = motion.matches;
    const age = director ? time - director.at : Infinity;
    const strength = director && !reduced && cameraFollow.get()
      ? smoothstep(age, 0, .57) * (1 - smoothstep(age, 2.25, 3.65)) : 0;
    if (!incomingPointer) {
      yaw = damp(yaw, 0, 7, dt);
      pitch = damp(pitch, 0, 7, dt);
    }
    camera.position.copy(overview.position);
    if (strength) camera.position.lerp(director.shot.position, strength);
    if (!reduced) {
      camera.position.x += Math.sin(now / 4200) * .24;
      camera.position.y += Math.sin(now / 2700) * .16;
    }
    target.copy(overview.target);
    if (strength) target.lerp(director.shot.target, strength);
    offset.copy(camera.position).sub(target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    offset.y += pitch * 18;
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
    const fov = strength ? MathUtils.lerp(overview.fov, director.shot.fov, strength) : overview.fov;
    const aspect = innerWidth / innerHeight;
    if (fov !== camera.fov || aspect !== camera.aspect) {
      camera.fov = fov; camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
  }

  function resume() {
    active = new AbortController();
    const { signal } = active;
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || engine.transitioning) return;
      incomingPointer = { x: event.clientX, y: event.clientY, id: event.pointerId, yaw, pitch, moved: false };
      canvas.setPointerCapture(event.pointerId);
    }, { signal });
    canvas.addEventListener('pointermove', event => {
      if (incomingPointer?.id !== event.pointerId) return;
      const x = event.clientX - incomingPointer.x, y = event.clientY - incomingPointer.y;
      incomingPointer.moved ||= Math.hypot(x, y) > 5;
      if (incomingPointer.moved) {
        yaw = clamp(incomingPointer.yaw - x * .0012, -.22, .22);
        pitch = clamp(incomingPointer.pitch - y * .0012, -.12, .12);
      }
    }, { signal });
    canvas.addEventListener('pointerup', event => {
      if (incomingPointer?.id !== event.pointerId) return;
      incomingPointer = null;
    }, { signal });
    canvas.addEventListener('lostpointercapture', () => { incomingPointer = null; }, { signal });
  }

  function suspend() {
    ambient.finishAssistance();
    active?.abort();
    if (incomingPointer && canvas.hasPointerCapture(incomingPointer.id)) canvas.releasePointerCapture(incomingPointer.id);
    incomingPointer = director = null;
    queue.clear();
    effects.length = flying.length = particles.length = 0;
    yaw = pitch = 0;
  }

  function update(dt, now) {
    // 实际帧间隔推进机械，避免掉帧时跳过正在播放的冲程。
    dt = Math.min(dt, .1);
    time += dt;
    if (!engine.transitioning) {
      const action = queue.next(time);
      if (action) activate(action);
    }
    hall.crane.position.z = motion.matches ? -13 : -13 + Math.sin(time * .14) * 5.3;
    cameraUpdate(dt, now);
    updateEffects(dt);
    updateCoins(dt);
    const action = effects.at(-1)?.action;
    if (action) {
      highlight.copy(at(action));
      highlight.z += 2.6;
      markTransaction(action, highlight, 80, action.type === 'press' ? 3.5 : 4.5);
    }
    signs(dt);
    hall.shadow.shadow.autoUpdate = effects.length > 0;
    if (lastTime == null || lastTime !== hall.shadow.shadow.autoUpdate) {
      hall.shadow.shadow.needsUpdate = true;
      lastTime = hall.shadow.shadow.autoUpdate;
    }
  }

  cameraUpdate(0, performance.now());
  const stats = () => ({
    propOcclusion,
    facilityPoints: Object.fromEntries(machines.facilities.filter(([, , anchor]) => anchor)
      .map(([id, , anchor]) => [id, pickPoint(anchor, camera, canvas)])),
  });
  runtime.interiorStats = stats;
  function resolve(hit) {
    const { object, instanceId } = hit;
    if (object === batches.USDC.mesh) return pickTarget(hit, batches.USDC.links[instanceId]);
    if (object === batches.EURC.mesh) return pickTarget(hit, batches.EURC.links[instanceId]);
    if (object.visible && object.userData.action) return pickTarget(hit, object.userData.action);
    const lane = machines.beltTargets.get(object)?.(instanceId);
    if (lane) return { ...pickTarget(hit, lane), fallback: true };
    for (let root = object; root; root = root.parent) {
      const facility = facilityRoots.get(root);
      if (facility) return { ...pickTarget(hit, facility, root), fallback: true };
    }
  }

  function select({ value }) {
    if (typeof value !== 'string') return showDetail(value);
    if (value === 'dial') return showTab(1);
    if (value === 'board') {
      const start = Math.floor(Date.now() / MINT_SHIFT_MS) * MINT_SHIFT_MS;
      const shift = state?.shift.start === start ? state.shift : undefined;
      const data = summarizeMintShift(shift, action => reasonForAction(action, state));
      const empty = data.timeline.length === 0;
      showReport(() => {
        const report = buildShiftReport({ start, end: start + MINT_SHIFT_MS, empty, data }, { lang: lang(), net });
        return empty ? { ...report, metrics: [] } : report;
      });
      return false;
    }
    return showDetail({ facility: value, key: 'mint-facility-' + value });
  }

  return {
    interaction: {
      handlesDrag: true,
      targets: () => [...fixedTargets, ...[batches.USDC.mesh, batches.EURC.mesh].filter(mesh => mesh.count > 0)],
      resolve, onSelect: select,
    },
    scene, camera, ambient, stats, grade: { ...VENUE_GRADE, exposure: 1.13 }, apply, resume, suspend, localize, update, snapshot, roll,
    dispose() {
      suspend();
      runtime.interiorStats = undefined;
      scene.environment = null;
      environment.dispose();
      clearResources(scene);
      renderer.renderLists.dispose();
    },
  };
}
