// 离线底图：网格编号、原件隐藏与还原、投射层挂载与释放、资源完整性。
import assert from 'node:assert/strict';
import { access, readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, PerspectiveCamera, Raycaster, Scene, Texture, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { LOOKS } from '../src/venue/realism/looks.js';
import { meshKey } from '../src/venue/realism/mesh-key.js';
import { hideOriginals, lean, mountPlate } from '../src/venue/realism/plate.js';
import { same } from './helpers/same.mjs';
import { readPack } from './helpers/pack.mjs';

const folder = new URL('../public/assets/venue/plate/', import.meta.url);
const ids = Object.keys(LOOKS).filter(id => LOOKS[id].plate);
const box = (x = 0, color = '#808080') => { const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color })); mesh.position.x = x; return mesh; };
const plateData = keys => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Uint16Array(12), 4));
  geometry.setIndex(new BufferAttribute(new Uint32Array([0, 1, 2]), 1));
  return { geometry, map: new Texture(), info: { half: [1.15, .6], camera: new Matrix4().toArray(), step: .001, low: [0, 0, 0], indices: 3, hide: keys } };
};
const renderer = () => ({ target: null, drawn: 0, getRenderTarget() { return this.target; }, setRenderTarget(target) { this.target = target; }, clear() {}, render() { this.drawn++; } });

test('网格编号只看几何、位置和颜色，与遍历顺序无关', () => {
  const [a, b, c, d] = [box(), box(), box(1), box(0, '#ff0000')];
  for (const mesh of [a, b, c, d]) mesh.updateMatrixWorld(true);
  assert.equal(meshKey(a), meshKey(b));
  assert.notEqual(meshKey(a), meshKey(c));
  assert.notEqual(meshKey(a), meshKey(d));
  const many = count => { const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 4); mesh.count = count; mesh.updateMatrixWorld(true); return meshKey(mesh); };
  assert.notEqual(many(2), many(4), '实例数量不同应得到不同编号');
});

test('隐藏原件后仍可点选，离场时材质和投影还原', () => {
  const scene = new Scene(), baked = box(), live = box(3), before = baked.material;
  baked.castShadow = true;
  scene.add(baked, live);
  scene.updateMatrixWorld(true);
  const hidden = hideOriginals(scene, [meshKey(baked)]);
  assert.equal(hidden.count, 1);
  assert.equal(baked.material.visible, false);
  assert.equal(live.material.visible, true);
  assert.ok(baked.visible, '原件应留在场景中，供点选命中');
  assert.equal(new Raycaster(new Vector3(0, 0, 5), new Vector3(0, 0, -1)).intersectObject(baked).length > 0, true);
  hidden.restore();
  same(baked.material, before, '材质应还原');
  assert.equal(baked.castShadow, true);
});

test('进场时数量为零的批次不算静态件，之后仍能显示', () => {
  const scene = new Scene(), cargo = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 8);
  cargo.count = 0;
  scene.add(cargo);
  scene.updateMatrixWorld(true);
  assert.equal(hideOriginals(scene, [meshKey(cargo)]).count, 0);
  assert.equal(cargo.material.visible, true, '货箱等随数据出现的物件不能被底图藏掉');
});

test('场所调暗灯光时能得出当前明暗比例', () => {
  const scene = new Scene(), lamp = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ color: new Color(.8, .6, .4) }));
  scene.add(lamp);
  scene.updateMatrixWorld(true);
  const { material } = lamp, hidden = hideOriginals(scene, [meshKey(lamp)]);
  assert.equal(hidden.level(), 1);
  material.color.multiplyScalar(.25);
  assert.ok(Math.abs(hidden.level() - .25) < 1e-6);
  hidden.restore();
});

test('投射层挂载、灯窗叠加与释放', () => {
  const scene = new Scene(), baked = box(), glow = new Mesh(new BoxGeometry(), new MeshBasicMaterial()), engine = renderer();
  scene.add(baked, glow);
  scene.updateMatrixWorld(true);
  const children = scene.children.length, data = plateData([meshKey(baked)]);
  let freed = 0;
  for (const resource of [data.geometry, data.map]) resource.addEventListener('dispose', () => freed++);
  const stage = mountPlate(data, scene, engine, { shine: mesh => mesh === glow });
  assert.equal(stage.hidden, 1);
  assert.equal(engine.drawn, 1, '只在挂载时画一次深度');
  assert.ok(engine.target === null, '渲染目标应还原');
  assert.equal(glow.material.blending, AdditiveBlending);
  scene.getObjectByName('venue-plate').traverse(mesh => { if (mesh.isMesh) { const hits = []; mesh.raycast(new Raycaster(), hits); assert.equal(hits.length, 0, '底图不参与点选'); } });
  stage.update();
  stage.dispose();
  assert.equal(scene.children.length, children);
  assert.equal(glow.material.blending, NormalBlending);
  assert.equal(baked.material.visible, true);
  assert.equal(freed, 2, '几何和底图都应释放');
});

