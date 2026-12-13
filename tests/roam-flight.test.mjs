import assert from 'node:assert/strict';
import test from 'node:test';
import { createFlight } from '../src/world/roam/flight.js';
import { indexRoads, roadSurfaceHeight } from '../src/world/roam/drive.js';

const street = { pts: [[0, -1000], [0, 1000]], w: 18, cls: 1 };
const initial = { point: [0, 0], y: 0, heading: 0, speed: 0, road: street };
const bounds = { minX: -200, maxX: 200, minZ: -200, maxZ: 200 };
const makeFlight = (options = {}) => createFlight({ graph: indexRoads([street]), bounds, ceiling: 100, ...options });
const tick = (flight, seconds, input) => {
  for (let i = 0; i < seconds * 60; i++) flight.step(1 / 60, input);
  return flight.state;
};

test('停车起飞持续按 W 时前进，Shift 提速，左转带出横滚', () => {
  const flight = makeFlight();
  flight.launch(initial);
  const lifted = tick(flight, 1, { lift: true, throttle: true });
  assert.ok(lifted.y > 8 && lifted.point[1] > 10 && lifted.pitch > 0);
  const normalSpeed = lifted.speed;
  const accelerated = tick(flight, 1, { lift: true, throttle: true, boost: true, steer: -1 });
  assert.ok(accelerated.boosting && accelerated.speed > normalSpeed + 10);
  assert.ok(accelerated.heading > .4 && accelerated.roll > .04 && accelerated.point[0] > 5);
});

test('松开空格缓降，S 加快下降并压低车头', () => {
  const glide = makeFlight(), dive = makeFlight();
  for (const flight of [glide, dive]) {
    flight.launch(initial);
    tick(flight, 3, { lift: true });
  }
  const initialHeight = glide.state.y;
  tick(glide, 1.5, {});
  tick(dive, 1.5, { dive: true });
  assert.ok(glide.state.y < initialHeight && glide.state.verticalSpeed < 0);
  assert.ok(dive.state.y + 8 < glide.state.y && dive.state.pitch < -.1);
});

test('飞行中贴近道路开始翻滚时托住车身，完整动作后可继续落地', () => {
  const flight = makeFlight();
  flight.launch(initial);
  assert.equal(flight.state.airborne, false);
  tick(flight, 1, { lift: true });
  assert.equal(flight.state.airborne, true);
  for (let i = 0; i < 480 && flight.state.alt > .4; i++) flight.step(1 / 60, { dive: true });
  assert.ok(flight.state.alt > .15 && !flight.state.landed && flight.state.verticalSpeed < 0);
  const low = flight.step(1 / 60, { dive: true, rolling: true });
  assert.ok(low.verticalSpeed >= 2.5 && low.rollLift > 0);
  for (let i = 0; i < 68; i++) {
    const pose = flight.step(1 / 60, { dive: true, rolling: true });
    assert.ok(!pose.landed);
    if (i >= 15) assert.ok(pose.alt > .65);
  }
  const landed = tick(flight, 7, { dive: true });
  assert.ok(landed.landed?.road === street);
});

test('楼体阻挡高速低空车，抬升越过楼顶后可以继续飞行', () => {
  const flight = makeFlight({ lots: [{ x: 0, z: 34, w: 20, d: 12, h: 27, rot: .18 }] });
  flight.launch({ ...initial, speed: 80 });
  const blocked = tick(flight, .5, { lift: true, throttle: true, boost: true });
  assert.ok(blocked.point[1] < 27 && blocked.hits > 0);
  tick(flight, 3, { lift: true });
  const clear = tick(flight, 1.5, { lift: true, throttle: true });
  assert.ok(clear.y > 30 && clear.point[1] > 47);
});

test('城市边界限制水平范围，飞行高度封顶且可朝内转出', () => {
  const flight = makeFlight();
  flight.launch({ ...initial, point: [0, 170], speed: 60 });
  const edge = tick(flight, 6, { lift: true, throttle: true, boost: true });
  assert.ok(edge.y <= 100 && edge.y > 99);
  assert.ok(edge.point[1] <= 200 && edge.point[1] > 170 && edge.hits > 0);
  tick(flight, 2.65, { lift: true, steer: 1 });
  const returned = tick(flight, 1, { lift: true, throttle: true });
  assert.ok(returned.point[1] < 190);
});

test('主动下降会对正附近的道路并缓冲落地，重置可以再次起飞', () => {
  const flight = makeFlight();
  flight.launch({ ...initial, point: [22, 0], heading: 1 });
  tick(flight, 1.5, { lift: true });
  const landed = tick(flight, 6, { dive: true });
  assert.ok(landed.landed?.road === street);
  assert.ok(Math.abs(landed.point[0]) < .01 && Math.abs(landed.heading) < .015);
  assert.ok(Math.abs(landed.y - .59) < .01);
  assert.ok(landed.landed.impact > 0);
  flight.reset();
  assert.equal(flight.state, null);
  assert.ok(flight.launch(initial));
});

test('停在码头前庭起飞后可以回落到低于普通路面的同一路面', () => {
  const road = { ...street, name: 'dock-apron' };
  const flight = makeFlight({ graph: indexRoads([road]) });
  flight.launch({ ...initial, road });
  tick(flight, 1, { lift: true });
  const landed = tick(flight, 5, { dive: true });
  assert.ok(landed.landed?.road === road);
  assert.ok(Math.abs(landed.y - .38) < .01);
});

test('升力在高架桥面上方逐步加强并压低实际落速', () => {
  const bridge = { ...street, y: [24, 24] };
  const flight = makeFlight({ graph: indexRoads([street, bridge]) });
  flight.launch({ ...initial, road: bridge, y: 24 });
  tick(flight, 1.7, { lift: true });
  const floor = roadSurfaceHeight({ y: 24, road: bridge });
  const marks = {};
  for (let frame = 0; frame < 480 && !flight.state.landed; frame++) {
    const step = flight.step(1 / 60, { dive: true });
    const height = step.y - floor;
    for (const mark of [10, 5, 1]) if (height <= mark && !marks[mark]) {
      marks[mark] = { lift: step.landingLift, speed: step.verticalSpeed };
    }
  }
  assert.equal(marks[10].lift, 0);
  assert.ok(marks[5].lift > .35);
  assert.ok(marks[1].lift > marks[5].lift);
  assert.ok(Math.abs(marks[1].speed) < 6);
  assert.ok(Math.abs(marks[1].speed) < Math.abs(marks[5].speed));
  assert.ok(flight.state.landed?.road === bridge);
});

test('松开推进器落向楼顶时可避开楼体后继续降落', () => {
  const flight = makeFlight({ lots: [{ x: 15, z: 0, w: 19, d: 45, h: 68 }] });
  flight.launch({ ...initial, point: [19, 0] });
  tick(flight, 3.2, { lift: true });
  const landed = tick(flight, 14, { dive: true });
  assert.ok(landed.landed?.road === street);
  assert.ok(landed.hits > 0);
});

test('追尾视线撞楼时，镜头停在楼墙前', () => {
  const flight = makeFlight({ lots: [{ x: 0, z: -10, w: 10, d: 6, h: 30 }] });
  const clipped = flight.cameraPosition([0, 12, 0], [0, 16, -20]);
  assert.ok(clipped[2] < -4 && clipped[2] > -7);
  const clear = flight.cameraPosition([0, 42, 0], [0, 46, -20]);
  assert.equal(clear[2], -20);
});
