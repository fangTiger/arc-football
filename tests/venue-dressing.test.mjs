import assert from 'node:assert/strict';
import test from 'node:test';
import { createInterior } from '../src/venue/gallery/scene.js';
import { createInterior as createExchange } from '../src/venue/exchange/scene.js';
import { createInterior as createCouncil } from '../src/venue/council/scene.js';
import { createInterior as createDock } from '../src/venue/dock/scene.js';
import { createNewsScene } from '../src/venue/newsstand/scene.js';

function useCanvas(t) {
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, {
    get: (target, key) => target[key] ?? (() => gradient),
  });
  for (const [key, value] of Object.entries({
    document: { createElement: () => ({ getContext: () => context }) },
    matchMedia: () => ({ matches: false }),
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
}

for (const [id, create] of [
  ['gallery', () => createInterior({ engine: {} })],
  ['newsstand', createNewsScene],
  ['exchange', () => createExchange({ engine: {} })],
  ['council', () => createCouncil({ engine: {} })],
  ['dock', () => createDock({ engine: {} })],
]) {
  test(id + ' 的背景陈设禁用拾取，离场释放独占资源', t => {
    useCanvas(t);
    const interior = create();
    const props = [interior.scene.getObjectByName(id + '-dressing')];
    if (id === 'dock') props.push(interior.scene.getObjectByName('dock-crane-dressing'));
    assert.ok(props.every(Boolean), '场所应挂载背景陈设');
    const resources = new Set(), disposed = new Set();
    for (const set of props) set.traverse(object => {
      if (!object.isMesh) return;
      assert.notEqual(object.raycast, Object.getPrototypeOf(object).raycast);
      assert.ok(!interior.interaction?.targets().includes(object));
      resources.add(object.geometry);
      resources.add(object.material);
      if (object.material.map) resources.add(object.material.map);
    });
    assert.ok([...resources].some(resource => resource.isTexture));
    for (const resource of resources) resource.addEventListener('dispose', () => disposed.add(resource));
    interior.ambient?.dispose();
    interior.dispose();
    assert.deepEqual(disposed, resources);
  });
}
