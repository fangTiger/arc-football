import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { BoxGeometry, IcosahedronGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene, ShaderMaterial, SphereGeometry, Texture } from 'three';
import { bakePoses, readPeople } from '../src/world/roam/streets/people.js';
import { createGrove, createSurfaces } from '../src/world/roam/streets/realism.js';
import { planStreets, roadGap } from '../src/world/roam/streets/placement.js';
import { financeLayout } from '../tools/street-kit/layout.mjs';
import { same } from './helpers/same.mjs';

const file = name => new URL('../public/assets/street/' + name, import.meta.url);
const plan = JSON.parse(await readFile(file('plan.json'), 'utf8'));
const info = JSON.parse(await readFile(file('people.json'), 'utf8'));
const bytes = await readFile(file('people.bin'));
const set = readPeople(info, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const SPAN = 2;

/** 按姿势贴图把一个人物的顶点算出来。 */
function posed(person, clip) {
  const { data } = bakePoses(set, person, [clip]), { position, bone, weight } = person.levels[2], points = [];
  for (let i = 0; i < position.length / 4; i++) {
    const v = [0, 1, 2].map(k => position[i * 4 + k] / 32767 * SPAN), out = [0, 0, 0];
    for (let j = 0; j < 4; j++) for (let row = 0; row < 3; row++) {
      const at = (bone[i * 4 + j] * 3 + row) * 4;
      out[row] += weight[i * 4 + j] / 255 * (data[at] * v[0] + data[at + 1] * v[1] + data[at + 2] * v[2] + data[at + 3]);
    }
    points.push(out);
  }
  return points;
}

test('行人路线和停留点不在车道上', async () => {
  const { roads } = planStreets(await financeLayout(), plan.area), { walks, stands } = plan.crowd;
  assert.ok(walks.length > 50 && stands.length > 40);
  const clear = (x, z, what) => assert.ok(roads.every(road => roadGap(x, z, road) > 0), what + '进了车道');
  for (const { points: [[ax, az], [bx, bz]], count } of walks) {
    assert.ok(count >= 0);
    for (let t = 0; t <= 1; t += .1) clear(ax + (bx - ax) * t, az + (bz - az) * t, '步行路线');
  }
  for (const { x, z } of stands) clear(x, z, '停留的人');
});

test('每个人物在各种动作下都保持人形，双脚贴地', () => {
  assert.ok(set.people.length === 20);
  for (const person of set.people) for (const clip of set.clips.filter(({ sex }) => sex === person.sex)) {
    const points = posed(person, clip), high = Math.max(...points.map(p => p[1])), low = Math.min(...points.map(p => p[1]));
    const wide = Math.max(...points.map(p => Math.hypot(p[0], p[2])));
    assert.ok(high > 1.45 && high < 2.1, `${person.name} ${clip.name} 身高异常：${high.toFixed(2)}`);
    assert.ok(Math.abs(low) < .12, `${person.name} ${clip.name} 脚离地：${low.toFixed(2)}`);
    assert.ok(wide < 1.1, `${person.name} ${clip.name} 肢体拉伸：${wide.toFixed(2)}`);
  }
});

test('人物贴图齐全，单人素材不超过 0.4 MB', async () => {
  for (const i of set.people.keys()) {
    const name = 'people-' + String(i).padStart(2, '0'), sizes = await Promise.all([stat(file(name + '.webp')), stat(file(name + '-n.webp'))]);
    assert.ok(sizes[0].size + sizes[1].size < 4e5, name + ' 过大');
  }
});

test('场所外墙材质在退出漫游后完全还原', () => {
  const scene = new Scene(), wall = new MeshStandardMaterial({ color: '#8a7a66' }), city = new MeshStandardMaterial();
  city.userData.cityFacade = true;
  const { onBeforeCompile, customProgramCacheKey } = wall;
  scene.add(new Mesh(new BoxGeometry(4, 4, 4), wall), new Mesh(new BoxGeometry(4, 4, 4), city));
  const lit = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ emissiveMap: new Texture() })); // 亮着的窗
  scene.add(lit);
  const surfaces = createSurfaces({ scene, uniforms: {}, maps: {}, skip: () => false });
  surfaces.scan();
  surfaces.scan();
  assert.ok(surfaces.count() === 1, '只改平涂外墙');
  assert.ok(wall.onBeforeCompile !== onBeforeCompile);
  surfaces.dispose();
  same(wall.onBeforeCompile, onBeforeCompile, '着色钩子');
  same(wall.customProgramCacheKey, customProgramCacheKey, '缓存键');
});

test('城区以外的铺地、树篱和底层地面在退出漫游后还原', () => {
  const scene = new Scene(), paving = new Mesh(new BoxGeometry(), new MeshBasicMaterial()), props = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  paving.name = 'roam-street-paving';
  props.name = 'roam-street-props';
  const code = 'vec2 portInset; if (dist < 290.) { }', ground = new Mesh(new BoxGeometry(), new ShaderMaterial({ uniforms: { uT: { value: 0 } }, fragmentShader: code }));
  scene.add(paving, props, ground);
  const { onBeforeCompile } = paving.material, surfaces = createSurfaces({ scene, uniforms: {}, maps: {}, skip: () => false });
  surfaces.scan();
  surfaces.scan();
  assert.equal(surfaces.count(), 3);
  assert.ok(ground.material.fragmentShader !== code && props.material.color.r < .5);
  surfaces.dispose();
  assert.equal(ground.material.fragmentShader, code);
  assert.equal(props.material.color.r, 1);
  same(paving.material.onBeforeCompile, onBeforeCompile, '铺地着色钩子');
});

test('圆球树在附近换成真树，离开后恢复原位', () => {
  const scene = new Scene(), round = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshStandardMaterial({ flatShading: true }), 2);
  round.setMatrixAt(0, new Matrix4().makeScale(2, 2, 2).setPosition(10, 1, 0));
  round.setMatrixAt(1, new Matrix4().makeScale(2, 2, 2).setPosition(900, 1, 0));
  const site = new Group(), leaf = new InstancedMesh(new SphereGeometry(.5, 8, 5), new MeshStandardMaterial(), 1);
  site.name = 'site-furniture-fx';
  leaf.setMatrixAt(0, new Matrix4().makeScale(4, 5, 4).setPosition(0, 5, 20));
  site.add(leaf);
  scene.add(round, site);
  const before = [...round.instanceMatrix.array], leafBefore = [...leaf.instanceMatrix.array];
  const grove = createGrove({ scene, kept: () => true, build: count => [0, 1].map(() => {
    const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), count);
    mesh.computeBoundingSphere();
    return [mesh];
  }) });
  grove.scan();
  grove.update({ x: 0, y: 5, z: 0 });
  assert.ok(grove.meshes.reduce((sum, mesh) => sum + mesh.count, 0) === 2, '附近两棵换成真树');
  assert.ok(round.instanceMatrix.array[0] === 0 && round.instanceMatrix.array[16] === 2, '只收起附近的圆球');
  grove.dispose();
  assert.deepEqual([...round.instanceMatrix.array], before);
  assert.deepEqual([...leaf.instanceMatrix.array], leafBefore);
});
