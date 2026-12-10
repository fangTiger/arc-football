import assert from 'node:assert/strict';
import { noHits } from './helpers/same.mjs';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { apartmentSummary, parseApartment, reduceApartments } from '../src/venue/apartments/rules.js';
import { createInterior } from '../src/venue/apartments/scene.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/gold-apartments.json', import.meta.url)));

function withInterior(run) {
  const previous = globalThis.document;
  // Node 中只替换 Canvas 绘图接口，场景、网格和交互逻辑仍用实际实现。
  const context = new Proxy({}, { get: (_, key) => key.startsWith('create') ? () => ({ addColorStop() {} }) : () => {} });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    const cues = [];
    const interior = createInterior({ markTransaction: action => cues.push(action) });
    try { run(interior, cues); }
    finally { interior.ambient.dispose(); interior.dispose(); }
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

test('公寓场景只播放实时链上操作，缺少交易引用和回填均不触发提示', () => {
  const now = Date.now();
  const event = fixture.entryPoint.map(log => parseApartment(log, { now })).find(event => event?.kind === 'operation' && event.success);
  const { actions: [action], state } = reduceApartments(undefined, { events: [{ ...event, at: now }], now });
  for (const rejected of [{ ...action, ref: undefined }, { ...action, animate: false }]) {
    withInterior((interior, cues) => {
      interior.apply([rejected], state, { active: true });
      interior.update(.016, 100);
      assert.deepEqual(interior.stats().flashing, []);
      assert.deepEqual(cues, []);
    });
  }
  withInterior((interior, cues) => {
    interior.apply([action], state, { active: true });
    interior.update(.016, 100);
    assert.deepEqual(interior.stats().flashing, [{ slot: action.slot, red: false }]);
    assert.deepEqual(cues, [action]);
  });
});

test('公寓大堂、立面和站亭陈设由不可拾取的背景网格组成', () => {
  withInterior((interior, cues) => {
    const { state } = reduceApartments(undefined, { events: [], now: Date.now() });
    const summary = apartmentSummary(state);
    interior.scene.updateMatrixWorld(true);
    const ray = new Raycaster(new Vector3(0, 2, 50), new Vector3(0, 0, -1));
    for (const name of ['apartments-lobby', 'apartments-facade', 'apartments-street-furniture']) {
      const group = interior.scene.getObjectByName(name);
      assert.ok(group?.children.some(child => child.isInstancedMesh), name);
      group.traverse(mesh => {
        if (!mesh.isMesh) return;
        // 先验证每件网格都显式退出拾取，再从默认视角发射射线。
        assert.notEqual(mesh.raycast, Object.getPrototypeOf(mesh).raycast);
      });
      noHits(ray.intersectObject(group));
    }
    assert.deepEqual(cues, []);
    assert.deepEqual(state.recent, []);
    assert.deepEqual(apartmentSummary(state), summary);
  });
});
