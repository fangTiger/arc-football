// 室内写实层：选角、动作映射、材质改写与还原、人物替换与还原、后期通道顶替与还原。
import assert from 'node:assert/strict';
import { readFile, stat, readdir } from 'node:fs/promises';
import test from 'node:test';
import {
  BoxGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  Scene, Texture,
} from 'three';
import { same } from './helpers/same.mjs';
import { createWorker } from '../src/venue/scene-kit.js';
import { createAmbient } from '../src/venue/ambient.js';
import { bakePoses, poseTexture, readPeople } from '../src/world/people-kit.js';
import { createVehicleMeshes } from '../src/venue/bridge/vehicles.js';
import { createFleet } from '../src/venue/realism/cars.js';
import { createLight } from '../src/venue/realism/light.js';
import { LOOKS } from '../src/venue/realism/looks.js';
import { castActor, createCast, useFor } from '../src/venue/realism/people.js';
import { createSurfaces, KIND, kindOf, plain } from '../src/venue/realism/surfaces.js';
import { plantTrees } from '../src/venue/realism/trees.js';
import { isGlass } from '../src/venue/realism/windows.js';

const asset = name => new URL('../public/assets/' + name, import.meta.url);
async function read(path, heights) {
  const info = JSON.parse(await readFile(asset(path + '.json'), 'utf8')), bytes = await readFile(asset(path + '.bin'));
  return readPeople(info, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), heights);
}
const street = await read('street/people');
const heights = Object.fromEntries(['f', 'm'].map(sex => [sex, street.clips.find(clip => clip.sex === sex).height]));
const staff = await read('venue/staff', heights);
const known = new Set([...street.people, ...staff.people].map(({ name }) => name));

test('覆盖除圣诞小屋和体育场以外的 22 处场所', () => {
  assert.equal(Object.keys(LOOKS).length, 22);
  assert.ok(!('stadium' in LOOKS) && !Object.keys(LOOKS).some(id => /xmas|cabin/.test(id)));
});

test('每个场所选到的人物都有素材，且同场不会全是同一个人', () => {
  for (const id of Object.keys(LOOKS)) for (const uniform of [true, false]) {
    const names = Array.from({ length: 10 }, (_, i) => castActor(id, { actor: { uniform } }, i));
    for (const name of names) assert.ok(known.has(name), `${id} 缺少人物 ${name}`);
    if (!uniform && id !== 'lighthouse') assert.ok(new Set(names).size > 3, id + ' 人物重复过多');
  }
});

test('原有动作都能对应到动作捕捉片段', () => {
  const uses = new Set([...street.clips, ...staff.clips].map(({ use, name }) => name === 'work_table' ? 'table' : use));
  for (const action of ['walk', 'wait', 'push', 'carry', 'operate', 'stamp', 'sort', 'wipe', 'gavel', 'inspect', 'write', 'type', 'deliberate', 'sit', 'read', 'lookout', 'sip', '未知动作']) {
    for (const moving of [true, false]) assert.ok(uses.has(useFor(action, moving)), action + ' 没有可用片段');
  }
  assert.equal(useFor('write', true), 'walk');
  assert.equal(useFor('walk', false), 'stand');
});

test('工装人物在各种动作下保持人形', () => {
  for (const person of staff.people) for (const clip of staff.clips.filter(({ sex }) => sex === person.sex)) {
    const { data } = bakePoses(staff, person, [clip]), { position, bone, weight } = person.levels.at(-1);
    let high = -9, low = 9, wide = 0;
    for (let i = 0; i < position.length / 4; i++) {
      const v = [0, 1, 2].map(k => position[i * 4 + k] / 32767 * 2), out = [0, 0, 0];
      for (let j = 0; j < 4; j++) for (let row = 0; row < 3; row++) {
        const at = (bone[i * 4 + j] * 3 + row) * 4;
        out[row] += weight[i * 4 + j] / 255 * (data[at] * v[0] + data[at + 1] * v[1] + data[at + 2] * v[2] + data[at + 3]);
      }
      high = Math.max(high, out[1]); low = Math.min(low, out[1]); wide = Math.max(wide, Math.hypot(out[0], out[2]));
    }
    assert.ok(high > 1 && high < 2.2, `${person.name} ${clip.name} 高度异常：${high.toFixed(2)}`);
    assert.ok(low > -.2 && wide < 1.3, `${person.name} ${clip.name} 肢体异常：${low.toFixed(2)} ${wide.toFixed(2)}`);
  }
});

