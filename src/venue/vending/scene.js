import { pickTarget } from '../interact.js';
import { createAmbient, walk, work } from '../ambient.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { cameraFollow } from '../camera-follow.js';
import { VENUE_GRADE } from '../scene-kit.js';
import { buildAlley } from './alley.js';
import { STAIR } from './courtyard.js';
import { createCustomers, CUSTOMER_LIMIT } from './customers.js';
import { dispenseGlow } from './effects.js';
import { summarizeSales, vendingReport } from './report.js';
import { machineFor, QUEUE_MS, queueSize } from './rules.js';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const grade = { ...VENUE_GRADE, exposure: 1.07, bloom: [.25, .54, .86], contrast: 1.03, vig: .64 };
const from = new THREE.Vector3(-.80, 5.65, 17.6);
const toward = new THREE.Vector3(1.20, 3.13, -10.5);
const intakeTime = .16;
const serviceEnd = 1.65;
const key = action => action.ref.tx + ':' + action.ref.logIndex;

export function createInterior({ markTransaction = () => {}, engine, net, showReport, showDetail, showTab, refreshHud, runtime, runners }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2c3851');
  scene.fog = new THREE.FogExp2('#313950', .019);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .10, 85);
  const { machines, rain, spinFan } = buildAlley(scene);
  const machineTargets = machines.map(({ shell }) => shell);
  const approachRay = new THREE.Raycaster();
  const cabinetDirection = new THREE.Vector3(), screenPoint = new THREE.Vector3();
  const customers = createCustomers(scene);
  const canvas = engine.renderer.domElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const target = new THREE.Vector3(), shot = new THREE.Vector3(), offset = new THREE.Vector3();
  // 球形拾取范围沿用顾客原有的命中半径。
  const hitShape = new THREE.SphereGeometry(.59, 12, 8);
  const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const hitTargets = Array.from({ length: CUSTOMER_LIMIT }, (_, customer) => {
    const target = new THREE.Mesh(hitShape, hitMaterial);
    target.userData.customer = customer;
    scene.add(target);
    return target;
  });
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(.072, .072, .022, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd47d').multiplyScalar(2.3) }));
  coin.visible = false;
  scene.add(coin);
  let pending = [];
  const active = [], visible = [];
  const highlight = new THREE.Vector3();
  const outletTint = new THREE.Color();
  const lastStart = machines.map(() => -Infinity), flashed = machines.map(() => -Infinity);
  let state, time = 0, intake = -Infinity, flip = -Infinity, director, playing = false, played = 0;
  let listeners, pointer, hovering, yaw = 0, pitch = 0;
  runtime.refresh = refreshHud;
  runtime.animation = () => ({
    active: visible.length, uniqueCustomers: new Set(visible.map(({ address }) => address)).size, queued: pending.length, line: visible.filter(entry => entry.line).length,
    regulars: visible.filter(({ action }) => action.regular).length, played,
    dispensing: machines.map(({ product }) => product.visible),
  });
  runtime.machinePoints = () => {
    const rect = canvas.getBoundingClientRect();
    camera.updateWorldMatrix(true, false);
    return machineTargets.map(shell => {
      shell.localToWorld(screenPoint.set(0, 2.37, .566)).project(camera);
      return [rect.left + (screenPoint.x + 1) * rect.width / 2, rect.top + (1 - screenPoint.y) * rect.height / 2];
    });
  };

  // 常客和等候人物经过天井深处，实际交易动作保留各自的路线。
  const ambient = createAmbient({ scene, seed: 945, baseline: 12, minimum: 4,
    recent: () => state?.recent ?? [],
    actors: Array.from({ length: 9 }, (_, i) => {
      const x = -3.0 + i * .7;
      const look = [x, .02, -6.7 - i * 1.28], entry = [x + .9, .02, 4.6 - i * 1.92], exit = [x - .12, .02, -32.4];
      const route = i % 2 ? [exit, look, entry] : [entry, look, exit];
      return { phase: .18 + i * .14, loop: [
        walk(...route.slice(0, 2)), work('wait', look, 0, [1.15, 2.6]), walk(...route.slice(1)),
        walk(route[2], [route[2][0] - .27, .02, route[2][2] * .83], route[0]),
      ] };
    }),
    blocked: point => visible.some(visitor => Math.abs(visitor.x - point.x) < .65 && Math.abs(visitor.z - point.z) < .8),
  });

  let idle = false;

  function apply(actions, next, { active: foreground } = {}) {
    if (state && state.assignment.join() !== next.assignment.join()) flip = time;
    state = next;
    if (foreground) pending = pending.concat(actions.filter(action => action.animate !== false));
  }

  function snapshot({ start }, current) {
    return summarizeSales(current.start === start ? current.sales : [], current.start === start ? current.machines : []);
  }

  function roll(summary) {
    runtime.report = { start: summary.start, open: () => showReport(() => vendingReport(summary, net)) };
    flip = time;
  }

  function startVisitor(reserved) {
    if (active.length >= CUSTOMER_LIMIT - reserved || time - intake < intakeTime || engine.transitioning) return;
    const index = pending.findIndex(action => time - lastStart[machineFor(action.payee, state.assignment)] > 1.38);
    if (index === -1) return;
    const [action] = pending.splice(index, 1);
    const machine = machineFor(action.payee, state.assignment);
    const walk = machines[machine].front.y ? 4.1 : 1.75 + machine * .34;
    active.push({ action, machine, walk, start: time, arrived: false, released: false });
    lastStart[machine] = intake = time;
  }

  function poseVisitor(entry) {
    const { machine, walk, action } = entry;
    const { front } = machines[machine];
    const age = time - entry.start;
    const approach = clamp(age / walk, 0, 1);
    const leave = clamp((age - walk - serviceEnd) / (2.1 + .25 * machine), 0, 1);
    const travel = leave ? 1 - leave : approach;
    const startZ = Math.min(9.8, front.z + 6.1);
    let x = lerp(-.48, front.x, travel ** 1.45), y = 0, z = lerp(startZ, front.z, travel);
    let angle = approach < .94 ? Math.atan2(front.z - startZ, -.48 - front.x) : -machines[machine].shell.rotation.y - Math.PI / 2;
    if (front.y) {
      const stair = clamp(travel / .78, 0, 1), hall = clamp((travel - .78) / .22, 0, 1);
      x = lerp(STAIR.x, front.x, hall);
      y = STAIR.height * stair;
      z = lerp(lerp(STAIR.start, STAIR.end, stair), front.z, hall);
      if (travel < .78) angle = -Math.PI / 2;
    }
    if (leave) angle += Math.PI;
    return { x, y, z, yaw: angle, speed: approach < 1 || leave > 0 ? 2.45 : 0, regular: action.regular, address: action.payer, leave };
  }

  function serve(entry, runnersUsed, dt) {
    const age = time - entry.start - entry.walk;
    if (age < 0 || age > serviceEnd) return;
    const { machine, action } = entry;
    const { runner, slot, product } = machines[machine];
    if (!entry.arrived) {
      entry.arrived = true;
      director = { machine, start: time };
    }
    const leap = smoothstep(age, .22, .62);
    if (age >= .32 && !entry.coins) {
      entry.coins = true;
      bus.emit('vending:sound', 'coin');
    }
    if (age >= .70 && !entry.released) {
      entry.released = true;
      flashed[machine] = time;
      played++;
      bus.emit('vending:sound', 'drop');
    }
    if (!runnersUsed.has(machine)) {
      runnersUsed.add(machine);
      const appear = smoothstep(age, 0, .24) * (1 - smoothstep(age, 1.26, serviceEnd));
      customers.add(machine, { x: runner.x - (1 - appear) * .70, y: runner.y, z: runner.z + (1 - appear) * .40,
        address: runners.peek(action.ref.tx), runner: true, yaw: -2.24,
        speed: appear < .9 ? 1.15 : 0, reach: Math.sin(leap * Math.PI) }, dt, time);
    }
    if (age >= .28 && age < .65 && !coin.visible) {
      const travel = (age - .28) / .37;
      coin.visible = true;
      coin.position.set(slot.x - .46 * (1 - travel), slot.y + .27 * Math.sin(travel * Math.PI), slot.z + .51 * (1 - travel));
      coin.rotation.set(time * 15, 0, time * 18);
    }
    if (age >= .72 && age < 1.46) {
      product.visible = true;
      product.rotation.z = Math.sin((age - .72) * 15) * Math.exp(-7 * (age - .72)) * .42;
    }
  }

  function advance(dt, now) {
    customers.begin();
    visible.length = 0;
    coin.visible = false;
    for (const machine of machines) machine.product.visible = false;
    if (!playing || !state) { customers.end(); return; }
    if (pending.length) pending = pending.filter(action => now - action.at < QUEUE_MS);
    const waitingCounts = state.machines.map(machine => queueSize(machine.recent, now));
    const reserved = Math.min(8, waitingCounts.reduce((sum, count) => sum + count, 0));
    startVisitor(reserved);
    const runnersUsed = new Set();
    for (let i = 0; i < active.length; i++) {
      const entry = active[i];
      const pose = poseVisitor(entry);
      if (pose.leave >= 1 || now - entry.action.at >= QUEUE_MS) { active.splice(i--, 1); continue; }
      customers.add(visible.length, pose, dt, time);
      visible.push({ ...pose, action: entry.action });
      serve(entry, runnersUsed, dt);
    }
    const used = new Set(active.map(({ action }) => key(action)));
    let line = 0;
    const waiting = pending.length ? new Set(pending.map(key)) : null;
    for (const data of state.machines) {
      const count = waitingCounts[data.machine];
      if (!count) continue;
      const candidates = data.recent.filter(action => now - action.at < QUEUE_MS && !used.has(key(action)));
      candidates.sort((a, b) => Number(waiting?.has(key(b)) ?? false) - Number(waiting?.has(key(a)) ?? false) || b.at - a.at);
      for (const [index, action] of candidates.slice(0, count).entries()) {
        if (visible.length === CUSTOMER_LIMIT) break;
        const pose = { x: -1.02 + data.machine * .79 + (line % 2) * .11, z: 6.12 - index * .75,
          yaw: -1.96, speed: 0, address: action.payer, regular: action.regular };
        customers.add(visible.length, pose, dt, time);
        visible.push({ ...pose, action, line: true });
        line++;
      }
    }
    customers.end();
    visible.forEach(({ x, y = 0, z }, index) => hitTargets[index].position.set(x, y + 1.08, z));
  }

  function aim(dt, now) {
    target.copy(toward);
    camera.position.copy(from);
    if (!motion.matches) {
      camera.position.x += .095 * Math.sin(now / 3700);
      camera.position.y += .055 * Math.sin(now / 3900);
      const age = time - (director?.start ?? Infinity);
      if (age >= 0 && age < 3.1 && cameraFollow.get() && !pointer && !hovering) {
        const { front } = machines[director.machine];
        const strength = smoothstep(age, 0, .55) * (1 - smoothstep(age, 1.68, 3.10));
        camera.position.lerp(shot.set(front.x * .25, front.y + 3.55, front.z + 5.5), .76 * strength);
        target.lerp(shot.set(front.x, front.y + 1.62, front.z - .2), .88 * strength);
      }
    }
    if (!pointer) { yaw = damp(yaw, 0, 5, dt); pitch = damp(pitch, 0, 5, dt); }
    offset.copy(camera.position).sub(target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    offset.y += pitch * 8;
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
    if (camera.aspect !== innerWidth / innerHeight) {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    }
  }

  function resume() {
    playing = true;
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
      pointer.moved ||= Math.hypot(x, y) > 5;
      if (pointer.moved) {
        yaw = clamp(pointer.yaw - x * .0012, -.15, .15);
        pitch = clamp(pointer.pitch - y * .0012, -.13, .13);
      }
    }, { signal });
    canvas.addEventListener('pointerup', event => {
      if (event.pointerId !== pointer?.id) return;
      pointer = null;
    }, { signal });
    canvas.addEventListener('lostpointercapture', () => { pointer = null; }, { signal });
  }

  function suspend() {
    playing = false;
    listeners?.abort();
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = director = hovering = null;
    yaw = pitch = 0;
    pending.length = active.length = 0;
    lastStart.fill(-Infinity); flashed.fill(-Infinity);
    advance(0, Date.now());
  }

  function update(dt, now) {
    dt = Math.min(dt, .10);
    time += dt;
    const real = Date.now();
    advance(dt, real);
    aim(dt, now);
    for (const { action, x, y = 0, z, line } of visible) {
      if (!line) markTransaction(action, highlight.set(x, y + 1.26, z), 70);
    }
    rain(time);
    if (!motion.matches) spinFan(time);
    for (const [index, machine] of machines.entries()) {
      const impact = dispenseGlow(time - flashed[index]);
      const breathing = idle && !motion.matches ? 1.08 + .22 * Math.sin(time * 1.2 + index) : 1.65;
      machine.lamp.color.set(machine.color).multiplyScalar(breathing + 2 * impact);
      machine.flash.material.color.set('#26313d').lerp(outletTint.set(machine.color).multiplyScalar(1.28), impact);
      machine.reflection.opacity = .47 + .047 * Math.sin(time * 1.65 + index) + .35 * impact;
      const standby = idle ? Math.floor(time / 4 + index / 3) : undefined;
      if (state) machine.redraw(state.machines[index], real, time - flip < .25, standby);
    }
  }

  aim(0, 0);
  return { scene, camera, ambient, grade, apply, update, resume, suspend, roll, snapshot,
    interaction: {
      handlesDrag: true,
      targets: () => [...machineTargets, ...hitTargets.slice(0, visible.length)],
      resolve(hit) {
        const cabinet = hit.object.parent;
        if (cabinet?.userData.machine != null) return pickTarget(hit, cabinet.name, cabinet);
        // 顾客面前仍可点人，顾客背后露出的机身上半部保留机器入口。
        if (hit.object.userData.customer != null) {
          const origin = camera.position;
          approachRay.set(origin, cabinetDirection.copy(hit.point).sub(origin).normalize());
          for (const behind of approachRay.intersectObjects(machineTargets, true)) {
            const machine = behind.object.parent;
            if (behind.point.y - machine.position.y >= 1.91) return pickTarget(behind, machine.name, machine);
          }
        }
        return pickTarget(hit, visible[hit.object.userData.customer]?.action);
      },
      onHover: target => { hovering = target; },
      onSelect({ value, root }) {
        if (root.userData.machine == null) return showDetail(value);
        runtime.machine = root.userData.machine;
        return showTab(1);
      },
    },
    setQuiet(value) {
      if (idle && !value.idle) flip = -Infinity;
      idle = value.idle;
    },
    localize() {
      machines.forEach(machine => machine.invalidate());
      customers.localize();
    },
    dispose() {
      customers.dispose();
      const resources = new Set();
      scene.traverse(object => {
        if (object.isInstancedMesh) object.dispose();
        if (object.geometry) resources.add(object.geometry);
        if (object.material) {
          resources.add(object.material);
          Object.values(object.material).filter(value => value?.isTexture).forEach(texture => resources.add(texture));
        }
      });
      resources.forEach(resource => resource.dispose());
      scene.clear();
      runtime.animation = runtime.refresh = runtime.machinePoints = undefined;
      engine.renderer.renderLists.dispose();
    },
  };
}
