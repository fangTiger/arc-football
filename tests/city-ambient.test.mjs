import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { buildNetwork } from '../src/world/world.js';
import { LAYOUT } from '../src/world/catalog.js';
import { planVenueSites, SITE_WALK_Y } from '../src/world/venue-sites.js';

const sites = planVenueSites();
const { roads } = buildNetwork(sites);

test('城市车流使用双向靠右车道，按档位减量且不可拾取', async () => {
  const { buildAmbientTraffic, packTraffic } = await import('../src/world/ambient-traffic.js');
  const shore = { pts: [[0, -3200], [45, -3200], [300, -3250]], y: [4, 7, 8], cls: 3, w: 10 };
  const { routes, vehicles } = packTraffic(roads, [shore]);
  assert.ok(vehicles.length >= 300 && vehicles.length <= 720);
  assert.ok(routes.some(route => route.road === shore));
  assert.ok(routes.every(route => route.road.name !== 'bridge'));
  const east = { pts: [[0, 0], [300, 0]], cls: 1, w: 20 };
  const lanePair = packTraffic([east], []).routes;
  assert.equal(lanePair.length, 2);
  for (const { direction, points } of lanePair) {
    assert.ok(points.every(point => Math.sign(point[2]) === direction));
  }
  const scene = new Scene();
  const traffic = buildAmbientTraffic(scene, roads, [shore], 'high');
  const meshes = scene.children;
  assert.equal(meshes.length, 2);
  assert.ok(meshes.every(mesh => mesh.isInstancedMesh && mesh.count === vehicles.length));
  assert.ok(meshes.every(mesh => mesh.raycast(null, []) === undefined));
  traffic.update(1, 'medium');
  assert.ok(meshes.every(mesh => Math.abs(mesh.count - vehicles.length / 2) <= 2));
  traffic.update(2, 'low');
  assert.ok(meshes.every(mesh => Math.abs(mesh.count - vehicles.length / 4) <= 2));
});

