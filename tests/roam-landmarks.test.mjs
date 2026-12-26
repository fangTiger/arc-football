import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene } from 'three';
import { createLandmarks, keepTriangles, paneGeometry, shellGeometry } from '../src/world/roam/streets/landmarks.js';
import { LAYOUT } from '../src/world/catalog.js';
import { planVenueSites } from '../src/world/venue-sites.js';
import { same } from './helpers/same.mjs';

const root = new URL('../public/assets/street/', import.meta.url);
const info = JSON.parse(readFileSync(new URL('landmarks.json', root))), file = readFileSync(new URL('landmarks.bin', root));
const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);

/** 每个三角面一组三个点。 */
function triangles(...points) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points.flat(2)), 3));
  return geometry;
}

test('外壳数据完整，法线为单位长度且多数朝外', () => {
  let end = 0;
  for (const [id, model] of Object.entries(info.models)) {
    assert.equal(model.offset, end, id + ' 的数据没有首尾相接');
    end += model.quads * 48;
    const { position, normal, aLook } = shellGeometry(data, model).attributes;
    assert.equal(position.count, model.quads * 4);
    let long = 0;
    for (let i = 0; i < normal.count; i += 4) {
      if (Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) > .02) long++;
      assert.ok(aLook.getX(i) < info.materials.length, '材质编号越界');
    }
    assert.ok(long < model.quads * .01, `${id} 有 ${long} 个面的法线异常`);
  }
  assert.equal(end, data.byteLength);
});

test('外壳不越出场所用地，也不高过原楼的保留部分', () => {
  const sites = planVenueSites();
  for (const [id, model] of Object.entries(info.models)) {
    const site = sites.find(item => item.id === id), geometry = shellGeometry(data, model);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    assert.ok(min.x > site.left && max.x < site.right && min.z > site.back && max.z < site.front, id + ' 越出用地');
    assert.ok(max.y < (id === 'fx' ? 47 : 28), id + ' 过高：' + max.y);
  }
});

test('玻璃面朝外', () => {
  const { position, normal, index } = { ...paneGeometry([[0, 2, 0, 3, 5, 'z'], [0, 2, 0, 3, 5, '-z'], [0, 2, 0, 3, 5, 'x'], [0, 2, 0, 3, 5, '-x']]).attributes, index: null };
  assert.equal(index, null);
  for (let q = 0; q < 4; q++) {
    const at = i => [position.getX(q * 4 + i), position.getY(q * 4 + i), position.getZ(q * 4 + i)], [a, b, c] = [at(0), at(1), at(2)];
    const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(n[0] * normal.getX(q * 4) + n[2] * normal.getZ(q * 4) > 0, '第 ' + q + ' 面绕向与法线相反');
  }
});

test('按三角面中心筛选，顶点数据共用', () => {
  const geometry = triangles([[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 50, 0], [1, 50, 0], [0, 51, 0]]), less = keepTriangles(geometry, (x, y) => y > 26);
  assert.deepEqual([...less.index.array], [3, 4, 5]);
  same(less.attributes.position, geometry.attributes.position, '顶点数据应共用');
});

test('换上外壳后隐去原楼近处部分，退出后全部还原', () => {
  const scene = new Scene(), saved = [];
  for (const id of ['fx', 'exchange']) {
    const venue = new Group(), near = new Group(), [x, z] = LAYOUT.find(place => place.id === id).pos;
    near.name = 'near';
    venue.position.set(x, 0, z);
    const box = new Mesh(triangles([[0, 1, 0], [1, 1, 0], [0, 2, 0]], [[0, 60, 0], [1, 60, 0], [0, 61, 0]]), new MeshStandardMaterial()), loose = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
    const sign = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
    sign.material.map = {}; // 招牌自带贴图，不参与三角面筛选
    sign.userData.sign = true;
    sign.position.y = id === 'fx' ? 29.32 : 15.5;
    near.add(box, sign);
    venue.add(near, loose);
    scene.add(venue);
    saved.push({ near, box, loose, sign, geometry: box.geometry, y: sign.position.y });
  }
  const shells = createLandmarks({ scene, set: { info, data, lights: {} }, uniforms: {}, maps: {}, glass: new MeshBasicMaterial() });
  assert.equal(shells.count, 2);
  for (const { near, box, loose } of saved) {
    assert.equal(near.children.length, 4);
    assert.equal(box.geometry.index.count, 3, '只留下高处的三角面');
    assert.equal(loose.visible, false);
  }
  shells.dispose();
  for (const { near, box, loose, sign, geometry, y } of saved) {
    assert.equal(near.children.length, 2);
    same(box.geometry, geometry, '几何体应还原');
    assert.ok(geometry.attributes.position, '共用的顶点数据不能被清掉');
    assert.equal(loose.visible, true);
    assert.equal(sign.position.y, y);
    assert.equal(sign.scale.x, 1);
  }
});
