import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, MeshBasicMaterial, Ray, Scene, Vector3 } from 'three';
import { OVERVIEW } from '../src/world/controls.js';
import { LAYOUT } from '../src/world/catalog.js';
import { BUILDERS } from '../src/world/places.js';
import * as exteriors from '../src/world/exteriors.js';
import { bake } from '../src/world/kit.js';
import { createVenueLod } from '../src/world/lod.js';
import { buildFinance, FIN_PARTS, HEROES } from '../src/world/cbd.js';
import { buildLots, buildNetwork, distToLine } from '../src/world/world.js';

const clear = LAYOUT.filter(place => place.clear).map(({ pos, clear }) => [...pos, clear])
  .concat(HEROES.map(({ x, z, w }) => [x, z, w * 1.2]));
const { roads, majors } = buildNetwork(clear);
function mockCanvas(t) {
  const original = globalThis.document;
  t.after(() => { globalThis.document = original; });
  const context = {
    clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {}, putImageData() {},
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
}

const cases = [
  ['arcade', 49, [0, 22, 0], [0, 6, 13]],
  ['gold', 65, [0, 20, 0], [0, 5, 9]],
];

for (const [id, height, label, entrance] of cases) {
  test(id + ' 地标在原位置留出车道并保留远景屋顶轮廓', t => {
    mockCanvas(t);

    const { group, anchor, hub } = (exteriors[id] ?? BUILDERS[id])('high');
    assert.deepEqual(anchor.toArray(), label);
    assert.deepEqual(hub.toArray(), entrance);
    // 对实际构件逐件抽样，避开会跨过不规则地块边缘的整屋包围盒。
    const [x, z] = LAYOUT.find(place => place.id === id).pos;
    const nearbyRoads = roads.filter(road => distToLine(road.pts, x, z) < 60);
    group.updateMatrixWorld(true);
    group.traverse(mesh => {
      if (!mesh.isMesh || mesh.userData.groundGlow || mesh.isInstancedMesh) return;
      const bounds = new Box3().setFromObject(mesh, true);
      const width = Math.max(1, Math.ceil(bounds.max.x - bounds.min.x));
      const depth = Math.max(1, Math.ceil(bounds.max.z - bounds.min.z));
      for (let i = 0; i <= width; i++) for (let j = 0; j <= depth; j++) {
        const px = x + bounds.min.x + i / width * (bounds.max.x - bounds.min.x);
        const pz = z + bounds.min.z + j / depth * (bounds.max.z - bounds.min.z);
        for (const road of nearbyRoads) {
          assert.ok(distToLine(road.pts, px, pz) > road.w / 2, `外观应避开车道 ${px - x} ${pz - z}`);
        }
      }
    });

    const bakedNeon = new MeshBasicMaterial({ vertexColors: true });
    bake(group, bakedNeon);
    const { far } = createVenueLod(id, group);
    assert.ok(far.children.length > 0 && far.children.length <= 2);
    const bounds = new Box3().setFromObject(far, true);
    assert.ok(bounds.max.y >= height, '远景应保有增高后的屋顶轮廓');
  });
}

test('游戏厅像素幕墙仅在近景播放并尊重减少动态效果', t => {
  mockCanvas(t);
  const { group, update } = exteriors.arcade('high');
  bake(group, new MeshBasicMaterial({ vertexColors: true }));
  const { near, far, update: updateLod } = createVenueLod('arcade', group);
  const display = near.getObjectByName('像素幕墙');
  const texture = display.material.map;
  const blade = display.parent.children.find(mesh => mesh.userData.sign).material.map;
  const bulbs = display.parent.children.find(mesh => mesh.isInstancedMesh).instanceColor;
  const trails = display.parent.children.find(object => object.isGroup).children[0];
  const versions = () => [texture.version, blade.version, bulbs.version];
  assert.ok(far.children.every(mesh => !mesh.material.map));
  const opening = versions();
  update(1, { reduced: false });
  assert.ok(versions().every((version, i) => version > opening[i]));
  assert.notEqual(trails.rotation.z, 0);

  update(1, { reduced: true });
  const staticFrame = versions();
  assert.equal(trails.rotation.z, 0);
  update(2, { reduced: true });
  assert.deepEqual(versions(), staticFrame);

  updateLod(new Vector3(0, 1000, 1500));
  assert.equal(near.visible, false);
  update(3, { reduced: false });
  assert.deepEqual(versions(), staticFrame);
  assert.equal(trails.rotation.z, 0);
});

test('金店外观与相邻金融楼裙房留有净距', t => {
  mockCanvas(t);
  buildFinance(new Scene(), buildLots(majors, clear), [], []);
  const [x, z] = LAYOUT.find(place => place.id === 'gold').pos;
  const podiums = FIN_PARTS.filter(lot => lot.y === 0 && Math.hypot(lot.x - x, lot.z - z) < 100);
  assert.ok(podiums.length);
  const { group } = exteriors.gold('high');
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material.depthWrite) return;
    const bounds = new Box3().setFromObject(mesh, true);
    for (const lot of podiums) {
      if (bounds.min.y >= lot.h) continue;
      const sin = Math.sin(lot.rot), cos = Math.cos(lot.rot);
      const nx = Math.max(1, Math.ceil(bounds.max.x - bounds.min.x));
      const nz = Math.max(1, Math.ceil(bounds.max.z - bounds.min.z));
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const dx = x + bounds.min.x + (bounds.max.x - bounds.min.x) * i / nx - lot.x;
        const dz = z + bounds.min.z + (bounds.max.z - bounds.min.z) * j / nz - lot.z;
        assert.ok(Math.abs(dx * cos - dz * sin) > lot.w / 2 || Math.abs(dx * sin + dz * cos) > lot.d / 2,
          `金楼应与相邻裙房留有净距 ${bounds.min.toArray()} ${bounds.max.toArray()} / ${lot.x-x} ${lot.z-z}`);
      }
    }
  });
});

test('金冠在默认总览的金融塔楼间露出', t => {
  mockCanvas(t);
  const lots = buildLots(majors, clear);
  const { used } = buildFinance(new Scene(), lots, [], []);
  const [x, z] = LAYOUT.find(place => place.id === 'gold').pos;
  const { group } = exteriors.gold('high');
  const crown = group.getObjectByName('金冠');
  assert.ok(crown, '应存在金冠实体');
  const target = new Box3().setFromObject(crown).getCenter(new Vector3()).add(new Vector3(x, 0, z));
  const camera = new Vector3(...OVERVIEW.pos);
  const parts = [...FIN_PARTS, ...HEROES, ...lots.filter(lot => !used.has(lot))];
  const up = new Vector3(0, 1, 0);
  const across = up.clone().cross(camera.clone().sub(target)).normalize();
  for (const offset of [-5, 0, 5]) {
    const point = target.clone().addScaledVector(across, offset);
    const distance = camera.distanceTo(point);
    for (const { x, y = 0, z, w, d = w, h, rot = 0 } of parts) {
      const local = p => p.clone().sub(new Vector3(x, 0, z)).applyAxisAngle(up, -rot);
      const origin = local(camera);
      const ray = new Ray(origin, local(point).sub(origin).normalize());
      const hit = ray.intersectBox(new Box3(new Vector3(-w / 2, y, -d / 2), new Vector3(w / 2, y + h, d / 2)), new Vector3());
      assert.ok(!hit || hit.distanceTo(origin) >= distance, `金冠被金融楼遮挡 ${x}, ${z}`);
    }
  }
});
