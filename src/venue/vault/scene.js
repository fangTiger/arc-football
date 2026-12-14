import { pickPoint, pickTarget } from '../interact.js';
import { createAmbient, patrol, work } from '../ambient.js';
import * as THREE from 'three';
import { bus } from '../../bus.js';
import { cameraFollow } from '../camera-follow.js';
import { createVehicleMeshes } from '../bridge/vehicles.js';
import { canvasTexture, VENUE_GRADE } from '../scene-kit.js';
import { buildHall, creditCapsulePath, creditStop, depositPath, roadPath, tubePath, REFLECTION } from './hall.js';
import { batchPrefix, buildVaultReport, vaultReportView } from './report.js';
import { summarizeVault, VAULT_PERIOD_MS } from './rules.js';
import { synthVault } from './sound.js';

const { Vector3, MathUtils } = THREE;
const grade = { ...VENUE_GRADE, exposure: 1.14, contrast: 1.05, bloom: [.26, .36, .82], vig: .65 };
const duration = { deposit: 3.1, withdraw: 6.8, batch: 4.7, credit: 6 };
const colors = { deposit: '#f1c383', withdraw: '#82eafb', credit: '#8effc9' };
const sound = name => bus.emit('vault:sound', { name, synth: synthVault });

function movingCapsule(scene) {
  const root = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CapsuleGeometry(.205, .56, 12, 24).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ roughness: .34, metalness: .40 }));
  const bands = new THREE.InstancedMesh(new THREE.TorusGeometry(.205, .038, 10, 32),
    new THREE.MeshStandardMaterial({ color: '#f6e6ab', roughness: .29, metalness: .69 }), 2);
  const matrix = new THREE.Matrix4();
  for (const [i, z] of [-.28, .28].entries()) bands.setMatrixAt(i, matrix.makeTranslation(0, 0, z));
  const light = new THREE.PointLight('#76f8e6', 4.5, 3, 2);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(.175, .175, .29, 24).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.8, 2.7) }));
  root.add(shell, bands, light, lens);
  root.traverse(object => object.layers.enable(REFLECTION));
  scene.add(root);
  return {
    root,
    move(curve, progress, type) {
      root.visible = true;
      curve.getPointAt(progress, root.position);
      root.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), curve.getTangentAt(progress));
      const color = colors[type];
      shell.material.color.set(color);
      shell.material.emissive.set(color).multiplyScalar(.72);
      lens.material.color.set(color).multiplyScalar(2.3);
      light.color.set(color);
    },
  };
}

function vanSigns(scene) {
  const { texture, redraw } = canvasTexture(640, 144);
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const root = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(2.52, .57);
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(geometry, material);
    sign.position.set(side * 1.108, 1.57, -1.17);
    sign.rotation.y = side * Math.PI / 2;
    root.add(sign);
  }
  root.traverse(object => object.layers.enable(REFLECTION));
  scene.add(root);
  return { root, paint(hash) {
    redraw((ctx, w, h) => {
      ctx.fillStyle = '#192222'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ddbc80'; ctx.lineWidth = 7; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#fff0c0'; ctx.font = '800 87px ui-monospace, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(batchPrefix(hash), w / 2, h / 2);
    });
  } };
}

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

// 在一号窗前纵向排队，从右侧通道出场和返回。
const customerCycle = 21;
const recastAt = 9.3;
const queueFront = [5.55, -.55], queueTail = [5.55, 1.40], serviceWindow = [5.55, -2.19];
const offscreen = [11.86, 10.6];
const customerRoute = [
  [0, queueFront], [1, serviceWindow, 'walk'], [4, serviceWindow, 'write'],
  [5, [7.15, -2.19], 'walk'], [recastAt, offscreen, 'walk'],
  [12.7, queueTail, 'walk'], [15.5, queueTail, 'wait'],
  [16.8, queueFront, 'walk'], [customerCycle, queueFront, 'wait'],
];

export function createCustomerPose(phase) {
  let lastCast = Math.floor((phase - recastAt) / customerCycle);
  return clock => {
    const elapsed = clock + phase;
    const time = elapsed % customerCycle;
    const index = customerRoute.findIndex(([end]) => time < end);
    const [from, [x0, z0]] = customerRoute[index - 1];
    const [to, [x1, z1], action] = customerRoute[index];
    const weight = (time - from) / (to - from);
    const dx = x1 - x0, dz = z1 - z0;
    const cast = Math.floor((elapsed - recastAt) / customerCycle);
    const recast = cast !== lastCast;
    lastCast = cast;
    return {
      at: [x0 + dx * weight, .01, z0 + dz * weight],
      yaw: action === 'walk' ? Math.atan2(-dz, dx) : Math.PI / 2,
      speed: 2.7 + Math.hypot(dx, dz) / (to - from),
      action, recast,
    };
  };
}