test('镜头会移动的露天场所用单独的背景图，其余场所照旧', () => {
  for (const back of [undefined, new Texture()]) {
    const scene = new Scene(), data = { ...plateData([]), back };
    let freed = 0;
    back?.addEventListener('dispose', () => freed++);
    const stage = mountPlate(data, scene, renderer()), meshes = [];
    scene.getObjectByName('venue-plate').traverse(mesh => { if (mesh.isMesh) meshes.push(mesh); });
    const sky = meshes.find(mesh => mesh.material.defines.SKY === 1);
    assert.equal(sky.material.defines.BACK, back ? 1 : 0);
    assert.ok(back ? sky.scale.x > 1000 : sky.scale.x === 1, '没有写距离的背景图应远到不随镜头位置错开');
    assert.ok(sky.material.uniforms.back.value === (back ?? data.map), '背景取色来源');
    stage.dispose();
    assert.equal(freed, back ? 1 : 0, '背景图应随场所释放');
  }
});

test('推近机位的侧图：镜头到位时以侧图为准，离场释放', () => {
  assert.equal(lean(1), 0, '在原机位只用主图');
  assert.equal(lean(.1), 1, '到位后以侧图为准');
  assert.ok(lean(.3) > 0 && lean(.3) < 1 && lean(.3) > lean(.4), '中途平滑过渡');
  const scene = new Scene(), engine = renderer(), side = new Texture(), data = plateData([]), place = (x, z) => new Matrix4().makeTranslation(x, 0, z).toArray();
  data.info.sides = [{ camera: place(0, -10), half: [1, .56] }, { camera: place(6, -10), half: [1, .56] }];
  let freed = 0;
  side.addEventListener('dispose', () => freed++);
  const stage = mountPlate({ ...data, side }, scene, engine), body = scene.getObjectByName('venue-plate').children[0], { uniforms, defines } = body.material;
  assert.equal(engine.drawn, 3, '主机位和两个侧机位各画一次深度');
  assert.equal(defines.SIDES, 2);
  assert.equal(uniforms.sideHome.value.length, 2);
  const camera = new PerspectiveCamera();
  camera.position.z = -10;
  camera.updateMatrixWorld(true);
  stage.update(camera);
  assert.ok(uniforms.lean.value[0] === 1 && uniforms.lean.value[1] < 1);
  stage.dispose();
  assert.equal(freed, 1);
  assert.ok(engine.target === null, '渲染目标应还原');
});

test('每处底图齐全，几何可解码，主体不超过 1.6 MB，侧图不超过 1 MB', async () => {
  await MeshoptDecoder.ready;
  assert.equal(ids.length, 21);
  for (const id of ids) {
    const info = JSON.parse(await readFile(new URL(id + '.json', folder), 'utf8')), bytes = new Uint8Array(await readPack(new URL(id + '.pack', folder)));
    const sizes = await Promise.all(['.json', '.pack', '.webp', ...(info.back ? ['-back.webp'] : [])].map(async kind => (await stat(new URL(id + kind, folder))).size));
    assert.ok(sizes.reduce((a, b) => a + b) <= 1_600_000, `${id} 底图合计 ${sizes.reduce((a, b) => a + b)} 字节`);
    if (info.sides) assert.ok((await stat(new URL(id + '-side.webp', folder))).size <= 1_000_000, id + ' 侧图过大');
    assert.ok(info.hide.length > 3 && info.camera.length === 16, id + ' 说明不完整');
    const position = new Uint16Array(info.vertices * 4), index = new Uint32Array(info.indices);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(position.buffer), info.vertices, 8, new Uint8Array(bytes.subarray(0, info.split)));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), info.indices, 4, new Uint8Array(bytes.subarray(info.split)));
    let top = 0;
    for (const i of index) top = Math.max(top, i);
    assert.ok(top < info.vertices, id + ' 三角面越界');
  }
});

test('工具里的场所脚本与页面启用的底图一一对应', async () => {
  for (const id of ids) await access(new URL(`../tools/venue-plate/venues/${id}.py`, import.meta.url));
});
