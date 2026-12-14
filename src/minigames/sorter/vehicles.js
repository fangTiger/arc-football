import { VEHICLES, street, fitToStreet } from './world.js';

export const STEP = 1 / 60;
export const CAPACITY = 80;
export const TRAIL_STEP = .35;
const RING = 165;
const EPS = 1e-9;
const noDrift = { tier: 0, seconds: 0 };

export function vehicle(id, x, z, name = 'player', traits = { speed: 1, turn: 1 }) {
  const car = {
    id, name, traits, x, z, vehicle: 0, heading: 0, speed: 0, vx: 0, vz: 0,
    trail: Array.from({ length: RING }, (_, i) => ({ x: x - Math.min(7, RING - 1 - i) * TRAIL_STEP, z })),
    head: RING - 1, remainder: 0, cargo: [], tail: [], boost: 1, boosting: false,
    rest: 0, burnTime: 0, drift: noDrift, driftBoostLeft: 0,
    stun: 0, bumpPartner: null, crashed: 0, invulnerable: 0, banked: 0, delivering: null,
    target: null, mode: id ? 'collect' : 'player', decisionIn: 0, aim: null, avoidAt: null, evasion: null,
    wantsBoost: false, wantsDrift: false, kills: 0, crashes: 0, longest: 3,
  };
  // 配发信只作为游戏货物，用负编号与真实回放的信件区分。
  car.cargo = Array.from({ length: 3 }, (_, i) => ({ id: -(id * 3 + i + 1), bag: 'other', gold: false }));
  updateTail(car);
  return car;
}

export function updateTail(car) {
  const n = car.cargo.length;
  const model = n >= 45 ? 3 : n >= 25 ? 2 : n >= 10 ? 1 : 0;
  if (car.vehicle !== model) {
    car.vehicle = model;
    Object.assign(car, fitToStreet(car, VEHICLES[model].radius));
  }
  car.longest = Math.max(car.longest, n);
  const { spacing, radius } = VEHICLES[model];
  car.tail = car.cargo.map((mail, i) => {
    const behind = (radius + (i + 1) * spacing - car.remainder) / TRAIL_STEP;
    const steps = Math.ceil(behind);
    const index = (car.head - steps + RING) % RING;
    const a = car.trail[index], b = car.trail[(index + 1) % RING], t = steps - behind;
    return { id: mail.id, bag: mail.bag, gold: mail.gold, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  });
}

export function cancelDrift(car) {
  car.drift = noDrift;
  car.driftBoostLeft = 0;
}

export function drive(car, input, events) {
  if (car.stun > 0) {
    cancelDrift(car);
    car.boosting = false;
    return false;
  }
  const model = VEHICLES[car.vehicle], top = model.speed * car.traits.speed;
  const moving = input.steer && (input.steer.x || input.steer.z);
  const diff = moving ? Math.atan2(input.steer.z, input.steer.x) - car.heading : 0;
  const angle = Math.atan2(Math.sin(diff), Math.cos(diff));
  const drifting = input.drift && Math.abs(angle) > .025 && car.speed >= .6 * top;
  if (drifting) {
    const seconds = car.drift.seconds + STEP;
    const tier = seconds + EPS >= 1.8 ? 3 : seconds + EPS >= 1.1 ? 2 : seconds + EPS >= .5 ? 1 : 0;
    if (tier > car.drift.tier) events.push({ type: 'driftTier', id: car.id, tier });
    car.drift = { seconds, tier };
  } else if (input.drift) {
    car.drift = noDrift;
  } else if (car.drift.seconds) {
    const { tier } = car.drift;
    if (tier) {
      car.driftBoostLeft = [0, .5, .9, 1.4][tier];
      car.boost = Math.min(1, car.boost + [0, .2, .35, .5][tier]);
      events.push({ type: 'driftRelease', id: car.id, tier, duration: car.driftBoostLeft });
    }
    car.drift = noDrift;
  }

  const free = car.driftBoostLeft > EPS;
  const boost = !free && !!(input.boost || input.dash) && car.cargo.length > 0;
  if ((boost || free) && !car.boosting) events.push({ type: 'boostStart', id: car.id, x: car.x, z: car.z });
  car.boosting = boost || free;
  let burn = false;
  if (boost) {
    car.rest = 0;
    if (car.boost > EPS) car.boost = Math.max(0, car.boost - STEP / 3);
    else {
      car.burnTime += STEP;
      if (car.burnTime + EPS >= .25) { car.burnTime = 0; burn = true; }
    }
  } else if (free) {
    car.rest = car.burnTime = 0;
  } else {
    car.burnTime = 0;
    car.rest += STEP;
    if (car.rest > .5 + EPS) car.boost = Math.min(1, car.boost + STEP / 4);
  }
  const turn = model.turn * car.traits.turn * STEP / (drifting ? .65 : 1);
  car.heading += Math.max(-turn, Math.min(turn, angle));
  const desired = top * (free ? 1.5 : boost ? 1.65 : moving ? 1 : 0);
  const increment = boost ? top * 1.65 / 7 : model.acceleration * STEP;
  car.speed = free ? desired : car.speed + Math.max(-increment, Math.min(increment, desired - car.speed));
  const direction = Math.atan2(car.vz, car.vx);
  const slip = car.heading - direction;
  const travel = car.heading - Math.atan2(Math.sin(slip), Math.cos(slip)) * (drifting ? .35 : .12);
  car.vx = Math.cos(travel) * car.speed;
  car.vz = Math.sin(travel) * car.speed;
  car.driftBoostLeft = Math.max(0, car.driftBoostLeft - STEP);
  return burn;
}

export function move(car) {
  const { x, z } = car, r = VEHICLES[car.vehicle].radius;
  const nx = x + car.vx * STEP, nz = z + car.vz * STEP;
  if (street(nx, z, r)) car.x = nx;
  if (street(car.x, nz, r)) car.z = nz;
  if (car.x !== nx || car.z !== nz) {
    if (car.x !== nx) car.vx = 0;
    if (car.z !== nz) car.vz = 0;
    car.speed = Math.hypot(car.vx, car.vz);
    cancelDrift(car);
  }
  const dx = car.x - x, dz = car.z - z, length = Math.hypot(dx, dz);
  if (!length) return;
  if (car.remainder + length >= TRAIL_STEP) {
    car.trail = car.trail.slice();
    for (let d = TRAIL_STEP - car.remainder; d <= length; d += TRAIL_STEP) {
      car.head = (car.head + 1) % RING;
      car.trail[car.head] = { x: x + dx * d / length, z: z + dz * d / length };
    }
  }
  car.remainder = (car.remainder + length) % TRAIL_STEP;
  updateTail(car);
}
