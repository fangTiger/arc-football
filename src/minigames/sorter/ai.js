import { distance2, fitToStreet, MAILBOXES, random, VEHICLES, waypoint } from './world.js';
import { size, STEP, tonnage } from './vehicles.js';

// 各列依次为驾驶系数、冲刺冷却、交单门槛、猎杀参数、逃跑距离与收班提前量。
const fields = ['speed', 'turn', 'acceleration', 'cooldown', 'deliverAt', 'aggression',
  'huntRange', 'minPrey', 'aimError', 'fleeRange', 'bellRush'];
const traits = (...values) => Object.fromEntries(fields.map((k, i) => [k, values[i]]));
export const PERSONALITIES = {
  grinder: traits(1.05, 1, 1, 1.7, 10, .20, 16, 4, .7, 9, 10),
  hunter: traits(1.05, 1, 1, 1.5, 7, 0.75, 22, 3, .4, 0, 8),
  camper: traits(1.02, 1, 1, 1.6, 6, .40, 16, 4, .6, 7, 12),
  racer: traits(1.05, .9, 1.1, 1.5, 9, .45, 12, Infinity, 1.5, 0, 8),
  uncle: traits(.85, .65, .7, 2.6, 1, .05, 8, 5, 2.5, 12, 14),
};
export function shiftTraits(name, shift) {
  const base = PERSONALITIES[name], n = shift - 1;
  return { ...base, aggression: Math.min(.9, base.aggression * (1 + .15 * n)),
    aimError: base.aimError * .85 ** n, cooldown: base.cooldown * .92 ** n };
}
export function leading(cargo) {
  const counts = {};
  for (const mail of cargo) counts[mail.bag] = (counts[mail.bag] ?? 0) + size(mail);
  let bag, count = 0;
  for (const b of MAILBOXES) {
    if (counts[b.bag] > count) { bag = b.bag; count = counts[bag]; }
  }
  return { bag, count };
}

function attack(car, prey, mode, point, reach) {
  const dx = point.x - car.x, dz = point.z - car.z, d = Math.hypot(dx, dz);
  return { mode, target: prey.id, point, dash: d <= reach &&
    (mode !== 'hunt' && mode !== 'revenge' || dx * Math.cos(car.heading) + dz * Math.sin(car.heading) >= d * Math.cos(25 * Math.PI / 180)) };
}

function intercept(s, car, prey, mode) {
  const tail = prey.tail[Math.max(2, Math.floor(prey.tail.length / 2)) - 1];
  const lead = Math.min(1, Math.sqrt(distance2(prey, car)) / Math.max(1, car.speed));
  const error = () => (2 * random(s) - 1) * car.traits.aimError;
  return attack(car, prey, mode, { x: tail.x + prey.vx * lead + error(), z: tail.z + prey.vz * lead + error() }, 5);
}

