import assert from 'node:assert/strict';
import test from 'node:test';
import * as world from '../src/world/world.js';
import { LAYOUT } from '../src/world/catalog.js';
import { HEROES } from '../src/world/cbd.js';
import { buildVenueSite, planVenueSites, SITE_WALK_Y } from '../src/world/venue-sites.js';

import { inSite, siteBoundary, SITE_ROAD_WIDTH } from '../src/world/site-footprint.js';
import { along, segmentsOf } from '../src/world/road-topology.js';

const heroBlocks = HEROES.map(h => [h.x, h.z, h.w * 1.2]);

const road = (a, b, extra = {}) => ({ pts: [a, b], cls: 3, w: 8, ...extra });

test('路网诊断区分丁字路口、立交、同线缺口与海岸终点', () => {
  const west = road([0, 0], [20, 0], { zone: 'test', axis: 1, line: 0 });
  const east = road([45, 0], [70, 0], { zone: 'test', axis: 1, line: 0 });
  const junction = road([0, -12], [0, 12]);
  const bridge = road([20, -12], [20, 12], { y: [12, 12] });
  const result = world.roadDeadEnds([west, east, junction, bridge], {
    allow: ([x, z]) => x === 70 || z !== 0, maxGap: 30,
  });
  assert.deepEqual(result.ends.map(end => end.point), [[20, 0], [45, 0]]);
  assert.deepEqual(result.gaps.map(gap => [gap.from, gap.to, gap.length]), [[[20, 0], [45, 0], 25]]);
  const supported = [west, east, junction, road([20, -12], [20, 12]), road([45, -12], [45, 12])];
  const connected = world.roadDeadEnds(supported, { allow: ([x, z]) => x === 70 || z !== 0, maxGap: 30 });
  assert.equal(connected.ends.length, 0);
  assert.equal(connected.gaps.length, 1, '两段都有丁字口时也应报告中间缺口');
});

test('高低档外环内的道路接续，场所环路由同一份矩形地块生成', () => {
  const sites = planVenueSites();
  assert.deepEqual(sites.filter(site => site.id).map(site => site.id), LAYOUT.filter(place => place.clear).map(place => place.id));
  for (const quality of ['high', 'low']) {
    const { roads, allowGap } = world.buildNetwork([...sites, ...heroBlocks], { quality });
    const raw = world.roadDeadEnds(roads, { include: world.insideCityBelt });
    assert.ok(raw.ends.length <= 4, '核心区只保留少量港口作业道路尽头');
    const core = world.roadDeadEnds(roads, {
      include: world.insideCityBelt, allow: world.isGeographicRoadEnd, allowGap, maxGap: 42,
    });
    assert.deepEqual(core.ends.map(({ point, road }) => [point.map(Math.round), road.name ?? road.zone]), []);
    assert.deepEqual(core.gaps.map(gap => gap.length), []);
    for (const site of sites.filter(site => site.id)) {
      const edges = roads.filter(road => road.site === site.id);
      if (site.id === 'fx' || site.id === 'exchange') {
        const shared = roads.filter(road => road.site === 'fx' || road.site === 'exchange');
        for (const { a, b } of segmentsOf(siteBoundary(site, SITE_ROAD_WIDTH / 2))) {
          const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const steps = Math.ceil(length);
          for (let i = 0; i <= steps; i++) {
            const point = along(a, b, i / steps);
            assert.ok(shared.some(road => world.distToLine(road.pts, ...point) < .01), `${site.id} 环路有缺口`);
          }
        }
      } else {
        assert.equal(edges.length, 1, site.id);
        assert.deepEqual(edges[0].pts[0], edges[0].pts.at(-1), site.id);
      }
      assert.ok(roads.some(road => !road.site && road.pts.some(point =>
        edges.some(edge => world.distToLine(edge.pts, ...point) < .01))), site.id);
      const entry = site.entry;
      assert.ok(entry.length >= 2, site.id);
      assert.ok(edges.some(edge => world.distToLine(edge.pts, ...entry.at(-1)) <= edge.w / 2 + 1), site.id);
    }
  }
});

test('场地行人使用与入口相连的步道，近景街具隐藏时保留铺装', async () => {
  const { Group, Vector3 } = await import('three');
  const { walkingAreas, walkingPose } = await import('../src/world/pedestrians.js');
  const site = planVenueSites().find(site => site.id === 'post');
  const scene = new Group(), lights = [];
  const lod = buildVenueSite(scene, site, lights);
  assert.ok(lights.length >= 14);
  assert.ok(scene.getObjectByName('site-paving-post')?.geometry.index.count > 30);
  lod.update(new Vector3(3000, 100, 3000));
  assert.equal(lod.near.visible, false);
  assert.equal(scene.getObjectByName('site-paving-post').visible, true);
  const roads = world.buildNetwork(planVenueSites()).roads;
  const places = { post: { ...LAYOUT.find(place => place.id === 'post'), site, hub: { z: 13 } } };
  const patch = walkingAreas({ roads, places, plazaTrees: [], distToLine: world.distToLine, onLand: world.onLand,
    clearance: () => Infinity }).find(p => p.x === site.x);
  assert.ok(patch.people.length >= 4);
  assert.equal(patch.paving, undefined);
  for (const person of patch.people) for (const t of [0, 15, 30]) {
    const { x, y, z } = walkingPose(person, t);
    assert.equal(y, SITE_WALK_Y);
    assert.ok(inSite(site, x, z));
    assert.ok(roads.every(road => road.y || world.distToLine(road.pts, x, z) > road.w / 2));
  }
});

test('斜交的城区边缘路给楼块角留出道路净距', () => {
  const sites = [...planVenueSites(), ...heroBlocks];
  const { majors, roads } = world.buildNetwork(sites);
  const lots = world.buildLots(majors, sites, { roads });
  const corner = [1278.8, -124.3];
  const edge = roads.find(road => road.name === 'district-edge' && world.distToLine(road.pts, ...corner) < 35);
  assert.ok(edge, '这是市集边缘路与楼块相交的原地块');
  assert.ok(lots.every(lot => Math.hypot(lot.x - corner[0], lot.z - corner[1]) > 1));
});

test('钟楼场地铺装给原有圆形广场留空', async () => {
  const { Group, Ray, Vector3 } = await import('three');
  const site = planVenueSites().find(site => site.id === 'clock');
  const scene = new Group();
  buildVenueSite(scene, site, []);
  const { geometry } = scene.getObjectByName('site-paving-clock');
  const position = geometry.attributes.position;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3();
  const ray = new Ray(new Vector3(35, 2, 3), new Vector3(0, -1, 0));
  for (let i = 0; i < geometry.index.count; i += 3) {
    a.fromBufferAttribute(position, geometry.index.getX(i));
    b.fromBufferAttribute(position, geometry.index.getX(i + 1));
    c.fromBufferAttribute(position, geometry.index.getX(i + 2));
    assert.ok(!ray.intersectTriangle(a, b, c, false, hit), '原广场的石面与发光刻度应保持可见');
  }
});
