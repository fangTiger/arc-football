// 拍摄时只复用已裁剪的真实信件。触碰、散落、升班和结算仍由正常物理步判定。
import { createRun, STEP } from './rules.js';
import { vehicle, size, updateTail, SPACING } from './vehicles.js';

function lineUp(s, positions, model) {
  const cars = [s.player, ...s.rivals].map((old, i) => {
    const [x, z, heading = 0] = positions[i];
    const car = vehicle(i, x, z, model, old.name, old.traits);
    car.heading = heading;
    for (let n = 1; n < car.trail.length; n++) {
      const p = car.trail[car.trail.length - n];
      p.x -= n * SPACING / 2 * Math.cos(heading);
      p.z -= n * SPACING / 2 * Math.sin(heading);
    }
    return car;
  });
  s.player = cars[0];
  s.rivals = cars.slice(1);
  return cars;
}

function loadMail(s, car, slots) {
  let n = 0;
  // 包裹占三格，末尾用能放下的真实样本补齐。
  while (n < slots && s.pool.length) {
    const index = (s.nextId + 1) % s.pool.length;
    let mail = s.pool[index];
    if (size(mail) > slots - n) mail = s.pool.find(l => size(l) <= slots - n);
    if (!mail) break;
    car.cargo.push({ ...mail, id: ++s.nextId, gold: false, gray: 0, remaining: Infinity });
    n += size(mail);
  }
  updateTail(car);
}

export function loadTestRun(state) {
  if (!state.pool.length) return state;
  const sample = Array.from({ length: 30 }, (_, i) => state.pool[i % state.pool.length]);
  const s = createRun({ seed: state.rng, best: state.best, pool: sample });
  s.tick = 300;
  const cars = lineUp(s, [[6, 0], [3, -9], [4, 9], [10, -5], [6, 14], [6, 5]], 3);
  for (const car of cars) loadMail(s, car, 24);
  return s;
}

export function prepareCapture(state, kind) {
  if (['threat', 'bump', 'scramble'].includes(kind)) {
    const s = createRun({ seed: 1, pool: state.pool, best: state.best });
    // 两侧楼栋之间留出直路，车辆和拖件都在街面上。
    const positions = [[0, 0, Math.PI - .24], [-16, 11.5, -.12], [9, -6, 2.6],
      [-3.5, 7, -.35], [10, 9, 3.4], [0, 10]];
    if (kind === 'bump') positions[2] = [.9, .12, Math.PI];
    if (kind === 'scramble') positions[5] = [4, 3, -Math.PI / 2];
    const cars = lineUp(s, positions, 0);
    s.tick = 480;
    loadMail(s, s.player, kind === 'bump' ? 9 : 5);
    if (kind === 'threat') {
      for (const rival of s.rivals) rival.decisionIn = .24;
      const hunter = cars[2];
      const cut = s.player.tail[3];
      Object.assign(hunter, { x: cut.x, z: cut.z - .46, heading: Math.PI / 2,
        mode: 'hunt', target: 0, aim: cut });
    } else if (kind === 'bump') {
      loadMail(s, cars[2], 3);
    } else {
      loadMail(s, cars[5], 6);
      for (const car of cars) car.totalScore = car.shiftScore = car.id === 5 ? 0 : (6 - car.id) * 30;
      s.shiftLeft = STEP;
    }
    return s;
  }
  // 只改捕获副本的收班前站位分差，交给排名、平局与淘汰逻辑产生最后一帧。
  const s = { ...state, player: { ...state.player }, rivals: state.rivals.map(c => ({ ...c })),
    shiftLeft: STEP, tick: state.tick + Math.round(state.shiftLeft / STEP) };
  // 跳过的班次已经耗尽限时爆单和街面散件；决赛沿用正常街景。
  if (state.rush?.remaining <= state.shiftLeft) s.rush = null;
  s.scattered = s.scattered.filter(l => l.remaining > state.shiftLeft);
  const active = [s.player, ...s.rivals].filter(c => !c.eliminated);
  const loser = kind === 'eliminated' ? s.player : active.at(-1);
  for (const car of active) {
    const score = car === loser ? 0 : 35 + (active.length - 1 - active.indexOf(car)) * 15;
    car.totalScore += score - car.shiftScore;
    car.shiftScore = score;
  }
  return s;
}