test('室内新增素材不超过 6 MB', async () => {
  const folder = asset('venue/'), names = await readdir(folder);
  const total = (await Promise.all(names.map(name => stat(new URL(name, folder))))).reduce((sum, { size }) => sum + size, 0);
  assert.ok(total < 6e6, `室内素材 ${(total / 1e6).toFixed(2)} MB`);
});

test('材质归类：金属、木、石、墙面各归其类，发光、透明和带贴图的不动', () => {
  const make = options => new MeshStandardMaterial(options);
  assert.equal(kindOf(make({ color: '#aaa', metalness: .8 }), false), KIND.metal);
  assert.equal(kindOf(make({ color: '#5a3a22', roughness: .7 }), false), KIND.wood);
  assert.equal(kindOf(make({ color: '#d8d4cc', roughness: .4 }), false), KIND.stone);
  assert.equal(kindOf(make({ color: '#d8d4cc', roughness: .95 }), false), KIND.plaster);
  assert.equal(kindOf(make({ color: '#fff' }), true), -1);
  assert.ok(!plain(make({ emissive: '#fff', emissiveIntensity: 1 })));
  assert.ok(!plain(make({ transparent: true })));
  assert.ok(!plain(new MeshBasicMaterial()));
  assert.ok(isGlass(make({ emissive: '#ae7e4c', emissiveIntensity: .42 })) && !isGlass(make({ emissive: '#cb9564', emissiveIntensity: .58 })));
});

test('表面改写离场后完全还原，后来加入的物件也会处理', () => {
  const root = new Group(), cube = new BoxGeometry(), wall = new MeshStandardMaterial({ color: '#887766', roughness: .9, emissive: '#403020', emissiveIntensity: .3 });
  const glass = new MeshStandardMaterial({ emissive: '#52696b', emissiveIntensity: .36, roughness: .44 }), late = new MeshStandardMaterial({ color: '#123456' });
  const before = [wall, glass, late].map(({ onBeforeCompile, customProgramCacheKey, roughness, emissiveIntensity }) => ({ onBeforeCompile, customProgramCacheKey, roughness, emissiveIntensity }));
  root.add(new Mesh(cube, wall), new Mesh(cube, glass));
  const surfaces = createSurfaces(root, { value: null });
  surfaces.scan();
  assert.equal(surfaces.count(), 2);
  assert.ok(wall.emissiveIntensity < .3 && glass.roughness < .2);
  root.add(new Mesh(cube, late));
  surfaces.scan();
  surfaces.scan();
  assert.equal(surfaces.count(), 3);
  surfaces.dispose();
  [wall, glass, late].forEach((material, i) => {
    for (const [key, value] of Object.entries(before[i])) assert.ok(material[key] === value, '未还原 ' + key);
    assert.ok(!material.userData.real);
  });
});

test('灯光只调亮度，离场还原；已有投影灯的场所不再加主光', () => {
  const scene = new Scene(), sky = new HemisphereLight('#fff', '#000', 2), sun = new DirectionalLight('#fff', 1), floor = new Mesh(new BoxGeometry(2, .1, 2), new MeshStandardMaterial());
  scene.add(sky, sun, floor);
  const lit = createLight(scene, null, { reflect: 0, fill: .5 });
  assert.ok(scene.getObjectByName('venue-key-light') && sky.intensity === 1 && floor.receiveShadow);
  lit.dispose();
  assert.ok(!scene.getObjectByName('venue-key-light') && sky.intensity === 2 && sun.intensity === 1 && !floor.receiveShadow && !floor.castShadow);
  sun.castShadow = true;
  const plainLight = createLight(scene, null, { reflect: 0, ambient: 2 });
  assert.ok(!scene.getObjectByName('venue-key-light') && sky.intensity === 4);
  plainLight.dispose();
  assert.equal(sky.intensity, 2);
});

/** 不下载贴图的人物组。 */
function castOf(people) {
  const clips = [...street.clips, ...staff.clips.map(clip => clip.name === 'work_table' ? { ...clip, use: 'table' } : clip)];
  for (const sex of ['f', 'm']) { let start = 0; for (const clip of clips) if (clip.sex === sex) { clip.start = start; start += clip.frames; } }
  const names = people.map((person, i) => castActor('workshop', person, i)), wanted = new Set(names), set = { ...street, clips };
  set.people = [...street.people, ...staff.people].filter(({ name }) => wanted.has(name)).map(person => ({ ...person, map: new Texture(), normalMap: new Texture() }));
  for (const person of set.people) person.pose = poseTexture(set, person, clips.filter(({ sex }) => sex === person.sex));
  return { ...set, castFor: person => names[people.indexOf(person)] };
}

