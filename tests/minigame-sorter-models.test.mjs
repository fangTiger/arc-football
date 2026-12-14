import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Matrix4, Scene, Sprite, Vector3 } from 'three';
import { disposeMarket } from '../src/venue/market-scene.js';
import { createNameplates } from '../src/minigames/sorter/nameplates.js';
import { createStreetView } from '../src/minigames/sorter/view.js';
import { sorterCopy } from '../src/minigames/sorter/copy.js';
import { createFleet } from '../src/minigames/sorter/fleet.js';
import * as visual from '../src/minigames/sorter/scene.js';
import { goldHaloRadius, scatterYaw } from '../src/minigames/sorter/scene.js';
import { blockHidesTrain } from '../src/minigames/sorter/street.js';
import { move, updateTail, vehicle } from '../src/minigames/sorter/vehicles.js';

const close = (a, b) => Math.abs(a - b) < .0001;

test('同一车型的玩家与抢单车模型均放大三成', () => {
  const scene = new Scene();
  const fleet = createFleet(scene);
  for (const id of [0, 1]) {
    fleet.draw(vehicle(id, 0, 0), 0, 0, 0);
    const matrix = new Matrix4();
    scene.children.at(-1).getMatrixAt(0, matrix);
    const scale = new Vector3().setFromMatrixScale(matrix);
    assert.ok(close(scale.x, (id ? .88 : 1.13) * 1.3));
    assert.ok(close(scale.x, scale.y) && close(scale.y, scale.z));
  }
});

test('普通地面信被替换后完整保留三百毫秒，新信从路面弹起', () => {
  assert.equal(typeof visual.createStreetMailTransitions, 'function');
  const track = visual.createStreetMailTransitions();
  const first = { id: 1 }, next = { id: 2 };
  track.update([first], 0);
  track.update([next], .5);
  const half = track.update([next], .65);
  assert.equal(half.fading.length, 1);
  assert.ok(close(half.fading[0].opacity, .5));
  assert.ok(half.birth(next.id) > 0 && half.birth(next.id) < 1);
  assert.equal(track.update([next], .81).fading.length, 0);
  track.reset();
  assert.equal(track.update([first], 0).birth(first.id), 1);
});

test('加速镜头平滑拓宽六度并稍微后移', () => {
  const view = createStreetView(), car = vehicle(0, 0, 0);
  view.fit(1440, 900);
  view.follow(car, car, 1, 0);
  const fov = view.camera.fov, y = view.camera.position.y;
  view.follow(car, car, 1, 0, .5);
  assert.ok(close(view.camera.fov, fov + 3) && view.camera.position.y > y);
  view.follow(car, car, 1, 0, 1);
  assert.ok(close(view.camera.fov, fov + 6));
});

test('八十格长龙逐封实例化的尺寸与实际轨迹留出可见空隙', () => {
  assert.equal(typeof visual.tailLetterScale, 'function');
  for (const n of [3, 18, 37, 80]) {
    const car = vehicle(0, -33, -21);
    car.cargo = Array.from({ length: n }, (_, i) => ({ id: i, bag: 'EUR' }));
    updateTail(car);
    car.vx = 7;
    for (let tick = 0; tick < 530; tick++) move(car);
    assert.equal(car.tail.length, n);
    const envelopeWidth = visual.tailLetterScale(car.vehicle) * 1.38;
    for (let i = 1; i < n; i++) {
      assert.ok(car.tail[i - 1].x - car.tail[i].x > envelopeWidth + .04, '同一排信要看得到格间路面');
    }
  }
});

test('吸信从信列最后一格起飞，经高弧穿入筒口，半空至少五封分得开', () => {
  assert.equal(typeof visual.deliveryFlight, 'function');
  const tail = { x: 13, z: 8, bag: 'EUR' }, box = { x: -3, z: 0 };
  const point = p => visual.deliveryFlight(tail, box, p, new Vector3());
  const start = point(0), end = point(1);
  assert.ok(start.x === tail.x && start.z === tail.z && start.y < .6);
  assert.ok(end.x === box.x && close(end.z, box.z + .84) && close(end.y, 1.65));
  assert.ok(point(.5).y > 4.5, '半程须明显高于车头名牌');
  const view = createStreetView(), car = vehicle(0, 0, 0);
  view.fit(1440, 810); view.follow(car, car, 1);
  const trail = Array.from({ length: 6 }, (_, i) => {
    const p = point(.12 + i * .08);
    return view.project(p.x, p.z, p.y);
  });
  for (let i = 1; i < trail.length; i++) {
    assert.ok(Math.hypot((trail[i].left - trail[i-1].left) * 14.4, (trail[i].top - trail[i-1].top) * 8.1) > 20);
  }
});

