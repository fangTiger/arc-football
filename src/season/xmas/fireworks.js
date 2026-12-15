import * as THREE from 'three';
import { createFireworkBudget, MAX_SPARKS } from './clock-rules.js';
import { glowTex, rng } from '../../world/kit.js';
import { PORT } from '../../world/world.js';

const bargeX = (PORT.x0 + PORT.x1) / 2;
const bargeZ = PORT.z0 - 185;
const colors = {
  transfer: '#ffd084', whale: '#b0dbff', bridge: '#75dfd1', x402: '#f6a497', launch: '#e7b4ff',
};
const life = 1800, climb = 700;
const capacity = 20 * 3 * MAX_SPARKS;

export function createFireworks(scene, launchpad) {
  const random = rng(61524);
  const hull = new THREE.Group();
  hull.position.set(bargeX, 0, bargeZ);
  const deck = new THREE.BoxGeometry(54, 2.5, 19), rim = new THREE.BoxGeometry(48, 1.1, 1);
  const steel = new THREE.MeshStandardMaterial({ color: '#505463', roughness: .9 });
  const light = new THREE.MeshBasicMaterial({ color: '#ffc582' });
  const platform = new THREE.Mesh(deck, steel), edge = new THREE.Mesh(rim, light);
  platform.position.y = 1.2;
  edge.position.set(0, 3, 9);
  hull.add(platform, edge);
  scene.add(hull);
  hull.visible = false;

  const geometry = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  const rgb = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  geometry.setAttribute('position', pos.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', rgb.setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const material = new THREE.PointsMaterial({ color: '#ffffff', size: 8, vertexColors: true,
    map: glowTex(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);
  const budget = createFireworkBudget(), batches = [], shells = [], color = new THREE.Color();
  const origins = [[bargeX, 4, bargeZ], [launchpad.x, 40, launchpad.z], [PORT.x1 - 35, 3, PORT.z0 - 35]];

  function emit(now) {
    const batch = batches[0];
    const color = batch.mix[Math.floor(batch.index * batch.mix.length / batch.count)];
    const origin = origins[batch.local ? batch.index % origins.length : 0];
    batch.index++;
    if (batch.index === batch.count) batches.shift();
    const x = origin[0] + (random() - .5) * 84, y = origin[1], z = origin[2] + (random() - .5) * 22;
    const dx = (random() - .5) * 290, dz = (random() - .5) * 130, rise = 116 + random() * 220;
    const sparks = Array.from({ length: MAX_SPARKS }, () => {
      const a = random() * Math.PI * 2, h = random() * 2 - 1;
      const radius = 28 + random() * 60, horizontal = Math.sqrt(1 - h * h) * radius;
      return [Math.cos(a) * horizontal, h * radius, Math.sin(a) * horizontal];
    });
    shells.push({ at: now, x, y, z, dx, dz, rise, sparks, color });
  }

  function update(now) {
    for (let i = budget.take(now); i > 0; i--) emit(now);
    while (shells.length && now - shells[0].at >= climb + life) shells.shift();
    if (!shells.length) { points.visible = false; return; }
    let n = 0;
    for (const shell of shells) {
      const { at, x, y, z, dx, dz, rise, sparks } = shell, elapsed = now - at;
      color.set(colors[shell.color] ?? colors.transfer);
      if (elapsed < climb) {
        const t = elapsed / climb;
        pos.setXYZ(n, x + dx * t, y + rise * t, z + dz * t);
        rgb.setXYZ(n++, color.r, color.g, color.b);
        continue;
      }
      const t = (elapsed - climb) / life, size = 1 - (1 - t) ** 2;
      color.multiplyScalar((1 - t) ** 1.4);
      for (const [sx, sy, sz] of sparks) {
        pos.setXYZ(n, x + dx + sx * size, y + rise + sy * size - t * t * 48, z + dz + sz * size);
        rgb.setXYZ(n++, color.r, color.g, color.b);
      }
    }
    points.visible = true;
    geometry.setDrawRange(0, n);
    pos.needsUpdate = rgb.needsUpdate = true;
  }

  return {
    target: new THREE.Vector3(bargeX, 135, bargeZ),
    visible(set) { hull.visible = set; },
    shoot(count, mix, local = false) {
      if (!(count > 0)) return;
      budget.enqueue(count);
      batches.push({ count, index: 0, mix: mix.length ? mix : ['transfer'], local });
    },
    update,
    reset() {
      budget.clear();
      batches.length = shells.length = 0;
      points.visible = false;
    },
    dispose() {
      hull.removeFromParent();
      points.removeFromParent();
      for (const resource of [deck, rim, steel, light, geometry, material]) resource.dispose();
    },
  };
}
