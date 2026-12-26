import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';
import { buildRoofs, PARTS, planRoof } from '../src/world/skyline/roofs.js';

const lots = [];
for (let i = 0; i < 400; i++) lots.push({ x: (i % 20) * 60 - 600, z: Math.floor(i / 20) * 60 - 600, w: 8 + i * 7 % 33, d: 9 + i * 11 % 31, h: 8 + i * 13 % 80, rot: i % 5 * .3, style: i % 4 });

test('屋顶设备都在女儿墙以内，互不重叠，每次结果相同', () => {
  for (const lot of lots) {
    const plan = planRoof(lot);
    assert.equal(JSON.stringify(plan), JSON.stringify(planRoof(lot)));
    plan.forEach(([name, u, v, , , su, sv], i) => {
      assert.ok(name in PARTS, name);
      assert.ok(Math.abs(u) + su / 2 <= lot.w / 2 - .3 && Math.abs(v) + sv / 2 <= lot.d / 2 - .3, `${name} 超出屋面`);
      for (const [other, a, b, , , ou, ov] of plan.slice(0, i)) assert.ok(Math.abs(a - u) >= (ou + su) / 2 || Math.abs(b - v) >= (ov + sv) / 2, `${name} 与 ${other} 重叠`);
    });
  }
});

test('近处画细件，远处只剩方块，画面外不画', () => {
  const roofs = buildRoofs(lots, { uSkyline: { value: 1 } }), camera = new PerspectiveCamera(45, 1.6, 1, 9000);
  const look = (x, y, z, tx, ty, tz) => {
    camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(); roofs.update(camera);
    return Object.fromEntries(roofs.meshes.map(mesh => [mesh.name.slice(13), mesh.count]));
  };
  const near = look(0, 160, 500, 0, 0, 0), far = look(0, 3200, 3200, 0, 0, 0), away = look(0, 160, 1200, 0, 160, 5000);
  assert.ok(near.stairs > 20 && near.cooler > 20 && near.cornice > 20);
  assert.ok(far.block > 100 && !far.stairs && !far.cooler && !far.cornice);
  assert.equal(Object.values(away).reduce((sum, count) => sum + count, 0), 0);
  for (const mesh of roofs.meshes) assert.ok(mesh.count <= mesh.instanceMatrix.count);
  roofs.dispose();
});
