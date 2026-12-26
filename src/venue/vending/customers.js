import * as THREE from 'three';
import { createWorker, canvasTexture } from '../scene-kit.js';
import { t } from '../../world/i18n-city.js';
import { customerAppearance } from './rules.js';

export const CUSTOMER_LIMIT = 12;
const RUNNERS = 4;
const GARMENT = {
  torso: 'shirt', sleeve: 'shirt', upper: 'shirt', fore: 'shirt',
  shortsWaist: 'pants', shortsLeg: 'pants', thigh: 'pants', sock: 'pants',
  neck: 'skin', hand: 'skin', head: 'skin', hair: 'hair',
};
const GENERIC_RUNNER = { shirt: '#8393ad', pants: '#343c40', skin: '#cc9874', hair: '#45312a' };

export function createCustomers(scene) {
  const pool = Array.from({ length: CUSTOMER_LIMIT + RUNNERS }, (_, i) => {
    const worker = createWorker({ clothing: '#ffffff', helmet: '#ffffff', seed: 38 + i * 137, casual: true });
    const parts = [];
    worker.root.traverse(object => { if (object.isMesh) parts.push(object); });
    return { worker, parts, head: parts.find(part => part.name === 'head') };
  });
  // 写实层据此换成真人，接管后不再画方块部件
  const host = new THREE.Group();
  host.userData.people = pool.map(({ worker }) => ({ root: worker.root, worker: true, actor: {}, slots: [], props: [], held: [], shown: 'wait', visible: false }));
  scene.add(host);
  const batches = new Map();
  const maxParts = 2 * pool.length;
  const material = new THREE.MeshStandardMaterial({ roughness: .73 });
  for (const { parts } of pool) for (const part of parts) {
    if (batches.has(part.name)) continue;
    const batch = new THREE.InstancedMesh(part.geometry.clone(), material, maxParts);
    batch.frustumCulled = false;
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batches.set(part.name, batch);
    scene.add(batch);
  }

  const icon = canvasTexture(96, 96, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.shadowBlur = 14; g.shadowColor = '#ffad3e';
    g.lineWidth = 5; g.strokeStyle = '#5d390d'; g.fillStyle = '#ffe684';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5 - Math.PI / 2, size = i % 2 ? 18 : 38;
      g.lineTo(Math.cos(angle) * size, Math.sin(angle) * size);
    }
    g.closePath(); g.stroke(); g.fill();
  });
  const iconMat = new THREE.SpriteMaterial({ map: icon.texture, depthWrite: false });
  const stars = Array.from({ length: CUSTOMER_LIMIT }, () => {
    const star = new THREE.Sprite(iconMat);
    star.name = 'regular-star';
    star.scale.setScalar(.115);
    scene.add(star);
    return star;
  });
  const badge = canvasTexture(256, 64);
  const badgeMaterial = new THREE.SpriteMaterial({ map: badge.texture, depthWrite: false });
  const labels = Array.from({ length: RUNNERS }, () => {
    const label = new THREE.Sprite(badgeMaterial);
    label.scale.set(1.07, .268, 1);
    scene.add(label);
    return label;
  });
  function localize() {
    badge.redraw((g, w, h) => {
      g.fillStyle = '#171724ed'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#8cebf1'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
      g.fillStyle = '#c9faff'; g.font = 'bold 33px system-ui, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(t('vdRunner'), w / 2, h / 2, w - 20);
    });
  }
  localize();
  const { texture } = canvasTexture(64, 64, (g, w, h) => {
    const fade = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    fade.addColorStop(0, '#000b'); fade.addColorStop(1, '#0000');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
  });
  const shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(.92, .68).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), pool.length);
  shadow.frustumCulled = false;
  scene.add(shadow);
  const tint = new THREE.Color(), transform = new THREE.Matrix4();

  function begin() {
    for (const batch of batches.values()) batch.count = 0;
    for (const person of host.userData.people) person.visible = false;
    for (const star of stars) star.visible = false;
    for (const label of labels) label.visible = false;
    shadow.count = 0;
  }

  function add(index, { x, y = 0, z, yaw, speed, regular, address, reach = 0, runner = false }, dt, time) {
    const { worker, parts, head } = pool[runner ? CUSTOMER_LIMIT + index : index];
    const { root } = worker;
    root.position.set(x, y + .025, z);
    root.rotation.y = yaw;
    const look = address ? customerAppearance(address) : GENERIC_RUNNER;
    root.scale.setScalar(runner ? .89 : look.height);
    worker.update(dt, time, speed, {});
    if (reach) worker.reach(reach);
    root.updateMatrixWorld(true);
    const person = host.userData.people[runner ? CUSTOMER_LIMIT + index : index];
    person.visible = true;
    person.shown = reach ? 'operate' : 'wait';
    if (!host.userData.taken) for (const part of parts) {
      const batch = batches.get(part.name);
      const n = batch.count++;
      batch.setMatrixAt(n, part.matrixWorld);
      batch.setColorAt(n, GARMENT[part.name] ? tint.set(look[GARMENT[part.name]]) : part.material.color);
    }
    iconMat.rotation = .21 * Math.sin(time * 1.7);
    shadow.setMatrixAt(shadow.count++, transform.makeTranslation(x, y + .018, z));
    if (regular && !runner) {
      const star = stars[index];
      head.getWorldPosition(star.position);
      star.position.y += .185 * root.scale.y + .35;
      star.visible = true;
    }
    if (runner && address) {
      labels[index].position.set(x, y + 2.57, z);
      labels[index].visible = true;
    }
  }

  function end() {
    for (const batch of batches.values()) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
    shadow.instanceMatrix.needsUpdate = true;
  }

  begin();
  return { begin, add, end, localize, dispose() {
    const resources = new Set(pool.flatMap(({ parts }) => parts.flatMap(part => [part.geometry, part.material])));
    resources.forEach(resource => resource.dispose());
  } };
}
