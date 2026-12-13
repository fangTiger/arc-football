import assert from 'node:assert/strict';
import test from 'node:test';
import { createFlight } from '../src/world/roam/flight.js';
import { createDrive, indexRoads, roadSurfaceHeight } from '../src/world/roam/drive.js';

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

test('低空 W 和 Shift 持续提速贴地飞行，投影进入道路后带速落地', () => {
  const runway = { ...street, pts: [[14, 245], [14, 900]] };
  const graph = indexRoads([street, runway]);
  const flight = makeFlight({ graph, bounds: { ...bounds, maxZ: 950 } });
  flight.launch({ ...initial, point: [14, 0] });
  tick(flight, .3, { lift: true });
  const boost = { throttle: true, boost: true };
  tick(flight, 1.9, boost);
  const before = flight.state.point[1];
  const low = tick(flight, .1, boost);
  assert.ok(!low.landed && low.speed > 115 && (low.point[1] - before) / .1 > 115, '实测位移与 122 m/s 的加速目标接近');
  assert.ok(low.y - .59 >= 2 && low.y - .59 <= 3, '路外继续贴地飞行');
  assert.ok(Math.abs(low.point[0] - 14) < .1, '引导不会把车拉回平行道路');

  let approach;
  for (let i = 0; i < 150 && !flight.state.landed; i++) {
    approach = { point: flight.state.point, speed: flight.state.speed };
    flight.step(1 / 60, boost);
  }
  const { landed, speed, y } = flight.state;
  assert.ok(landed?.road === runway && Math.abs(y - .59) < .01);
  assert.ok(landed.point[1] > approach.point[1], '触地点沿原飞行方向前进');
  assert.ok(Math.abs(speed - approach.speed) < 1);
  const drive = createDrive(graph, [], () => Infinity);
  drive.land(landed, speed);
  assert.equal(drive.speed, speed);
  drive.update(1 / 60, 1, 0, true);
  assert.ok(drive.speed > speed - 1 && drive.point[1] > landed.point[1]);
});

test('空中只按 Shift 也能加速并带速触地', () => {
  const flight = makeFlight({ bounds: { ...bounds, maxZ: 900 } });
  flight.launch(initial);
  tick(flight, .3, { lift: true });
  const landed = tick(flight, 4, { boost: true });
  assert.ok(landed.landed?.road === street);
  assert.ok(landed.speed > 55 && landed.point[1] > 35);
});

test('带油门经过较低的码头前庭时能够触地', () => {
  const road = { ...street, name: 'dock-apron' };
  const flight = makeFlight({ graph: indexRoads([road]), bounds: { ...bounds, maxZ: 900 } });
  flight.launch(initial);
  tick(flight, .3, { lift: true });
  const landed = tick(flight, 5, { throttle: true });
  assert.ok(landed.landed?.road === road && Math.abs(landed.y - .38) < .01);
  assert.ok(landed.speed > 60);
});

test('高速触地跳过来不及制动的道路尽头，继续向前低飞', () => {
  const deadEnd = { ...street, pts: [[14, 245], [14, 341]] };
  const graph = indexRoads([street, deadEnd]);
  const flight = makeFlight({ graph, bounds: { ...bounds, maxZ: 950 } });
  flight.launch({ ...initial, point: [14, 0] });
  tick(flight, .3, { lift: true });
  const low = tick(flight, 3.6, { throttle: true, boost: true });
  assert.ok(!low.landed && low.point[1] > 350 && low.speed > 120);
  assert.ok(low.y - .59 >= 2 && low.y - .59 <= 3);
});

test('在十字路口触地时优先延续飞行方向', () => {
  const runway = { ...street, pts: [[16, 245], [16, 900]] };
  const cross = { ...street, pts: [[-400, 340], [400, 340]] };
  const graph = indexRoads([street, cross, runway]);
  const flight = makeFlight({ graph, bounds: { ...bounds, maxZ: 950 } });
  flight.launch({ ...initial, point: [14, 0] });
  tick(flight, .3, { lift: true });
  const pose = tick(flight, 4, { throttle: true, boost: true });
  assert.ok(pose.landed?.road === runway && Math.abs(pose.heading) < .1);
});

test('带油门下降时不会穿过迎面的上坡路面', () => {
  const ramp = { ...street, pts: [[0, 0], [0, 400]], y: [0, 28] };
  const graph = indexRoads([street, ramp]);
  const flight = makeFlight({ graph, bounds: { ...bounds, maxZ: 500 } });
  flight.launch(initial);
  tick(flight, 25 / 60, { lift: true });
  for (let i = 0; i < 180 && !flight.state.landed; i++) {
    const pose = flight.step(1 / 60, { throttle: true, boost: true });
    const rampHeight = .59 + pose.point[1] * .07;
    assert.ok(pose.y >= rampHeight - .01, '车底至少与坡面齐平');
  }
  assert.ok(flight.state.landed?.road === ramp);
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
