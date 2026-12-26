import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { OVERVIEW } from '../src/world/controls.js';
import * as harbour from '../src/world/harbour.js';
import { northHeight, northTerrain } from '../src/world/macro.js';
import { buildNetwork, distToLine } from '../src/world/world.js';
import { facade } from '../src/world/facade.js';
import { buildShips } from '../src/world/ships.js';

function skyline(quality) {
  const scene = new Scene();
  const { majors } = buildNetwork([], { quality });
  const bridge = majors.find(road => road.name === 'bridge');
  const terrain = northTerrain(scene, quality);
  terrain.updateMatrixWorld();
  return { scene, ...harbour.harbourSkyline(scene, quality, bridge, terrain) };
}

test('四座临海高塔有独立的冠形，观景平台投影落在顶栏下方', () => {
  const { scene, lots, roads } = skyline('high');
  const shafts = lots.filter(lot => lot.style === 10);
  assert.equal(shafts.length, 4);
  assert.equal(new Set(shafts.map(lot => lot.h)).size, 4);
  const gaps = shafts.slice(1).map(({ x }, i) => x - shafts[i].x);
  assert.equal(new Set(gaps).size, 3);
  assert.equal(scene.getObjectByName('harbour-spires').count, 1);
  assert.ok(scene.getObjectByName('harbour-sloped-crown'));
  for (const shaft of shafts) {
    const base = lots.find(lot => lot.x === shaft.x && lot.occ === .28);
    for (const avenue of roads.slice(1, 5)) {
      assert.ok(distToLine(avenue.pts, base.x, base.z) > (avenue.w + base.d) / 2,
        '临海塔基座应为沿岸大道留出通行空间');
    }
  }

  const camera = new PerspectiveCamera(OVERVIEW.fov, 1440 / 900, 3, 30_000);
  camera.position.fromArray(OVERVIEW.pos);
  camera.lookAt(...OVERVIEW.target);
  camera.updateMatrixWorld();
  const platforms = lots.filter(lot => lot.occ === .85);
  assert.equal(platforms.length, 3);
  for (const { x, y, z, w, h, d } of platforms) {
    for (const dx of [-w / 2, w / 2]) for (const dz of [-d / 2, d / 2]) {
      const top = new Vector3(x + dx, y + h + 1.1, z + dz).project(camera);
      assert.ok((1 - top.y) * 450 > 65, '观景平台屋顶与顶栏之间应留出间隙');
    }
  }
});

test('对岸沿海大道和街道都有路灯分级，四座塔四周的楼高于远离塔的楼', () => {
  const { lots, roads, litRoads } = skyline('high'), shafts = lots.filter(lot => lot.style === 10);
  assert.ok(litRoads.length > 50 && litRoads.length <= roads.length);
  assert.ok(litRoads.every(({ cls, y }) => cls < 3 && y.every(Number.isFinite)) && litRoads.some(({ cls }) => cls === 1));
  const tallest = near => { const hs = lots.filter(({ x, y, style }) => y < 45 && style < 2 && near(Math.min(...shafts.map(s => Math.abs(s.x - x))))).map(({ h }) => h).sort((a, b) => b - a); return hs[Math.floor(hs.length * .1)]; };
  assert.ok(tallest(d => d > 45 && d < 220) > tallest(d => d > 600) * 1.15, '塔的四周应逐级升高');
  assert.ok(shafts.every(({ x, h }) => lots.every(b => b.style > 1 || Math.abs(b.x - x) > 220 || b.h < h * .85)), '四周的楼不能盖过塔');
});

test('低档保留山脊、静态对岸窗光和靠泊船，省略障碍灯和航行船', () => {
  const low = skyline('low');
  assert.ok(low.lots.length > 0);
  assert.ok(low.scene.getObjectByName('harbour-mountain'));
  assert.ok(low.lights.length > 0);
  assert.equal(low.beacons.length, 0);
  const material = facade({ harbour: true });
  assert.equal(material.defines.HARBOUR_WINDOWS, 1);
  assert.equal(material.defines.HARBOUR_TWINKLE, undefined);

  const context = {
    fillRect() {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const document = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    const scene = new Scene();
    const ships = buildShips(scene, [], [], 'low');
    assert.ok(ships.ships > 0);
    assert.ok(ships.ships < buildShips(new Scene(), [], [], 'high').ships);
    assert.ok(scene.children.every(child => !child.isGroup));
  } finally {
    globalThis.document = document;
  }
});

test('低档简化山体网格，给对岸楼群保留移动端三角面预算', () => {
  const scene = new Scene();
  const high = northTerrain(scene, 'high');
  const low = northTerrain(scene, 'low');
  assert.ok(low.geometry.index.count <= high.geometry.index.count / 4);
});

test('对岸地形按列采样与完整网格垂直射线命中同一高度', () => {
  for (const quality of ['high', 'low']) {
    const terrain = northTerrain(new Scene(), quality);
    const sample = harbour.createSlopeSampler(terrain);
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    const positions = terrain.geometry.attributes.position;
    const vertices = [0, 5, positions.count - 1, Math.floor(positions.count / 2)]
      .map(i => [positions.getX(i), positions.getZ(i)]);
    for (const [x, z] of [...vertices, [-3250, -3130], [-780, -3050], [1350, -3670], [-900, -1000], [30000, -4000]]) {
      ray.ray.origin.set(x, 1500, z);
      const expected = ray.intersectObject(terrain, false)[0]?.point.y ?? northHeight(x, z);
      assert.ok(Math.abs(sample(x, z) - expected) < 1e-8, quality + ' 地形高度不同于完整射线，坐标 ' + x + ' ' + z);
    }
  }
});
