// 小游戏写实背景：布景规模、可行区域不受影响、资源回收和回退条件。
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, DataUtils, Group, Matrix4, Mesh, Scene, Texture, Vector3 } from 'three';
import { BLOCKS, WORLD } from '../src/minigames/sorter/world.js';

const textures = () => ({ uRoad: { value: new Texture() }, uRoadN: { value: new Texture() }, uPave: { value: new Texture() }, uPaveN: { value: new Texture() }, dispose() {} });
function cars() {
  const models = new Group();
  for (const name of ['sedan', 'hatch', 'suv', 'van', 'lorry']) { const mesh = new Mesh(new BoxGeometry(1.8, 1.4, 4.4)); mesh.name = name; models.add(mesh); }
  return { models, map: new Texture(), mask: new Texture() };
}
const files = { avenue: 160, river: 40, blocks: 60, crossing: 14 };
const make = async name => (await import(`../src/minigames/shared/night/${name}.js`)).build({ textures: textures(), cars: cars() });
const meshes = night => { const list = []; for (const object of night.objects) object.traverse(node => { if (node.isMesh) list.push(node); }); return list; };

for (const [name, limit] of Object.entries(files)) {
  test(`${name} 的绘制次数和三角面受控，更新后位置有效`, async () => {
    const night = await make(name), list = meshes(night);
    assert.ok(list.length <= Math.min(limit, 24), `${list.length} 次绘制`);
    const triangles = list.reduce((sum, { geometry, count = 1 }) => sum + (geometry.index?.count ?? geometry.attributes.position.count) / 3 * count, 0);
    assert.ok(triangles < 40_000, `${triangles} 个三角面（不含车模细节）`);
    night.update({}); night.update({ time: 12.5, distance: 333, pulse: 1, ice: true, reduced: true, whale: true });
    for (const mesh of list) if (mesh.isInstancedMesh) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite), `${mesh.name} 含无效矩阵`);
    night.free();
  });
}

test('极速邮差的楼体不越过原有街区和场地边界', async () => {
  const night = await make('blocks'), box = new Matrix4(), at = new Vector3(), size = new Vector3(), turn = { x: 0, y: 0, z: 0, w: 1, setFromRotationMatrix() { return this; } };
  const inside = (x, z) => Math.abs(x) < WORLD.width / 2 && Math.abs(z) < WORLD.depth / 2;
  for (const mesh of meshes(night).filter(({ name }) => name === 'night-buildings' || name === 'night-cars')) for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, box); box.decompose(at, turn, size);
    const half = mesh.name === 'night-cars' ? [0, 0] : [size.x / 2, size.z / 2];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = at.x + sx * half[0] * .98, z = at.z + sz * half[1] * .98;
      if (inside(x, z)) assert.ok(BLOCKS.some(b => x > b.minX - .2 && x < b.maxX + .2 && z > b.minZ - .2 && z < b.maxZ + .2), `${mesh.name} 侵入街面 ${x.toFixed(1)},${z.toFixed(1)}`);
    }
  }
  assert.equal(night.solid.length, BLOCKS.length + 1);
  night.free();
});

test('退出时几何体、材质和倒影缓冲全部释放并移出场景', async () => {
  const { release } = await import('../src/minigames/shared/night/index.js');
  for (const name of Object.keys(files)) {
    const night = await make(name), scene = new Scene(), left = new Set();
    scene.add(...night.objects);
    for (const mesh of meshes(night)) for (const part of [mesh.geometry, mesh.material]) { left.add(part); part.addEventListener('dispose', () => left.delete(part)); }
    release(night.objects); night.free();
    assert.equal(left.size, 0, `${name} 有 ${left.size} 个资源未释放`);
    assert.equal(scene.children.length, 0);
  }
});

test('低画质和触屏不下载写实背景', async t => {
  const { dressNight } = await import('../src/minigames/shared/night-loader.js'), previous = { matchMedia: globalThis.matchMedia, location: globalThis.location };
  t.after(() => Object.assign(globalThis, previous));
  globalThis.location = { search: '' };
  let asked = 0;
  globalThis.matchMedia = () => { asked++; return { matches: false }; };
  const low = dressNight('sorter', { high: false }), touch = dressNight('sorter', { high: true });
  assert.equal(low.active || touch.active, false);
  assert.equal(asked, 1);
  low.update({}); touch.dispose();
});

test('灯光图的半精度转换与 three 一致', async () => {
  const { toHalf } = await import('../src/minigames/shared/night/kit.js');
  assert.equal(toHalf(0), 0);
  for (let value = 1e-4; value < 60; value *= 1.07) assert.ok(Math.abs(DataUtils.fromHalfFloat(toHalf(value)) - value) <= value / 1000, String(value));
  assert.equal(toHalf(500), toHalf(60));
});
