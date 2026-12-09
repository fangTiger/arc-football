import { createAmbient, walk, work } from '../ambient.js';
import * as THREE from 'three';
import { t } from '../../world/i18n-city.js';
import { bus } from '../../bus.js';
import { cameraFollow } from '../camera-follow.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { BRIDGE_VEHICLE_LIMIT, SAME_CHAIN, bridgeLane, createBridgeTraffic } from './traffic.js';
import { bridgeReport } from './report-view.js';
import { buildPlaza, cityEdge, islandEdge, laneX, rampZ } from './plaza.js';
import { createVehicleMeshes } from './vehicles.js';

const { Vector3, MathUtils } = THREE;
const { clamp, damp, lerp, smoothstep } = MathUtils;
const overview = new Vector3(-.8, 18.4, 53);
const overviewTarget = new Vector3(.1, 2.2, 0);
const up = new Vector3(0, 1, 0);
const grade = { ...VENUE_GRADE, exposure: 1.13, bloom: [.32, .54, .9], vig: .82, contrast: 1.025 };
const backgroundCars = 16;

function clearResources(scene) {
  const resources = new Set();
  scene.traverse(object => {
    if (object.isInstancedMesh) object.dispose();
    if (object.geometry) resources.add(object.geometry);
    if (object.material) {
      resources.add(object.material);
      for (const value of Object.values(object.material)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
  scene.clear();
}

function position(entry, age) {
  const { action, lane } = entry;
  const inbound = action.direction === 'in';
  const sign = inbound ? 1 : -1;
  const x = laneX[lane] + (inbound ? -1.77 : 1.77);
  const gate = inbound ? -.13 : 1.13;
  const local = action.domain === SAME_CHAIN;
  const gateAt = inbound ? 7.4 : 5.7;
  const start = inbound ? (local ? -54 : islandEdge) : cityEdge;
  const approach = gate - 16 * sign;
  const creep = 4.7;
  const brakeAt = gateAt - 2.3;

  let z;
  if (age < brakeAt) {
    // 三次曲线让远端匀速驶入，临近减速带时衔接到慢速通过。
    const u = clamp(age / brakeAt, 0, 1);
    const distance = Math.abs(approach - start);
    const slope = Math.min(.9, 9 * brakeAt / distance);
    z = lerp(start, approach, u + (1 - slope) * u * u * (1 - u));
  } else if (age < gateAt) {
    const u = (age - brakeAt) / (gateAt - brakeAt);
    z = approach + sign * (16 * u + 5.2 * u * (1 - u));
  } else {
    const elapsed = age - gateAt;
    z = gate + sign * (creep * elapsed + 2.5 * Math.min(elapsed, 3) ** 2
      + 15 * Math.max(0, elapsed - 3));
  }
  if (action.supplyRef) {
    const entryZ = rampZ(action.direction);
    const u = Math.max(0, (z - entryZ) * sign / 22);
    const arc = Math.min(1, u);
    const dx = (inbound ? -29 : 29) - x;
    const xx = x + dx * arc * arc;
    if (u >= 1) return null;
    return { x: xx, z, yaw: Math.atan2(2 * dx * arc / 22, sign) };
  }
  if (z > cityEdge || z < (local ? -54 : islandEdge)) return null;
  return { x, z, yaw: inbound ? 0 : Math.PI };
}

export function createInterior({ markTransaction, engine, showReport, showDetail, net, runtime }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#162b40');
  scene.fog = new THREE.FogExp2('#293a4b', .0043);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .15, 440);
  const plaza = buildPlaza(scene);
  const display = createVehicleMeshes(scene, BRIDGE_VEHICLE_LIMIT, { detail: true, headlightProjections: true, backgroundCars });
  const queue = createBridgeTraffic(BRIDGE_VEHICLE_LIMIT);
  const canvas = engine.renderer.domElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const target = new Vector3(), offset = new Vector3(), shot = new Vector3(), highlight = new Vector3();
  const lastStart = Array(14).fill(-Infinity), lastGate = Array(14).fill(-Infinity);
  let listeners, pointer, director, state, signsState, time = 0, intake = -Infinity, shift = -Infinity;
  let yaw = 0, pitch = 0, played = 0, visible = 0, lastNoise = -1, ramping = 0, lastHorn = -Infinity;
  const atGate = {};
  let idle = false, waiting;
  runtime.vehicles = () => ({
    active: visible, queued: queue.queued + queue.active.length - visible, played, ramping, atGate: { ...atGate },
    crossing: queue.active.filter(entry => entry.pose).map(({ lane, action, cleared }) => ({
      lane, cleared: !!cleared, domain: action.domain, direction: action.direction, vehicle: action.vehicle,
    })),
    signFlip: plaza.signFlip(),
  });
  runtime.stats = () => ({ headlights: display.headlightCount(), beacon: plaza.beacon() });

  // 每条车道的两辆背景车保持半程间隔。交易车进入该车道时背景车隐藏让行。
  const streams = [4, 7, 6, 5, 2, 9, 3, 8];
  const traffic = Array.from({ length: backgroundCars }, (_, i) => {
    const stream = streams[i % streams.length], inbound = stream % 2 === 0;
    const x = laneX[stream >> 1] + (inbound ? -1.77 : 1.77);
    const path = [[x, .035, -12], [x, .035, 33]];
    return { stream, prop: 'car', phase: ((i % 8) * .117 + (i >= 8 ? .5 : 0)) % 1,
      // 背景车辆的模型沿局部 +X，转换成投影使用的 +Z 朝向。
      onCarPose: ({ x, z }, yaw, scale) => display.addHeadlight(x, z, yaw + Math.PI / 2, 3.3, 1.54, scale),
      scale: 1.10, pace: 6.1, wrap: true, loop: [walk(...(inbound ? path : path.toReversed()))] };
  });
  const ambient = createAmbient({ scene, seed: 877, baseline: 24, minimumTraffic: backgroundCars, minimum: 4, recent: () => state?.recent ?? [],
    actors: [
      ...[-9.6, -3.2, 3.2, 9.6].map((x, i) => ({
        uniform: true, scale: .84,
        chooseAction: (action, clock) => idle ? ['sort', 'stamp'][(Math.floor(clock / 5) + i) % 2] : action,
        loop: [work(i % 2 ? 'write' : 'operate', [x, .24, -.02], -1.58)],
      })),
      ...traffic,
    ],
    blocked: (_position, actor) => queue.active.some(entry => entry.lane != null && entry.stream === actor.stream) ? 'yield' : false,
  });

  function apply(actions, next, { active } = {}) {
    state = next;
    if (active) queue.add(actions);
  }
  function snapshot({ start }, current) {
    if (current.period.start === start && current.period.actions.length) return current.period;
  }
  function roll(snapshot) {
    shift = time;
    runtime.report = { start: snapshot.start, open: () => showReport(bridgeReport(snapshot, net)) };
  }

  function advance(dt) {
    signsState ??= state;
    const nextLanes = state.lanes, currentLanes = signsState.lanes;
    const changing = nextLanes.join(',') !== currentLanes.join(',');
    const draining = changing && queue.active.some(entry => entry.lane != null && !entry.cleared &&
      bridgeLane(entry.action.domain, nextLanes) !== entry.lane);
    if (!draining) signsState = state;
    if (!draining && !changing && plaza.signFlip() === 1 && !engine.transitioning && time - intake >= .11) {
      const batch = queue.queued > 14 ? 4 : 1;
      for (let added = 0; added < batch; added++) {
        const entry = queue.next();
        if (!entry) break;
        entry.stream = Number(entry.action.direction === 'out');
        entry.start = time;
      }
      intake = time;
    }
    visible = ramping = 0;
    for (const kind of Object.keys(atGate)) delete atGate[kind];
    display.begin();
    for (let i = 0; i < queue.active.length; i++) {
      const entry = queue.active[i];
      const { action } = entry;
      if (entry.lane == null) {
        // 排名整十分钟更新，等旧布局的车通过道闸后再换牌并放行排队车辆。
        if (draining || changing || plaza.signFlip() < 1) continue;
        const lane = bridgeLane(action.domain, state.lanes);
        const stream = lane * 2 + entry.stream;
        if (time < lastStart[stream] + 2.00) continue;
        entry.lane = lane;
        entry.stream = stream;
        entry.start = lastStart[stream] = time;
      }
      const { stream } = entry, age = time - entry.start;
      if (!entry.begun) {
        entry.begun = true;
        played++;
      }
      const pose = position(entry, age);
      if (!pose) { queue.active.splice(i--, 1); continue; }
      entry.pose = pose;
      visible++;
      if (action.supplyRef && (pose.z - rampZ(action.direction)) * (action.direction === 'in' ? 1 : -1) > 0) ramping++;
      const distance = (pose.z - (action.direction === 'in' ? -.13 : 1.13)) * (action.direction === 'in' ? 1 : -1);
      entry.cleared = distance > 5;
      if (Math.abs(distance) < 5) atGate[action.vehicle] = (atGate[action.vehicle] ?? 0) + 1;
      if (!entry.passed && distance >= -7.6) {
        entry.passed = true;
        lastGate[stream] = time;
        bus.emit('bridge:sound', { kind: 'gate' });
        if (action.amount >= 1e6 || (action.vehicle === 'sports' && visible < 5)) director = { entry, start: time };
        if (action.amount >= 1e6 || time - lastHorn > 1.35) {
          lastHorn = time;
          bus.emit('bridge:sound', { kind: 'horn', amount: action.amount });
        }
      }
      display.add(entry, pose.x, .05, pose.z, pose.yaw);
    }
    plaza.arms.forEach((arm, stream) => {
      const age = time - lastGate[stream];
      const height = smoothstep(age, 0, .36) * (1 - smoothstep(age, 2.65, 3.05));
      const { signal, red, green } = plaza.signals[stream];
      const inbound = stream % 2 === 0;
      const lane = laneX[stream >> 1] + (inbound ? -1.77 : 1.77);
      const occupied = queue.active.some(entry => entry.lane != null && entry.stream === stream);
      const ambientHeight = !occupied && ambient.carNear(lane, inbound ? -.13 : 1.13) ? 1 : 0;
      const opening = Math.max(height, ambientHeight);
      signal.material = opening > .06 ? green : red;
      arm.rotation.z = damp(arm.rotation.z, opening * 1.18, 13, dt);
    });
    if (visible !== lastNoise) {
      lastNoise = visible;
      bus.emit('bridge:sound', { kind: 'traffic', count: visible });
    }
  }

  function aim(dt, now) {
    camera.position.copy(overview);
    target.copy(overviewTarget);
    if (!motion.matches) {
      camera.position.x += Math.sin(now / 3800) * .19;
      camera.position.y += Math.sin(now / 2900) * .15;
      const age = time - (director?.start ?? Infinity);
      if (director && age <= 3.1 && cameraFollow.get()) {
        const { x, z } = director.entry.pose;
        const strength = smoothstep(age, 0, .48) * (1 - smoothstep(age, 1.55, 3.1));
        shot.set(x * .79 - 2.7, 5.2, clamp(z + 16, 13, 45));
        camera.position.lerp(shot, strength * .8);
        target.lerp(shot.set(x, 1.2, clamp(z - 5, -28, 28)), strength * .8);
      }
    }
    if (!pointer) { yaw = damp(yaw, 0, 5, dt); pitch = damp(pitch, 0, 5, dt); }
    offset.copy(camera.position).sub(target).applyAxisAngle(up, yaw);
    offset.y += pitch * 27;
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
    if (camera.aspect !== innerWidth / innerHeight) {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    }
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    raycaster.setFromCamera(ndc, camera);
    const action = display.pick(raycaster);
    if (action) showDetail(action);
  }
  function resume() {
    listeners = new AbortController();
    const { signal } = listeners;
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || engine.transitioning) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, moved: false };
      canvas.setPointerCapture(event.pointerId);
    }, { signal });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer?.id) return;
      const x = event.clientX - pointer.x, y = event.clientY - pointer.y;
      pointer.moved ||= Math.hypot(x, y) > 4;
      if (pointer.moved) {
        yaw = clamp(pointer.yaw - x * .0011, -.20, .20);
        pitch = clamp(pointer.pitch - y * .0011, -.14, .14);
      }
    }, { signal });
    canvas.addEventListener('pointerup', event => {
      if (event.pointerId !== pointer?.id) return;
      if (!pointer.moved) pick(event);
      pointer = null;
    }, { signal });
    canvas.addEventListener('lostpointercapture', () => { pointer = null; }, { signal });
  }
  function suspend() {
    listeners?.abort();
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = director = null;
    yaw = pitch = visible = ramping = 0;
    lastStart.fill(-Infinity);
    lastGate.fill(-Infinity);
    queue.clear();
    // 转场仍会渲染离场场景，清空实例可避免残留车辆。
    display.begin(); display.end();
    lastNoise = -1;
    bus.emit('bridge:sound', { kind: 'traffic', count: 0 });
  }

  aim(0, 0);
  return {
    scene, camera, grade, apply, snapshot, roll, resume, suspend,
    setQuiet(value) {
      idle = value.idle;
      waiting = idle ? (value.minutes == null ? value.text : t('bridgeLastTrip', { n: value.minutes })) : undefined;
    },
    ambient: { ...ambient, update(dt, now) {
      ambient.update(dt, now);
      display.end();
    } },
    localize: plaza.redrawSigns,
    update(dt, now) {
      dt = Math.min(.10, dt);
      time += dt;
      advance(dt);
      aim(dt, now);
      for (const { pose, action } of queue.active) {
        if (pose && pose.z > -41 && pose.z < 33) markTransaction(action, highlight.set(pose.x, 1.12, pose.z), 62);
      }
      plaza.updateSigns(signsState, dt, waiting);
      plaza.updateNight(camera, time, now);
      const age = time - shift;
      plaza.canopy.color.setScalar(1.3 + (age < 2 ? .75 * (1 - age / 2) * (.5 + .5 * Math.sin(age * 15)) : 0));
    },
    dispose() {
      clearResources(scene);
      plaza.disposeSignals();
      runtime.vehicles = undefined;
      runtime.stats = undefined;
      engine.renderer.renderLists.dispose();
    },
  };
}