export const VAULT_VIEW = { fov: 48, eye: [0, 6.55, 22.2], target: [2.12, 7.2, -4.4] };

export function createInterior({ markTransaction, engine, net, showReport, showDetail, showTab, runtime }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#182226');
  const camera = new THREE.PerspectiveCamera(VAULT_VIEW.fov, innerWidth / innerHeight, .12, 66);
  const hall = buildHall(scene);
  const facilities = new Map(hall.facilities.map(([id, root, face]) => [root, { id, face }]));
  const fixedTargets = [...facilities.keys()];
  const capsule = movingCapsule(scene);
  const index = scene.children.length;
  const van = createVehicleMeshes(scene, 1, { detail: true });
  for (const object of scene.children.slice(index)) object.layers.enable(REFLECTION);
  const signs = vanSigns(scene);
  const vanPoint = new Vector3(), lightPoint = new Vector3(), target = new Vector3(...VAULT_VIEW.target);
  const aim = new Vector3(), interest = new Vector3(), vehicleLift = new Vector3(0, 1.55, 0);
  const queue = [];
  let current, state, elapsed = 0, time = 0, played = 0, rotation = 0, frame = 0;
  let capsuleOn = false, vanOn = false, netRaw = 0n, activeStage = null;

  const customers = [];
  const ambient = createAmbient({ scene, seed: 248, minimum: 6, baseline: 10, recent: () => state?.rows.values() ?? [],
    actors: [
      { scale: 1.33, loop: [work('write', [5.38, .01, -4.58], -1.57),
        work('operate', [5.38, .01, -4.58], -1.57)] },
      { uniform: true, scale: 1.14, loop: patrol([.45, .01, -.6], [-.8, .01, 1.6], [.45, .01, 4.2]) },
      ...[0, customerCycle / 2].map((phase, index) => {
        const pose = createCustomerPose(phase);
        return { scale: 1.12, pose(clock) {
          const frame = pose(clock);
          const [x, , z] = frame.at;
          customers[index] = { x, z, action: frame.action, recast: frame.recast };
          return frame;
        } };
      }),
      // 一名大厅职员在侧边整理单据，队伍换班时大厅仍有人工作。
      { scale: 1.15, loop: [work('write', [2.52, .01, -1.6], .95),
        work('wait', [2.52, .01, -1.6], .95)] },
      { uniform: true, scale: 1.16, appearance: { clothing: '#385d7a', helmet: '#293d53' },
        loop: [work('wait', [-4.22, .01, -3.73], -.97)] },
    ],
  });

  function clearActors() {
    capsule.root.visible = signs.root.visible = false;
    van.begin();
    van.end();
  }

  function apply(actions, updated, { active }) {
    state = updated;
    const start = Math.floor(Date.now() / VAULT_PERIOD_MS) * VAULT_PERIOD_MS;
    netRaw = summarizeVault(state, { start, end: start + VAULT_PERIOD_MS }).netRaw;
    if (active) queue.push(...actions.filter(action => action.animate !== false));
  }

  function updateActors(dt) {
    clearActors();
    if (!current && queue.length) {
      current = queue.shift();
      elapsed = 0;
      if (current.batchHash) signs.paint(current.batchHash);
    }
    capsuleOn = vanOn = false;
    if (!current) { activeStage = null; return; }
    elapsed += dt;
    const { type } = current;
    const progress = Math.min(1, elapsed / duration[type]);
    const ease = value => MathUtils.smoothstep(value, 0, 1);
    let nextStage;
    if (type === 'deposit') {
      nextStage = 'deposit-capsule';
      capsule.move(depositPath, ease(progress), type);
    } else if (type === 'withdraw' && progress < .47) {
      nextStage = 'withdraw-tube';
      capsule.move(tubePath, progress / .47, type);
    } else {
      const position = type === 'withdraw' ? (progress - .47) / .53
        : type === 'credit' ? MathUtils.lerp(1, creditStop, ease(progress * 2)) : progress;
      roadPath.getPointAt(position, vanPoint);
      const heading = roadPath.getTangentAt(position);
      const yaw = Math.atan2(heading.x, heading.z) + (type === 'credit' ? Math.PI : 0);
      van.add({ action: current }, vanPoint.x, vanPoint.y, vanPoint.z, yaw);
      van.end();
      nextStage = type + '-van';
      vanOn = true;
      if (type === 'batch') {
        signs.root.visible = true;
        signs.root.position.copy(vanPoint);
        signs.root.rotation.y = yaw;
      }
      if (type === 'credit' && progress >= .50) {
        nextStage = 'credit-capsule';
        capsule.move(creditCapsulePath, ease((progress - .50) * 2), type);
      }
    }
    capsuleOn = capsule.root.visible;
    if (nextStage !== activeStage) {
      sound(capsuleOn ? 'tube' : 'engine');
      if (type === 'deposit' || nextStage === 'credit-capsule') sound('gear');
      activeStage = nextStage;
    }
    if (progress >= 1) {
      current = null;
      activeStage = null;
      played++;
    }
  }

  function tickCamera(dt) {
    const tracking = cameraFollow.get() && (capsuleOn || vanOn);
    if (capsuleOn) interest.copy(capsule.root.position);
    else interest.copy(vanPoint).add(vehicleLift);
    aim.copy(target);
    if (tracking) aim.lerp(interest, .17);
    lightPoint.lerp(aim, 1 - Math.exp(-3 * dt));
    camera.position.set(...VAULT_VIEW.eye);
    camera.position.x += .18 * Math.sin(time * .45);
    camera.position.y += .085 * Math.sin(time * .68);
    camera.position.z += .14 * Math.sin(time * .54);
    camera.lookAt(lightPoint);
  }

  function suspend() {
    queue.length = 0;
    current = null;
    activeStage = null;
    capsuleOn = vanOn = false;
    clearActors();
  }

  clearActors();
  lightPoint.copy(target);
  tickCamera(0);
  function resolve(hit) {
    const action = van.action(hit);
    if (action) return pickTarget(hit, action);
    for (let root = hit.object; root; root = root.parent) {
      if (root === capsule.root) return current && capsuleOn ? pickTarget(hit, current, root) : undefined;
      const facility = facilities.get(root);
      if (facility) return { ...pickTarget(hit, facility.id, facility.face), fallback: true };
    }
  }

  return {
    scene, camera, ambient, grade, apply, suspend,
    interaction: {
      targets: () => [...fixedTargets, ...van.targets(), ...(current && capsuleOn ? [capsule.root] : [])],
      resolve,
      onSelect({ value }) {
        if (value === 'dispatch') return showTab(1);
        return showDetail(typeof value === 'string' ? { facility: value, key: 'vault-facility-' + value } : value);
      },
    },
    facilityPoints: () => Object.fromEntries(hall.facilities.map(([id, , face]) =>
      [id, pickPoint(face, camera, engine.renderer.domElement)])),
    localize: hall.localize,
    snapshot: (bounds, value) => buildVaultReport(value, bounds),
    roll(snapshot) {
      const report = snapshot.data ?? buildVaultReport(state, snapshot);
      runtime.report = () => showReport(() => vaultReportView(report, net));
    },
    update(dt) {
      frame = dt * 1000;
      const step = Math.min(dt, .125);
      time += step;
      updateActors(step);
      tickCamera(step);
      if (current) markTransaction(current, capsuleOn ? capsule.root.position : vanPoint, 62, capsuleOn ? 0 : 1.15);
      const angle = Math.sign(Number(netRaw)) * Math.min(Math.PI * 2 / 3, Math.log10(1 + Math.abs(Number(netRaw)) / 100_000_000) * .48);
      rotation = MathUtils.lerp(rotation, -angle, 1 - Math.exp(-3.5 * step));
      hall.door.needle.rotation.z = rotation + Math.sin(time * 1.23) * (current ? .034 : .012);
      const motor = current && capsuleOn ? .7 + Math.sin(elapsed * 3) * .3 : .026;
      hall.door.gears.forEach((gear, i) => { gear.rotation.z += (i === 1 ? -1 : 1) * step * motor; });
      hall.updateGauge(netRaw, state?.lastAt);
    },
    stats: () => ({ phase: activeStage, progress: current ? elapsed / duration[current.type] : 0,
      customers: customers.slice(), played, queued: queue.length, capsule: capsuleOn, vehicle: vanOn, frameMs: Number(frame.toFixed(2)) }),
    dispose() {
      suspend();
      runtime.facilityPoints = runtime.animation = undefined;
      hall.mirror.dispose();
      hall.task.shadow.dispose();
      disposeScene(scene);
      engine.renderer.renderLists.dispose();
    },
  };
}
