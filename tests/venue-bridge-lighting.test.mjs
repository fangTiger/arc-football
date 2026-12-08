import assert from 'node:assert/strict';
import test from 'node:test';
import { AdditiveBlending, Matrix4, Scene, Vector3 } from 'three';
import { headlightMatrix } from '../src/venue/bridge/lighting.js';
import { createVehicleMeshes } from '../src/venue/bridge/vehicles.js';

test('车灯投影跟着驶离收费站的车移动，转弯后仍在车头前方的路面', () => {
  const length = 4.5, width = 1.95;
  const atGate = headlightMatrix(3, 1, 0, length, width);
  const leaving = headlightMatrix(5, -8, Math.PI / 2, length, width);
  const start = new Vector3().setFromMatrixPosition(atGate);
  const finish = new Vector3().setFromMatrixPosition(leaving);
  assert.equal(start.x, 3);
  assert.ok(start.z > 1 + length / 2);
  assert.ok(finish.x > 5 + length / 2);
  assert.ok(Math.abs(finish.z + 8) < 1e-6);
  assert.equal(finish.y, start.y);
  assert.ok(finish.y > 0 && finish.y < .05);
  const forward = new Vector3(0, 0, 1).transformDirection(leaving);
  assert.ok(forward.distanceTo(new Vector3(1, 0, 0)) < 1e-6);
});

test('车辆实例离场后，合批中的车灯投影随下一帧清空', t => {
  const gradient = { addColorStop() {} };
  const context = { scale() {}, createRadialGradient: () => gradient, fillRect() {} };
  const previousDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { globalThis.document = previousDocument; });

  const scene = new Scene();
  const display = createVehicleMeshes(scene, 1, { headlightProjections: true });
  const entry = { action: { vehicle: 'sports' } };
  display.begin();
  display.add(entry, 3, .05, 1, 0);
  display.end();
  assert.equal(display.headlightCount(), 1);
  const batch = scene.children.find(mesh => mesh.material.blending === AdditiveBlending && mesh.count === 1);
  const actual = new Matrix4();
  batch.getMatrixAt(0, actual);
  const expected = headlightMatrix(3, 1, 0, 4.5, 1.95);
  assert.deepEqual(actual.elements, Array.from(new Float32Array(expected.elements)));

  display.begin();
  display.end();
  assert.equal(display.headlightCount(), 0);
  assert.equal(batch.count, 0);
});
