import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { inSite } from '../src/world/site-footprint.js';
import { unpackPlan } from '../src/world/roam/streets/packed.js';
import { landGap, lotBox, lotGap, roadBox, roadGap, spatial } from '../src/world/roam/streets/placement.js';
import { publishedPlan, streetScene } from '../tools/street-kit/layout.mjs';

const read = async file => JSON.parse(await readFile(new URL('../public/assets/street/city/' + file, import.meta.url), 'utf8'));
const [shipped, ground, scene] = await Promise.all([read('plan.json'), read('ground.json'), streetScene('city')]);
const plan = unpackPlan(shipped), corners = ({ x, z, w, d, rot }) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => {
  const c = Math.cos(rot), n = Math.sin(rot);
  return [x + (u * w * c + v * d * n) / 2, z + (v * d * c - u * w * n) / 2];
});

test('已发布的外城计划与当前城市布局一致，与光照同批', () => {
  assert.equal(shipped.fingerprint, ground.fingerprint);
  assert.ok(JSON.stringify(publishedPlan(scene)) === JSON.stringify(shipped), '城市布局已改动，请按 tools/street-kit/README.md 重新生成外城');
});

test('紧凑格式还原后与原计划一致', () => {
  assert.equal(plan.buildings.length, scene.plan.buildings.length);
  for (const [i, { shops, kind, seed, faces }] of scene.plan.buildings.entries()) {
    const back = plan.buildings[i];
    assert.ok(back.kind === kind && back.seed === seed && back.shops.length === shops.length);
    assert.ok(faces.every((face, k) => face.street === back.faces[k].street && Boolean(face.hidden) === back.faces[k].hidden));
    for (const [k, shop] of shops.entries()) {
      const other = back.shops[k];
      assert.ok(shop.name === other.name && shop.blade === other.blade && shop.awning === other.awning && Math.hypot(shop.x - other.x, shop.z - other.z) < .03);
    }
  }
});

test('补建楼不压道路、水面、铁路、公园、港口、场所和其他城区的楼', () => {
  const roads = spatial(roadBox, 2, scene.plan.roads), lots = spatial(lotBox, 1, [...scene.inner.flatMap(item => item.buildings), ...plan.buildings.filter(({ infill }) => !infill)]);
  const infill = plan.buildings.filter(item => item.infill);
  assert.ok(infill.length > 3000);
  for (const lot of infill) for (const [x, z] of corners(lot)) {
    assert.ok(roads.near(x, z).every(road => roadGap(x, z, road) > 1), '压到道路');
    assert.ok(landGap(scene.coast, x, z, scene.canal) > 5, '压到水面、铁路、公园或港口');
    assert.ok(!scene.sites.some(site => inSite(site, x, z, 0)), '压到场所');
    assert.ok(lots.near(x, z).every(other => lotGap(x, z, other) > 0), '压到原有楼体');
  }
});

test('外城不与四个城区重复布置，路灯和树不在车道上', () => {
  // 灯和停车按路边位置微调过，允许越过边界几米
  for (const { x, z } of [...plan.buildings, ...plan.lamps, ...plan.trees, ...plan.cars]) assert.ok(scene.inner.every(({ area }) => Math.hypot(x - area.x, z - area.z) > area.r - 12), '与城区重复');
  const roads = spatial(roadBox, 2, scene.plan.roads);
  for (const { x, z } of [...plan.lamps, ...plan.trees]) assert.ok(roads.near(x, z).every(road => roadGap(x, z, road) > .3));
  for (const { points } of plan.crowd.walks) for (const [x, z] of points) assert.ok(landGap(scene.coast, x, z, scene.canal) > 0, '行人走到水面');
});

test('计划文件不超过 2 MB', async () => {
  assert.ok((await stat(new URL('../public/assets/street/city/plan.json', import.meta.url))).size < 2e6);
});