function decide(s, car, cars) {
  const t = car.traits, length = car.tail.length;
  const { bag } = leading(car.cargo);
  const box = MAILBOXES.find(b => b.bag === bag);
  if (box && s.shiftLeft <= t.bellRush) return { mode: 'bell', point: box };
  if (length >= t.deliverAt || car.capacity - length < 3) return { mode: 'deliver', point: box };

  const full = cars.filter(c => c !== car && c.target === 0).length >= 2;
  const others = cars.filter(c => c !== car && !(car.contacts & (1 << c.id)) && (c.id || !full));
  const foe = cars.find(c => c.id === car.grudge.by && (c.id || !full));
  if (car.grudge.until - 3 >= s.tick * STEP && foe?.tail.length >= 3 && distance2(car, foe) <= 625)
    return intercept(s, car, foe, 'revenge');
  const threat = length >= 5 && cars.find(c => c.target === car.id && ['hunt', 'ram'].includes(c.mode) &&
    distance2(c, car) < t.fleeRange ** 2);
  if (threat) {
    const d = Math.max(.001, Math.sqrt(distance2(car, threat)));
    const point = distance2(car, box) <= 18 ** 2 ? box :
      { x: car.x + (car.x - threat.x) * 10 / d, z: car.z + (car.z - threat.z) * 10 / d };
    return { mode: 'flee', point, dash: d < 4 };
  }
  const ahead = s.ranking[s.ranking.indexOf(car.id) - 1];
  let best = 0, prey;
  for (const c of others) {
    const d = Math.sqrt(distance2(c, car));
    if (d > t.huntRange || c.tail.length < t.minPrey) continue;
    const weight = c.id === ahead ? 1.4 : c.id === s.ranking[0] ? 1.25 : 1;
    const bias = c.id ? 1 : 1 + Math.min(.3, .1 * (s.shift - 1));
    const score = c.tail.length * weight * bias / (d + 6);
    if (score > best) { best = score; prey = c; }
  }
  if (prey && random(s) < t.aggression) return intercept(s, car, prey, 'hunt');
  if (car.name === 'racer') {
    const victim = others.find(c => distance2(c, car) <= 100 && tonnage(car, s.perks) - tonnage(c, s.perks) >= 3);
    if (victim) return attack(car, victim, 'ram', victim, 6);
  }
  if (car.name === 'camper' && others.includes(s.player) && s.player.tail.length >= 5) {
    const main = leading(s.player.cargo).bag;
    const post = MAILBOXES.find(b => b.bag === main);
    const d = Math.sqrt(distance2(post, s.player));
    if (d <= 20 && distance2(car, post) <= 20 ** 2) {
      if (distance2(car, s.player) <= 36) return attack(car, s.player, 'ambush', s.player.tail[1], Infinity);
      const radius = (post.radius + 3) / Math.max(.001, d);
      return { mode: 'ambush', target: 0, point: { x: post.x + (s.player.x - post.x) * radius, z: post.z + (s.player.z - post.z) * radius } };
    }
  }
  // 正在被更近的对手取走的信不再绕路去追。
  const available = l => !cars.some(c => c !== car && c.aim && distance2(c.aim, l) <= 1 && distance2(c, l) + 4 < distance2(car, l));
  let point, nearest = 15 ** 2;
  for (const l of s.scattered) {
    const d = distance2(car, l);
    if (d <= nearest && available(l)) { point = l; nearest = d; }
  }
  if (point) return { mode: 'scavenge', point };
  best = 0;
  for (const l of s.letters) {
    const value = (l.bag === bag ? 2 : 1) * (l.gold ? 3 : 1) / (Math.sqrt(distance2(car, l)) + 3);
    if (value > best && available(l)) { best = value; point = l; }
  }
  return { mode: 'collect', point };
}

export function pilot(s, car, cars, events) {
  if (car.stun > 0) return {};
  car.decisionIn -= STEP;
  let dash = false;
  if (car.decisionIn <= 1e-8) {
    car.decisionIn = .25;
    const decision = decide(s, car, cars);
    if (decision.target === 0 && car.target !== 0) events.push({ type: 'targeted', id: car.id, mode: decision.mode });
    car.target = decision.target ?? null;
    car.mode = decision.mode;
    const r = VEHICLES[car.vehicle].radius;
    car.aim = decision.point && waypoint(car, fitToStreet(decision.point, r), r + .35);
    dash = decision.dash;
  }
  const aim = car.aim;
  // 交单或远距离取件的直街上允许冲刺，在拐角留出转向时间。
  const longPickup = car.mode === 'collect' && aim && distance2(car, aim) > 7 ** 2;
  if (aim && (car.mode === 'deliver' || car.mode === 'bell' || longPickup)) {
    const dx = aim.x - car.x, dz = aim.z - car.z, d = Math.hypot(dx, dz);
    if (d > 5 && dx * Math.cos(car.heading) + dz * Math.sin(car.heading) > .98 * d) dash = true;
  }

  if (!aim || distance2(car, aim) < .04) return { steer: null, dash };
  const dx = aim.x - car.x, dz = aim.z - car.z, d = Math.hypot(dx, dz);
  const nx = dx / d, nz = dz / d, mass = tonnage(car, s.perks);
  const laneWidth = 3.5;
  let ahead = Math.min(7, d + 1), side = 0;
  // 车身挡在目标前方时从旁边切入，吨位占优可以直行。
  for (const other of cars) {
    if (other === car || mass >= tonnage(other, s.perks) + 3 || (car.mode === 'ram' && car.target === other.id)) continue;
    const x = other.x - car.x, z = other.z - car.z;
    const along = x * nx + z * nz, across = z * nx - x * nz;
    if (along <= 0 || along >= ahead || Math.abs(across) >= laneWidth) continue;
    ahead = along;
    side = (across < 0 ? 1 : -1) * (laneWidth - Math.abs(across)) / Math.max(.5, along) * 2;
  }
  return { steer: { x: nx - nz * side, z: nz + nx * side }, dash };
}
