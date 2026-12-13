import { VEHICLES, street, fitToStreet } from './world.js';

export const STEP = 1 / 60;
export const SPACING = 1.6;
// 半格采一个轨迹点，保留满级长龙所需的整段路。
const SAMPLE = SPACING / 2;
const RING = 88;
export function vehicle(id, x, z, model = 0, name = 'player', traits = { speed: 1, turn: 1, acceleration: 1, cooldown: 1.2 }) {
  return {
    id, x, z, vehicle: model, heading: 0, vx: 0, vz: 0, speed: 0,
    dashLeft: 0, cooldown: 0, capacity: 24, cargo: [], tail: [],
    trail: Array.from({ length: RING }, () => ({ x, z })), head: 0, remainder: 0,
    name, traits, stun: 0, eliminated: false, eliminatedAt: null, shiftScore: 0, totalScore: 0,
    target: null, grudge: { by: null, until: -Infinity }, streak: 0, lastSteal: -Infinity,
    mode: id ? 'collect' : 'player', decisionIn: 0, aim: null, contacts: 0,
  };
}

export const size = l => l.tier === 'large' ? 3 : 1;
export function updateTail(car) {
  let i = 0;
  // 在第一格之前预留半格或一格牵引距离，避免信封钻入放大的车身。
  const hitch = car.vehicle >= 2 ? 2 : 1;
  const tail = [];
  for (const mail of car.cargo) {
    for (let n = 0; n < size(mail); n++) {
      const index = (car.head - (++i * 2 + hitch) + RING) % RING;
      const a = car.trail[index], b = car.trail[(index + 1) % RING];
      const t = car.remainder / SAMPLE;
      tail.push({ id: mail.id, bag: mail.bag, tier: mail.tier, gold: mail.gold,
        x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  car.tail = tail;
}

function trace(car, x, z) {
  const dx = car.x - x, dz = car.z - z, length = Math.hypot(dx, dz);
  if (!length) return;
  if (car.remainder + length >= SAMPLE) {
    car.trail = car.trail.slice();
    for (let d = SAMPLE - car.remainder; d <= length; d += SAMPLE) {
      car.head = (car.head + 1) % RING;
      car.trail[car.head] = { x: x + dx * d / length, z: z + dz * d / length };
    }
  }
  car.remainder = (car.remainder + length) % SAMPLE;
  updateTail(car);
}

export function changeVehicle(car, model) {
  if (car.vehicle === model) return;
  car.vehicle = model;
  const { x, z } = car;
  const radius = VEHICLES[model].radius;
  if (!street(x, z, radius)) {
    Object.assign(car, fitToStreet(car, radius));
    trace(car, x, z);
  }
}

export function drive(car, steer, dash, cooldown, events) {
  const model = VEHICLES[car.vehicle];
  if (car.stun > 0) return;
  if (dash && car.cooldown <= 0) {
    car.dashLeft = .4;
    car.cooldown = cooldown;
    events.push({ type: 'dash', id: car.id, x: car.x, z: car.z });
  }
  const moving = steer && (steer.x || steer.z);
  if (moving) {
    const diff = Math.atan2(steer.z, steer.x) - car.heading;
    const angle = Math.atan2(Math.sin(diff), Math.cos(diff));
    const turn = model.turn * STEP * car.traits.turn;
    car.heading += Math.max(-turn, Math.min(turn, angle));
  }
  const heavy = car.cargo.some(l => l.tier === 'large');
  const maximum = model.speed * (heavy ? .85 : 1) * car.traits.speed;
  const acceleration = model.acceleration * STEP * car.traits.acceleration;
  const desired = car.dashLeft > 0 ? maximum * 2 : moving ? maximum : 0;
  car.speed += Math.max(-acceleration, Math.min(car.dashLeft > 0 ? desired : acceleration, desired - car.speed));
  // 速度方向略滞后于车头，松手后保留惯性。
  const direction = Math.atan2(car.vz, car.vx);
  const diff = car.heading - direction;
  const slip = car.speed ? Math.atan2(Math.sin(diff), Math.cos(diff)) * .25 : 0;
  car.vx = Math.cos(car.heading - slip) * car.speed;
  car.vz = Math.sin(car.heading - slip) * car.speed;
}

export function move(car, dt) {
  const { x, z } = car, r = VEHICLES[car.vehicle].radius;
  const nx = x + car.vx * dt, nz = z + car.vz * dt;
  if (street(nx, z, r)) car.x = nx;
  if (street(car.x, nz, r)) car.z = nz;
  trace(car, x, z);
}

export function tonnage(car, perks) {
  return car.tail.length + (car.dashLeft > 0 ? 4 : 0) + (car.id === 0 ? 3 * perks.tonnage : 0);
}
