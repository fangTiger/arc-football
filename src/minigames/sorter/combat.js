import { fitToStreet, distance2, VEHICLES } from './world.js';
import { size, STEP, tonnage, updateTail } from './vehicles.js';

export function award(car, score) {
  car.shiftScore += score;
  car.totalScore += score;
}

// 包裹不拆格。切中包裹时整件掉落，保留加成覆盖的包裹则整件留下。
export function drop(s, owner, hit, keep, seconds, landing) {
  let slot = 0, cut = 0;
  while (cut < owner.cargo.length && (slot + size(owner.cargo[cut]) <= hit || slot < keep))
    slot += size(owner.cargo[cut++]);
  const kept = slot;
  if (cut === owner.cargo.length) return 0;
  s.scattered = s.scattered.slice();
  for (const mail of owner.cargo.slice(cut)) {
    const point = landing(s, owner.tail[slot]);
    const remaining = owner.eliminated ? seconds : Math.min(seconds, mail.remaining);
    const piece = { ...mail, ...point, dropped: s.tick, remaining, gray: 0, vx: owner.vx * .75, vz: owner.vz * .75 };
    // 下岗散件在街面保留八秒，实时金信的三倍奖励仍按首次出场时间到期。
    if (owner.eliminated && mail.gold) piece.goldUntil = s.tick * STEP + mail.remaining;
    s.scattered.push(piece);
    slot += size(mail);
  }
  owner.cargo = owner.cargo.slice(0, cut);
  updateTail(owner);
  return slot - kept;
}

function steal(s, attacker, victim, hit, cause, events, landing) {
  const count = drop(s, victim, hit, victim.id ? 0 : s.perks.keep, 6, landing);
  if (!count) return;
  const now = s.tick * STEP;
  const revenge = attacker.grudge.by === victim.id && now <= attacker.grudge.until;
  attacker.streak = now <= attacker.lastSteal + 8 ? attacker.streak + 1 : 1;
  attacker.lastSteal = now;
  const score = count * 15;
  award(attacker, score + (revenge ? 50 : 0) + (attacker.streak > 1 ? 25 : 0));
  victim.grudge = { by: attacker.id, until: now + 15 };
  events.push({ type: 'scatter', id: victim.id, victim: victim.id, attacker: attacker.id,
    x: attacker.x, z: attacker.z, count, score, cause });
  if (revenge) {
    attacker.grudge = { by: null, until: -Infinity };
    events.push({ type: 'revenge', id: attacker.id, victim: victim.id, score: 50 });
  }
  if (attacker.streak > 1) events.push({ type: 'streak', id: attacker.id, count: attacker.streak, score: 25 });
  if (!attacker.id) s.stats = { ...s.stats, steals: s.stats.steals + 1,
    revenges: s.stats.revenges + Number(revenge), bestStreak: Math.max(s.stats.bestStreak, attacker.streak) };
  if (!victim.id) s.stats = { ...s.stats, stolen: s.stats.stolen + 1,
    stolenBy: { ...s.stats.stolenBy, [attacker.name]: s.stats.stolenBy[attacker.name] + 1 } };
}

function scatter(s, car, owner, events, landing) {
  const model = VEHICLES[car.vehicle], lead = model.radius;
  const head = { x: car.x + Math.cos(car.heading) * lead, z: car.z + Math.sin(car.heading) * lead };
  let closest = (model.headRadius + (car.dashLeft > 0 ? .75 : .14)) ** 2, hit = -1;
  for (let i = 0; i < owner.tail.length; i++) {
    const d = distance2(owner.tail[i], head);
    if (d < closest) { closest = d; hit = i; }
  }
  if (hit < 0 || car.stun > 0) return false;
  steal(s, car, owner, hit, 'tail', events, landing);
  return true;
}

function push(car, nx, nz, speed, separation) {
  car.speed = speed;
  car.vx = nx * speed;
  car.vz = nz * speed;
  Object.assign(car, fitToStreet({ x: car.x + nx * separation, z: car.z + nz * separation }, VEHICLES[car.vehicle].radius));
}

function bump(s, a, b, events, landing) {
  const limit = VEHICLES[a.vehicle].radius + VEHICLES[b.vehicle].radius + .3;
  const dx = b.x - a.x, dz = b.z - a.z, distance = Math.hypot(dx, dz);
  if (distance >= limit) return false;
  const diff = tonnage(a, s.perks) - tonnage(b, s.perks), gap = Math.abs(diff);
  const winner = diff >= 0 ? a : b, loser = diff >= 0 ? b : a;
  const nx = distance ? dx / distance : 1, nz = distance ? dz / distance : 0;
  const separation = (limit - distance) / 2;
  events.push({ type: 'bump', attacker: winner.id, victim: loser.id, gap, stunned: gap >= 3, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  if (gap <= 2) {
    push(a, -nx, -nz, a.speed * .3, separation);
    push(b, nx, nz, b.speed * .3, separation);
    a.heading = Math.atan2(-nz, -nx);
    b.heading = Math.atan2(nz, nx);
    return true;
  }
  const sign = loser === b ? 1 : -1;
  push(loser, sign * nx, sign * nz, 4, separation * 2);
  loser.stun = .6;
  loser.dashLeft = 0;
  loser.mode = 'stunned';
  loser.target = null;
  loser.decisionIn = 0;
  steal(s, winner, loser, Math.floor(loser.tail.length / 2), 'bump', events, landing);
  return true;
}

// 同一对长龙共享接触锁；两车及所有拖件都拉开八米后，才允许下一次独立交锋。
function touching(a, b) {
  const clearance = 8 ** 2;
  if (distance2(a, b) < clearance) return true;
  for (const slot of a.tail) {
    if (distance2(slot, b) < clearance) return true;
    for (const other of b.tail) if (distance2(slot, other) < clearance) return true;
  }
  return b.tail.some(slot => distance2(a, slot) < clearance);
}

export function collide(s, a, b, events, landing) {
  const mask = 1 << b.id;
  if (a.contacts & mask) {
    if (touching(a, b)) return;
    a.contacts &= ~mask;
    b.contacts &= ~(1 << a.id);
  }
  if (!bump(s, a, b, events, landing) && !scatter(s, a, b, events, landing) && !scatter(s, b, a, events, landing)) return;
  a.contacts |= mask;
  b.contacts |= 1 << a.id;
}
