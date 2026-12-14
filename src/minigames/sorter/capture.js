// 摆放街区时仅复用本局裁剪过的信件。碰撞、漂移与吸信均经过真实规则步。
import { createRun, MAILBOXES, STEP } from './rules.js';
import { TRAIL_STEP, updateTail, vehicle } from './vehicles.js';
import { STARTS, STOPS, distance2, street } from './world.js';

// 从车尾沿街倒推等距采样。遇到楼角或街边时，转向可通行距离更长的一侧。
function rebuildTrail(car) {
  let { x, z } = car;
  let dx = -Math.cos(car.heading), dz = -Math.sin(car.heading);
  function room(nx, nz) {
    let steps = 0;
    while (steps < car.trail.length && street(x + nx * (steps + 1) * TRAIL_STEP, z + nz * (steps + 1) * TRAIL_STEP, .85)) steps++;
    return steps;
  }
  for (let i = car.head; i >= 0; i--) {
    car.trail[i] = { x, z };
    if (!street(x + dx * TRAIL_STEP, z + dz * TRAIL_STEP, .85)) {
      const side = room(-dz, dx) >= room(dz, -dx) ? 1 : -1;
      [dx, dz] = [-dz * side, dx * side];
    }
    x += dx * TRAIL_STEP;
    z += dz * TRAIL_STEP;
  }
}

function positionCar(s, id, x, z, heading = 0, count = 3) {
  const old = id ? s.rivals[id - 1] : s.player;
  const car = vehicle(id, x, z, old.name, old.traits);
  car.heading = heading;
  Object.assign(car, { banked: old.banked, kills: old.kills, crashes: old.crashes, longest: old.longest });
  rebuildTrail(car);
  car.cargo = Array.from({ length: count }, () => {
    const sample = s.pool[s.nextId % s.pool.length];
    return { id: ++s.nextId, bag: sample.bag, gold: false };
  });
  updateTail(car);
  if (id) s.rivals[id - 1] = car;
  else s.player = car;
  return car;
}

export function loadTestRun(state) {
  if (!state.pool.length) return state;
  const sample = Array.from({ length: 60 }, (_, i) => state.pool[i % state.pool.length]);
  // 使用固定种子与完整街区，八车保持正常 AI、拾取和碰撞，方便跨版本比较。
  const s = createRun({ seed: 1, best: state.best, pool: sample });
  const turn = Math.PI / 2;
  const lanes = [[1, 0, 0], [3, 11, 2], [9, 21, 0], [7, -9, 3],
    [-29, 11, 0], [-31, -15, 1], [25, -13, 3], [5, -19, 2]];
  const cars = lanes.map(([x, z, heading], id) => positionCar(s, id, x, z, heading * turn, 40));
  // 信件沿街道分布，避开车头和邮筒，采样窗口内保持满载。
  const stops = STOPS.filter(point => cars.every(car => distance2(point, car) > 64) &&
    MAILBOXES.every(box => distance2(point, box) > 25));
  // 为补信区额外预留半秒车程和信件散布半径，保证淡出采样期间街面维持满载。
  const clear = stops.filter(point => cars.every(car => distance2(point, car) > 14 ** 2));
  s.depots = [0, 1, 2].map(i => clear[Math.floor(i * clear.length / 3)]);
  s.letters = sample.map((letter, i) => ({ ...letter, id: ++s.nextId,
    ...stops[Math.floor(i * stops.length / sample.length)], remaining: Infinity }));
  return s;
}

export function prepareCapture(state, kind) {
  if (kind === 'sprint' || kind === 'result') {
    const tick = kind === 'sprint' ? 9599 : 10799;
    return { ...state, tick, time: tick * STEP, timeLeft: 180 - tick * STEP };
  }
  const s = { ...state, rivals: [...state.rivals], scattered: [], burst: null, rush: false,
    tick: 600, time: 10, timeLeft: 170, hotIn: 20 };
  STARTS.forEach(([x, z], i) => positionCar(s, i, x, z));
  if (kind === 'drive' || kind === 'drift') {
    // 实车在取件那一帧才换车型。测速使用快线，避免采样中途换挡导致基准最高速改变。
    const drifting = kind === 'drift';
    const p = positionCar(s, 0, drifting ? 3 : 1, drifting ? -11.5 : -7, 0, 48);
    if (drifting) p.speed = p.vx = 6.8;
    // 试车道清场，整个加速窗口都测同一名驾驶员，避免被路过的电脑车撞停。
    for (const rival of s.rivals) rival.decisionIn = 4;
  } else if (kind === 'delivery') {
    const box = MAILBOXES[s.hotBox];
    positionCar(s, 0, box.x + 2.9, box.z, Math.PI, 64);
    // 留出这次投递的拍摄窗口，避免旁车在邮筒边原地掉头遮住信列。
    for (const rival of s.rivals) rival.decisionIn = 4;
  } else if (kind === 'threat') {
    positionCar(s, 0, 7, 0, 0, 18);
    const hunter = positionCar(s, 2, 15.6, 1.2, -Math.PI / 2, 14);
    Object.assign(hunter, { target: 0, mode: 'cutoff', wantsBoost: true, decisionIn: .2, aim: { x: hunter.x, z: -4 } });
  } else if (kind === 'kill' || kind === 'crash') {
    const ownerId = kind === 'kill' ? 0 : 2;
    const owner = positionCar(s, ownerId, 5, 1, 0, 16);
    const spot = owner.tail[5];
    positionCar(s, kind === 'kill' ? 1 : 0, spot.x, spot.z - .5, Math.PI / 2, 37);
  }
  return s;
}