test('金环在低动态模式常亮，普通模式有可见的脉动', () => {
  const radii = mode => [0, .2, .4, .6, .8, 1].map(time => goldHaloRadius(time, mode));
  const still = radii(true), moving = radii(false);
  assert.ok(still.every(r => r === still[0] && r > 1));
  assert.ok(Math.max(...moving) - Math.min(...moving) > .2);
});

test('仅淡化从相机看挡住玩家或尾格的楼栋，路过后恢复', () => {
  const box = new Box3(new Vector3(-20, .18, -10), new Vector3(-5, 4.2, 10));
  const ray = new Vector3(-2, 30, 26).normalize();
  const player = { x: 2, z: -11, vehicle: 0, tail: [] };
  assert.ok(!blockHidesTrain(box, player, ray));
  assert.ok(blockHidesTrain(box, { ...player, x: -12 }, ray));
  assert.ok(blockHidesTrain(box, { ...player, tail: [{ x: -9, z: -12.5 }] }, ray));
  assert.ok(!blockHidesTrain(box, { ...player, tail: [{ x: -9, z: 13 }] }, ray));
  assert.ok(!blockHidesTrain(box, { ...player, tail: [{ x: -9, z: -18 }] }, ray));
});

test('八名邮差车壳可辨，翻车有翻滚，低动态保持原位', () => {
  const fleet = createFleet(new Scene()), finishes = new Set();
  const cars = Array.from({ length: 8 }, (_, id) => vehicle(id, id, 0));
  for (const car of cars) {
    const body = fleet.draw(car, car.x, 0, 0);
    finishes.add(body.geometry.attributes.color.array.join(','));
  }
  assert.equal(finishes.size, 8);
  const van = fleet.draw({ ...cars[5], vehicle: 2 }, 0, 0, 0);
  const car = cars[5], matrix = new Matrix4();
  car.crashed = 1.8;
  const wreck = fleet.draw(car, car.x, 0, 0, 5, false, 2);
  assert.ok(wreck === van, '长龙散落后应翻滚刚才驾驶的面包车');
  wreck.getMatrixAt(0, matrix);
  assert.ok(Math.abs(matrix.elements[6]) > .08 && matrix.elements[13] > .2);
  fleet.draw(car, car.x, 0, 0, 5, true).getMatrixAt(0, matrix);
  assert.ok(close(matrix.elements[6], 0) && close(matrix.elements[13], .03));
});

test('车头用同一块画布画名字和名次，退出时只释放比赛的资源', t => {
  const painted = [];
  const ctx = { fillRect() {}, clearRect() {}, fillText(s) { painted.push(s); },
    measureText(s) { return { width: s.length * 24 }; } };
  const original = globalThis.document;
  t.after(() => { globalThis.document = original; });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const venueSprite = new Sprite();
  let venueDisposed = false;
  function onDispose() { venueDisposed = true; }
  venueSprite.geometry.addEventListener('dispose', onDispose);
  t.after(() => {
    venueSprite.geometry.removeEventListener('dispose', onDispose);
    venueSprite.material.dispose();
  });
  const scene = new Scene(), view = createStreetView();
  const car = vehicle(2, 0, 0, 'hunter');
  view.fit(1280, 720); view.follow(car, car, 1);
  const plates = createNameplates(scene, view, sorterCopy('zh'));
  plates.begin(); plates.draw(car, 0, 0, [0, 2], 1280, 720);
  assert.deepEqual(painted, ['#2  截胡王']);
  plates.begin(); plates.draw(car, 1, 0, [0, 2], 1280, 720);
  assert.equal(painted.length, 1, '移动不应重绘内容相同的名牌');
  car.crashed = 1;
  plates.begin(); plates.draw(car, 1, 0, [0], 1280, 720);
  assert.ok(scene.children.every(c => !c.visible), '翻车等待重生时隐藏名牌');
  let released = 0;
  const { geometry, material } = scene.children[0];
  for (const resource of [geometry, material, material.map]) resource.addEventListener('dispose', () => released++);
  disposeMarket(scene);
  assert.equal(released, 3);
  assert.equal(venueDisposed, false, '不应释放宿主其他精灵共用的几何体');
});

test('被撞散的信件角度各异，封口向镜头而不会侧成一条线', () => {
  const normal = new Vector3(0, Math.sin(.88), Math.cos(.88));
  const eye = new Vector3(-2, 30, 26).normalize(), up = new Vector3(0, 1, 0);
  const angles = Array.from({ length: 30 }, (_, id) => scatterYaw(id));
  assert.ok(Math.max(...angles) - Math.min(...angles) > .8);
  assert.ok(angles.every(yaw => normal.clone().applyAxisAngle(up, yaw).dot(eye) > .85));
});
