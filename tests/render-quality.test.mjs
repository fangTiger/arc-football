import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPlayers } from '../src/render/players.js';

// 仅替代 canvas 绘图宿主；几何、材质、实例和姿态都使用真实 three.js。
const gradient = { addColorStop() {} };
const ctx = new Proxy({}, { get: (_, key) => key === 'createRadialGradient' ? () => gradient : key === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : key === 'measureText' ? () => ({ width: 300 }) : () => {} });
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null }, configurable: true });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
test('球员接口、双色属性、预算与画质开关兼容', () => {
  const scene = new THREE.Scene(), p = createPlayers(scene);
  for (const key of ['pos', 'update', 'kick', 'dive', 'runTo', 'celebrate', 'select', 'flash', 'resetPositions', 'setQuality']) assert.equal(typeof p[key], 'function', key);
  assert.equal(p.players.flat().length, 22); assert.ok(p.stats.playerTriangles < 100000);
  const rings = scene.children.find(mesh => mesh.geometry.type === 'RingGeometry');
  assert.equal(rings.instanceColor?.count, p.players.flat().length, '预热前已分配脚下光环的实例颜色');
  p.update(.016, 1, { possession: 0, phase: 'play' }, { x: 0, z: 0 });
  for (const mesh of scene.children) {
    if (mesh.geometry.attributes.aTrim) { assert.ok(mesh.geometry.attributes.aAccent); assert.equal(mesh.geometry.attributes.aAccent.count, mesh.count); }
    for (const value of mesh.instanceMatrix.array) assert.ok(Number.isFinite(value));
  }
  p.setQuality('low'); assert.equal(p.stats.floodShadows, false); p.setQuality('high'); assert.equal(p.stats.floodShadows, true);
  p.kick(0, 2); p.flash(0, 2); p.select(0, 2); p.celebrate(1);
  assert.ok(p.players[1].every(player => player.celebrateKind >= 0 && player.celebrateKind <= 2));
  p.resetPositions(); assert.equal(p.players[0][2].act, null);
});

test('看台座位高度、观众底部和细节降级保持一致', async () => {
  const { createStadium } = await import('../src/render/stadium.js');
  const scene = new THREE.Scene(), s = createStadium(scene);
  for (const key of ['seats', 'led', 'update', 'sky', 'halos', 'crowd', 'cheer', 'bulgeNet', 'setQuality']) assert.ok(s[key], key);
  s.crowd.geometry.computeBoundingBox(); assert.ok(s.crowd.geometry.boundingBox.min.y >= -1e-6);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < s.crowd.count; i++) { s.crowd.getMatrixAt(i, matrix); assert.ok(Math.abs(matrix.elements[13] - s.seats[i].y) < 1e-5); }
  assert.ok(s.crowd.count <= 6000); assert.equal(s.stats.extras, 28);
  s.setQuality('low'); assert.equal(s.stats.grassDetail, false); assert.equal(s.stats.flagWaving, false);
  s.setQuality('high'); assert.equal(s.stats.grassDetail, true); s.update(.016, 1);
});
