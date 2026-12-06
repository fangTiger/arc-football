import { createWorker } from '../scene-kit.js';
import { batch, hash, surface } from '../market-scene.js';

const outfits = ['#357b76', '#d4a26d', '#6c7796', '#ad5457', '#69754d', '#a2a5ae', '#785769', '#544642', '#a07e54'];
const CAPACITY = 40;

export function createCrowd(scene) {
  const people = [];
  const parts = new Map();
  const palette = surface('#fff');
  for (let i = 0; i < CAPACITY; i++) {
    const worker = createWorker({ clothing: '#fff', helmet: '#fff', seed: 21 + i * 53, casual: true, hairStyle: i % 4 });
    const slots = [];
    worker.root.traverse(node => {
      if (!node.isMesh || !node.visible) return;
      const part = node.name === 'hair' ? 'hair' + i % 4 : node.name;
      if (!parts.has(part)) parts.set(part, batch(scene, node.geometry, palette, CAPACITY * 2));
      slots.push({ node, target: parts.get(part), shirt: ['torso', 'sleeve', 'upper', 'fore'].includes(part) });
    });
    people.push({ ...worker, slots });
  }
  return {
    update(visitors, dt, time) {
      for (const part of parts.values()) part.count = 0;
      visitors.forEach(({ address, x, z }, index) => {
        const actor = people[index];
        const seed = hash(address);
        const phase = time + seed % 97;
        actor.root.position.set(x, .06, z + Math.sin(phase * .45) * .22);
        actor.root.rotation.y = Math.PI / 2 + Math.sin(phase * .37) * .24;
        actor.root.scale.setScalar(.71 + (seed % 17) * .009);
        actor.update(dt, phase, 0);
        actor.root.updateMatrixWorld(true);
        for (const { node, target, shirt } of actor.slots) {
          const offset = target.count++;
          target.setMatrixAt(offset, node.matrixWorld);
          target.setColorAt(offset, shirt ? node.material.color.set(outfits[seed % outfits.length]) : node.material.color);
        }
      });
      for (const part of parts.values()) if (part.count) {
        part.instanceMatrix.needsUpdate = true;
        part.instanceColor.needsUpdate = true;
      }
    },
    resources() {
      const items = new Set([palette]);
      for (const actor of people) actor.root.traverse(node => {
        if (node.isMesh) { items.add(node.geometry); items.add(node.material); }
      });
      return items;
    },
  };
}
