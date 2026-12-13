import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Matrix4, Scene, Vector3 } from 'three';
import { createFleet } from '../src/minigames/sorter/fleet.js';
import { goldHaloRadius } from '../src/minigames/sorter/scene.js';
import { blockHidesTrain } from '../src/minigames/sorter/street.js';
import { move, updateTail, vehicle, STEP } from '../src/minigames/sorter/vehicles.js';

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

test('拖件的首封信离开车身，各封之间能看到路面', () => {
  for (const model of [0, 3]) {
    const car = vehicle(0, -20, -20, model);
    car.vx = 6;
    for (let tick = 0; tick < 300; tick++) move(car, STEP);
    car.cargo = Array.from({ length: 6 }, (_, id) => ({ id, tier: 'small', bag: 'EUR' }));
    updateTail(car);
    const [first] = car.tail;
    const halfLength = model ? 2.52 : 1.5;
    assert.ok(car.x - first.x >= halfLength + .59, '第一封应在车尾之后');
    for (let i = 1; i < car.tail.length; i++) {
      assert.ok(car.tail[i - 1].x - car.tail[i].x >= 1.4, '两封信之间须有可见间隔');
    }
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