test('真人跟随原有人物的位置，离场后方块人还原', () => {
  const scene = new Scene(), layer = createAmbient({
    scene, seed: 17, recent: () => [], baseline: 10, actors: Array.from({ length: 4 }, () => ({ loop: 'patrol' })), paths: { aisle: [[0, 0, 0], [2, 0, 0], [2, 0, 3]] },
    loops: { patrol: [{ path: 'aisle', action: 'walk' }, { at: [2, 0, 3], action: 'write', duration: [1, 2] }] },
  });
  const camera = new PerspectiveCamera(), group = layer.group, { people } = group.userData;
  camera.position.set(0, 2, 8);
  layer.update(.016, .016, camera);
  const children = group.children.length, colors = people.flatMap(({ slots }) => slots.map(({ color }) => color.r));
  const cast = createCast({ group, set: castOf(people) });
  for (let i = 1; i < 60; i++) { layer.update(.016, i * .016, camera); cast.update(.016, camera); }
  const seen = people.filter(({ visible, yielding }) => visible && !yielding);
  assert.ok(seen.length > 0);
  assert.equal(cast.count(), seen.length);
  const place = new Matrix4(), spots = [];
  for (const mesh of group.children.filter(({ name }) => name === 'venue-person')) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, place); spots.push([place.elements[12], place.elements[14]]); }
  for (const { root } of seen) assert.ok(spots.some(([x, z]) => Math.hypot(x - root.position.x, z - root.position.z) < .01), '真人与原有位置不一致');
  assert.ok(people.some(({ slots }) => slots.some(({ color }) => color.r < 0)), '方块肢体应隐去');
  cast.dispose();
  assert.equal(group.children.length, children);
  assert.ok(!group.userData.taken);
  people.flatMap(({ slots }) => slots).forEach(({ color }, i) => assert.ok(color.r >= 0 && (color.r > 1 || Math.abs(color.r - colors[i]) < 1.01), '肢体颜色未还原'));
});

test('方块人的肢体数据仍可供点击遮挡使用', () => {
  const { root } = createWorker({ clothing: '#fff', helmet: '#fff', seed: 3 });
  let parts = 0;
  root.traverse(({ isMesh }) => { parts += Boolean(isMesh); });
  assert.ok(parts > 5);
});

test('换树只隐去指定颜色的物件，离场还原', () => {
  const scene = new Scene(), crown = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#63745b' })), wall = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ffffff' }));
  scene.add(crown, wall);
  const models = new Group();
  for (const kind of [0, 1]) { const tree = new Group(); tree.name = 'tree_' + kind; tree.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ name: 'leaf' }))); models.add(tree); }
  const undo = plantTrees(scene, { models, map: new Texture() }, { hide: ['63745b'], height: 5, at: [[1, 2], [3, 4], [5, 6]] });
  const trees = scene.children.filter(({ name }) => name === 'venue-tree');
  assert.ok(!crown.visible && wall.visible);
  assert.equal(trees.reduce((sum, { count }) => sum + count, 0), 3);
  assert.ok(trees.every(mesh => mesh instanceof InstancedMesh));
  undo();
  assert.ok(crown.visible && scene.children.length === 2);
});

test('跨链桥交易车辆换成车模：位置与数量同步，原车身隐去仍可点选，离场还原', () => {
  const root = new Group(), display = createVehicleMeshes(root, 6);
  const models = new Group();
  for (const name of ['lorry', 'sedan', 'van']) { const mesh = new Mesh(new BoxGeometry(2, 2, 6)); mesh.name = name; models.add(mesh); }
  const bodies = root.children.filter(({ userData }) => userData.vehicle), before = root.children.length;
  assert.equal(bodies.length, 3);
  const fleet = createFleet({ root, set: { models, map: new Texture(), mask: new Texture() } });
  display.begin();
  display.add({ action: { vehicle: 'truck', boxes: 5 } }, 3, 0, 4, 0);
  display.add({ action: { vehicle: 'truck', boxes: 1 } }, 9, 0, 4, 0);
  display.add({ action: { vehicle: 'van' } }, 6, 0, 4, 0);
  display.end();
  fleet.update();
  const count = kind => root.getObjectByName('venue-fleet-' + kind).count;
  assert.deepEqual(['truck', 'sports', 'van'].map(count), [2, 0, 1]);
  const truck = bodies.find(({ userData }) => userData.vehicle.kind === 'truck');
  same(root.getObjectByName('venue-fleet-truck').instanceMatrix, truck.instanceMatrix, '新旧车身共用位置');
  assert.ok(bodies.every(({ visible }) => !visible));
  fleet.dispose();
  assert.ok(bodies.every(({ visible }) => visible) && root.children.length === before, '离场后还原');
});
