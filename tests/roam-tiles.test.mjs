import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BoxGeometry, MeshBasicMaterial, Vector3 } from 'three';
import { createFar, plainBuildings } from '../src/world/roam/streets/far.js';
import { landGap } from '../src/world/roam/streets/placement.js';
import { CELL, FADE, NEAR, createTiles, instances, release } from '../src/world/roam/streets/tiles.js';
import { same } from './helpers/same.mjs';

const plan = JSON.parse(readFileSync(new URL('../public/assets/street/plan.json', import.meta.url)));
const material = () => new MeshBasicMaterial();
const setup = (extra = {}) => {
  const levels = { solid: material(), distant: material(), fading: material() }, source = new BoxGeometry(), log = { built: 0, dropped: 0 };
  source.userData.coarse = 12;
  const tiles = createTiles({ levels, onBuild: () => log.built++, onDrop: () => log.dropped++, compose: portion => portion, ...extra });
  /** 登记一种零件和它在各格的位置。 */
  const lay = lists => {
    const portions = new Map();
    for (const [name, items] of Object.entries(lists)) {
      tiles.put(name, source, levels.solid);
      for (const item of items) { const key = Math.floor(item[0] / CELL) + ',' + Math.floor(item[2] / CELL); portions.set(key, { ...portions.get(key), [name]: [item] }); }
    }
    tiles.fill(portions);
  };
  return { levels, source, log, tiles, lay };
};
const row = count => Array.from({ length: count }, (_, i) => [i * CELL + 45, 1, 45, 0, 1, 1, 1]);

test('同一零件的各批共用顶点数据，释放一批不影响其他批次', () => {
  const source = new BoxGeometry(), [a, b] = [0, 1].map(() => instances(source, material(), [[1, 2, 3, 0, 1, 1, 1, [4, 5, 6, 7]]], 'x'));
  same(a.geometry.attributes.position, b.geometry.attributes.position, '应共用顶点数据');
  assert.deepEqual([...a.geometry.attributes.aStreet.array], [4, 5, 6, 7]);
  release(a);
  assert.ok(b.geometry.attributes.position.count > 0 && source.attributes.position.count > 0);
});

test('只生成镜头附近的分块，走远后回收，走回来重新生成', () => {
  const { log, tiles, lay } = setup();
  lay({ a: row(20) });
  const start = new Vector3(45, 3, 45), away = new Vector3(19 * CELL, 3, 45);
  tiles.stream(start, Infinity);
  const first = tiles.stats().built;
  assert.ok(first >= 3 && first < 6, '近处分块数 ' + first);
  tiles.stream(away, Infinity);
  assert.equal(log.dropped, first, '远处分块应全部回收');
  tiles.stream(start, Infinity);
  assert.equal(tiles.stats().built, first);
  tiles.dispose();
  assert.equal(log.built, log.dropped);
  assert.equal(tiles.group.children.length, 0);
});

test('零件位置在镜头靠近时才计算，回收后不留下', () => {
  let composed = 0;
  const { tiles, lay } = setup({ compose: portion => { composed++; return portion; } }), start = new Vector3(45, 3, 45), away = new Vector3(19 * CELL, 3, 45);
  lay({ a: row(20) });
  assert.equal(composed, 0);
  tiles.stream(start, Infinity);
  const first = composed;
  assert.ok(first > 0 && first < 6);
  tiles.stream(away, Infinity);
  tiles.stream(start, Infinity);
  assert.ok(composed > first, '走回来应重新计算');
});

test('生成受每帧时间限制，剩下的留到后面几帧', () => {
  const { tiles, lay } = setup({ onBuild() { const until = performance.now() + 1; while (performance.now() < until); } });
  lay(Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['k' + i, [[45, 1, 45, 0, 1, 1, 1]]])));
  tiles.stream(new Vector3(45, 3, 45), 2);
  const { batches } = tiles.stats();
  assert.ok(batches >= 1 && batches < 10, '一帧生成 ' + batches);
  for (let i = 0; i < 40; i++) tiles.stream(new Vector3(45, 3, 45), 2);
  assert.equal(tiles.stats().batches, 30);
});

test('楼面按距离换用近、远、交接三种画法，更远处隐藏', () => {
  const { levels, tiles, lay } = setup();
  lay({ a: row(4) });
  tiles.stream(new Vector3(45, 3, 45), Infinity);
  const at = i => tiles.group.children.find(mesh => Math.abs(mesh.boundingSphere.center.x - (i * CELL + 45)) < 1);
  tiles.dress(new Vector3(45, 3, 45));
  same(at(0).material, levels.solid, '近处用完整画法');
  same(at(1).material, levels.distant, '90 米外用远景画法');
  same(at(2).material, levels.fading, '180 米在交接带上');
  assert.equal(at(3)?.visible ?? false, false);
  assert.ok(2 * CELL > NEAR - FADE && 2 * CELL < NEAR);
});

test('高空飞行时收起全部近景', () => {
  const { levels, tiles, lay } = setup();
  lay({ a: row(3) });
  tiles.stream(new Vector3(45, 3, 45), Infinity);
  tiles.dress(new Vector3(45, 320, 45));
  assert.ok(tiles.group.children.every(mesh => !mesh.visible));
});

test('远景楼面只提交近景范围外的楼，近景与远景合起来不漏楼', () => {
  const far = createFar(plan.buildings, {}, {}), { x, z } = plan.area, eye = new Vector3(x, 3, z);
  far.update(eye);
  const shown = far.mesh.count, near = plan.buildings.filter(b => Math.hypot(b.x - x, b.z - z) + Math.hypot(b.w, b.d) / 2 < NEAR && b.h < 60).length;
  assert.ok(shown > 0 || near === plan.buildings.length);
  assert.ok(shown + near >= plan.buildings.length, `远景 ${shown}，近景 ${near}，共 ${plan.buildings.length}`);
  far.update(new Vector3(x, 900, z));
  assert.equal(far.mesh.count, plan.buildings.length, '高空时全部由远景楼面显示');
  far.dispose();
});

test('岸线外为负，没有岸线数据时视为陆地', () => {
  const coast = [[0, -100], [100, -120]];
  assert.equal(landGap(coast, 50, -100), 10);
  assert.ok(landGap(coast, 50, -130) < 0);
  assert.equal(landGap(undefined, 0, 0), Infinity);
});

test('城区以外的楼任何距离都显示，楼型每次相同', () => {
  const lots = [{ x: 10, z: 20, w: 20, d: 16, h: 24, rot: .1 }, { x: 900, z: 0, w: 30, d: 30, h: 90, rot: 0 }], plain = plainBuildings(lots);
  assert.equal(JSON.stringify(plain), JSON.stringify(plainBuildings(lots)));
  assert.equal(plain[1].kind, 'curtain');
  const far = createFar(plain, {}, {});
  far.update(new Vector3(12, 3, 20));
  assert.equal(far.mesh.count, 2, '贴近时也要画');
  far.dispose();
});