test('广场近景共享 245 米阈值，远处隐藏并可释放行人实例', async () => {
  const { buildStreetStyle } = await import('../src/world/street-style.js');
  const scene = new Scene();
  const street = buildStreetStyle(scene, roads, [], 'high', {}, []);
  const near = new Vector3(0, 20, 0);
  const far = new Vector3(0, 246, 0);
  street.updateDetails(far, true);
  assert.ok(scene.getObjectByName('city-pedestrians') === undefined, '不应有行人组');
  street.updateDetails(near, true);
  for (let attempt = 0; attempt < 40 && !scene.getObjectByName('city-pedestrians'); attempt++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  const people = scene.getObjectByName('city-pedestrians');
  assert.ok(people?.visible);
  assert.ok(people.children.every(mesh => mesh.isInstancedMesh));
  street.updateDetails(far, true);
  assert.equal(people.visible, false);
  street.releaseDetails();
  assert.ok(people.parent === null, '行人组应已移除');
});

test('楼体遮挡沿车道留出整辆车的安全距离', async () => {
  const { buildAmbientTraffic, footprintClearance } = await import('../src/world/ambient-traffic.js');
  const main = { pts: [[0, 0], [300, 0]], cls: 1, w: 20 };
  const clearance = footprintClearance([{ x: 150, z: 0, w: 12, d: 15 }]);
  const scene = new Scene();
  buildAmbientTraffic(scene, [main], [], 'high', clearance);
  const body = scene.getObjectByName('ambient-traffic-bodies');
  const vertices = body.material.uniforms.uRoute.value.image.data;
  for (let i = 0; i < vertices.length; i += 4) {
    const x = vertices[i];
    if (x > 137 && x < 163) assert.equal(vertices[i + 3], 0);
    if (x > 210 && x < 275) assert.equal(vertices[i + 3], 1);
  }
});

test('总览把更多车灯放到放射路、滨海路和跨链桥引桥', async () => {
  const { packTraffic } = await import('../src/world/ambient-traffic.js');
  const approach = { name: 'bridge-approach', pts: [[-300, -2300], [-290, -2700]], y: [8, 12], cls: 2, w: 40 };
  const { vehicles } = packTraffic(roads, [approach]);
  const count = name => vehicles.filter(car => car.route.road.name === name).length;
  assert.ok(count('radial') >= 230);
  assert.ok(count('shore') >= 100);
  assert.ok(count('bridge-approach') >= 6);
  assert.equal(count('bridge'), 0);
});

test('市集结伴过街与双向车辆错峰，邮局人群落在暖色铺装内', async () => {
  const { packTraffic } = await import('../src/world/ambient-traffic.js');
  const { walkingAreas, walkingPose } = await import('../src/world/pedestrians.js');
  const { marketCrossing } = await import('../src/world/market-crossing.js');
  const { distToLine, onLand } = await import('../src/world/world.js');
  const marketRoad = roads.find(road => road.zone === 'mkt' && road.axis === 0 && road.line === 1 &&
    road.pts[0][1] < 220 && road.pts.at(-1)[1] > 432);
  const post = { ...LAYOUT.find(place => place.id === 'post'), site: sites.find(site => site.id === 'post'), hub: { z: 13 } };
  const patches = walkingAreas({ roads, places: { post }, marketRoad, crossing: marketCrossing(marketRoad), plazaTrees: [], distToLine, onLand,
    clearance: () => Infinity });
  const market = patches.find(patch => patch.x === 995);
  const crowd = market.people.filter(person => person.z > 300);
  assert.ok(crowd.length >= 24);
  const crossing = crowd.filter(person => person.crossing);
  assert.equal(crossing.length, 2);
  const { period, start, duration } = crossing[0].crossing;
  assert.ok(period > start + duration, '过街应在每轮时段内完整结束');
  const before = walkingPose(crossing[0], period - .001), after = walkingPose(crossing[0], period + .001);
  assert.ok(Math.hypot(before.x - after.x, before.z - after.z) < .01, '行人应在同侧路缘等候下一轮');
  const cars = packTraffic(roads, []).vehicles.filter(car => car.route.road === marketRoad);
  let movingAcross = false;
  for (let time = 0; time < 60; time += .1) {
    for (const person of crossing) {
      const pose = walkingPose(person, time);
      const inRoad = distToLine(marketRoad.pts, pose.x, pose.z) < marketRoad.w / 2 + .28;
      if (!inRoad) continue;
      movingAcross = true;
      assert.ok(pose.y >= .67);
      for (const { route, speed, phase, kind } of cars) {
        const along = (phase + time * speed / route.length) % 1;
        const travel = route.direction > 0 ? along : 1 - along;
        const [a, b] = route.points;
        const x = a[0] + travel * (b[0] - a[0]), z = a[2] + travel * (b[2] - a[2]);
        assert.ok(Math.hypot(x - pose.x, z - pose.z) > (kind === 2 ? 6.1 : 3));
      }
    }
  }
  assert.ok(movingAcross);
  const porch = patches.find(patch => patch.x === post.pos[0]);
  assert.ok(porch.people.length >= 4 && porch.people.length <= 10);
  for (const p of porch.people) for (const t of [0, 45, 90, 120]) {
    const { x, y, z } = walkingPose(p, t);
    assert.equal(y, SITE_WALK_Y);
    assert.ok(roads.every(road => road.y || distToLine(road.pts, x, z) > road.w / 2));
  }
});

test('道路距离阈值查询与完整投影一致，包括端点、折角和边界', async () => {
  const { distToLine, nearLine } = await import('../src/world/world.js');
  const path = [[-10, 0], [0, 0], [0, 0], [0, 10], [5, 15]];
  for (const road of [[], path, ...roads.slice(0, 24).map(road => road.pts)]) {
    for (const [x, z] of [[-10, -3], [-13, 0], [0, 0], [4, 2], [1e3, 1e3], [3, 14]]) {
      for (const width of [0, 3, 4, 10, 32]) {
        assert.equal(nearLine(road, x, z, width), distToLine(road, x, z) < width);
      }
    }
  }
});
