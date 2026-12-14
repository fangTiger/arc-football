import { VEHICLES, STARTS, distance2, fitToStreet } from './world.js';
import { STEP, cancelDrift, updateTail, vehicle } from './vehicles.js';
import { finishOrder } from './delivery.js';

export function drop(s, car, from, burn = false) {
  const pieces = car.tail.slice(from).map(p => ({
    ...p, id: ++s.nextId, gold: false, owner: car.id, dropped: s.tick,
    remaining: burn ? 6 : 10, unlock: s.tick + (burn ? 48 : 0),
  }));
  s.scattered = s.scattered.concat(pieces);
  car.cargo = car.cargo.slice(0, from);
  updateTail(car);
}

function crash(s, victim, owner, cause, events) {
  const letters = victim.tail.length;
  events.push({ type: 'crash', victim: victim.id, by: owner.id, letters, x: victim.x, z: victim.z, cause });
  finishOrder(s, victim, events);
  drop(s, victim, 0);
  owner.banked += 30;
  owner.kills++;
  victim.crashes++;
  Object.assign(victim, { crashed: 2, stun: 0, speed: 0, vx: 0, vz: 0, mode: 'crashed', target: null, boosting: false });
  cancelDrift(victim);
  if (victim.id === 0) {
    const { by, worstCrash } = s.stats;
    s.stats = {
      ...s.stats, by: { ...by, [owner.name]: (by[owner.name] ?? 0) + 1 },
      worstCrash: !worstCrash || letters > worstCrash.letters ? { time: s.time, letters } : worstCrash
    };
  }
}

export function revive(car, cars, events) {
  car.crashed = Math.max(0, car.crashed - STEP);
  if (car.crashed > 1e-9) return;
  let best = -1, start = STARTS[0];
  for (const point of STARTS) {
    const [x, z] = point;
    let nearest = Infinity;
    for (const c of cars) if (c !== car && !c.crashed) nearest = Math.min(nearest, (c.x - x) ** 2 + (c.z - z) ** 2);
    if (nearest > best) { best = nearest; start = point; }
  }
  const { banked, kills, crashes, longest } = car;
  Object.assign(car, vehicle(car.id, ...start, car.name, car.traits), { banked, kills, crashes, longest, invulnerable: 1.5 });
  events.push({ type: 'respawn', id: car.id, x: car.x, z: car.z });
}

function push(car, nx, nz, partner) {
  car.speed *= .3;
  car.heading = Math.atan2(nz, nx);
  car.vx = nx * car.speed;
  car.vz = nz * car.speed;
  Object.assign(car, fitToStreet({ x: car.x + nx * .3, z: car.z + nz * .3 }, VEHICLES[car.vehicle].radius));
  car.stun = .25;
  car.bumpPartner = partner;
  car.boosting = false;
  car.target = null;
  cancelDrift(car);
}

// 只为本步构建索引；两米一格，车头只查半径覆盖的几个格子。
const cell = n => Math.floor(n / 2);
const key = (x, z) => x + 64 * z;
export function collisions(s, cars, events) {
  const heads = [], grid = new Map();
  function insert(x, z, owner, cause) {
    const k = key(cell(x), cell(z));
    let bucket = grid.get(k);
    if (!bucket) grid.set(k, bucket = []);
    bucket.push({ x, z, owner, cause });
  }
  for (const car of cars) {
    if (car.crashed || car.invulnerable) continue;
    const r = VEHICLES[car.vehicle].radius;
    const dx = Math.cos(car.heading) * r, dz = Math.sin(car.heading) * r;
    heads.push({ x: car.x + dx, z: car.z + dz, car });
    insert(car.x - .55 * dx, car.z - .55 * dz, car, 'body');
    for (const p of car.tail) insert(p.x, p.z, car, 'tail');
  }
  for (let i = 0; i < heads.length; i++) {
    const a = heads[i];
    for (let j = i + 1; j < heads.length; j++) {
      const b = heads[j];
      if (a.car.stun || b.car.stun || distance2(a, b) > .68 ** 2) continue;
      const dx = a.car.x - b.car.x, dz = a.car.z - b.car.z, d = Math.hypot(dx, dz);
      const nx = d ? dx / d : 1, nz = d ? dz / d : 0;
      a.bumped = b.bumped = true;
      push(a.car, nx, nz, b.car.id);
      push(b.car, -nx, -nz, a.car.id);
      events.push({ type: 'bump', id: a.car.id, other: b.car.id, x: a.x, z: a.z });
    }
  }
  // 先固定同一步所有命中，再结算，交叉撞龙时双方都能得分。
  const hits = [];
  for (const h of heads) {
    if (h.bumped) continue;
    const reach = VEHICLES[h.car.vehicle].headRadius + .27;
    let hit, nearest = reach ** 2;
    for (let x = cell(h.x - reach); x <= cell(h.x + reach); x++) {
      for (let z = cell(h.z - reach); z <= cell(h.z + reach); z++) {
        const bucket = grid.get(key(x, z));
        if (!bucket) continue;
        for (const p of bucket) {
          if (p.owner === h.car || h.car.stun && h.car.bumpPartner === p.owner.id) continue;
          const d = distance2(h, p);
          if (d < nearest) { nearest = d; hit = p; }
        }
      }
    }
    if (hit) hits.push([h.car, hit]);
  }
  for (const [victim, hit] of hits) crash(s, victim, hit.owner, hit.cause, events);
}
