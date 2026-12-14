import { distance2, fitToStreet, MAILBOXES, random, street, VEHICLES, waypoint } from './world.js';
import { STEP } from './vehicles.js';

function traits(speed, turn, deliverAt, aggression, huntRange, minPrey, aimError, reactLag, blunder) {
  return { speed, turn, deliverAt, aggression, huntRange, minPrey, aimError, reactLag, blunder };
}
export const PERSONALITIES = {
  grinder: traits(1, .9, 37, .20, 14, 16, 1.5, 0.09, .07),
  hunter: traits(1, 1, 22, .75, 24, 6, .8, 0.08, .04),
  camper: traits(.97, .95, 20, .45, 16, 8, 1, 0.09, .04),
  racer: traits(1.05, .85, 35, .5, 20, 14, 1.6, 0.1, .08),
  uncle: traits(.90, .8, 8, .05, 8, 12, 2.5, 0.15, .10),
  nightOwl: traits(1, .95, 32, .25, 15, 12, 1.4, 0.09, .06),
  hothead: traits(1.05, .85, 38, .65, 18, 8, 2, 0.2, .14),
};

// 同时查看当前航向与下一路点，防止决定去捡信后立即拐进另一条龙。
function dodge(s, car, cars, aim) {
  if (!aim) { car.avoidAt = null; return; }
  const look = car.speed * .5 + 2, nearby = [];
  for (const other of cars) {
    if (other === car || other.crashed || other.invulnerable) continue;
    if (distance2(car, other) < (look + 4) ** 2) {
      nearby.push(other, { x: other.x + .30 * other.vx, z: other.z + .30 * other.vz });
    }
    for (const p of other.tail) if (distance2(car, p) < (look + 1) ** 2) nearby.push(p);
  }
  const angle = Math.atan2(aim.z - car.z, aim.x - car.x);
  function clearance(a) {
    const nx = Math.cos(a), nz = Math.sin(a);
    let best = look;
    for (const p of nearby) {
      const dx = p.x - car.x, dz = p.z - car.z, along = dx * nx + dz * nz;
      if (along < -.2 || along >= best) continue;
      if (Math.abs(dx * nz - dz * nx) < 1.15 + .09 * Math.max(0, along)) best = Math.max(0, along);
    }
    return best;
  }
  const danger = Math.min(clearance(angle), clearance(car.heading));
  if (danger >= look) { car.avoidAt = null; return; }
  car.avoidAt ??= s.tick + Math.ceil(car.traits.reactLag / STEP);
  if (random(s) < car.traits.blunder) return;
  let best = -Infinity, point;
  for (const offset of [0, .55, -.55, 1.1, -1.1, 1.7, -1.7, 2.4, -2.4, Math.PI]) {
    const a = angle + offset;
    const x = car.x + Math.cos(a) * look, z = car.z + Math.sin(a) * look;
    if (!street(x, z, .65)) continue;
    const score = clearance(a) - .55 * Math.abs(offset) - .25 * (1 - Math.cos(a - car.heading));
    if (score > best) { best = score; point = { x, z }; }
  }
  return { mode: 'avoid', point, drift: true };
}

function intercept(s, car, cars) {
  const t = car.traits;
  if (car.tail.length < 4 || random(s) >= t.aggression) return;
  const full = cars.filter(c => c !== car && c.target === 0).length >= 2;
  const ahead = s.ranking[s.ranking.indexOf(car.id) - 1];
  let prey, best = 0;
  for (const c of cars) {
    if (c === car || c.crashed || c.invulnerable || c.tail.length < t.minPrey || c.id === 0 && full) continue;
    const d = distance2(c, car);
    if (d > t.huntRange ** 2) continue;
    let value = c.tail.length / (4 + Math.sqrt(d));
    if (c.id === ahead) value *= 1.8;
    if (c.id === s.ranking[0]) value *= 1.4;
    if (c.tail.length >= 20) value *= 2;
    if (car.name === 'camper' && MAILBOXES.some(b => distance2(c, b) < 100)) value *= 2;
    if (value > best) { best = value; prey = c; }
  }
  if (!prey) return;
  const nx = Math.cos(prey.heading), nz = Math.sin(prey.heading);
  const side = Math.sign((car.z - prey.z) * nx - (car.x - prey.x) * nz) || 1;
  const noise = () => (random(s) * 2 - 1) * t.aimError;
  // 落后时先从侧面超车；抢到前方后横切到目标另一侧。
  const along = (car.x - prey.x) * nx + (car.z - prey.z) * nz;
  const lateral = along < 1 ? side * 3 : -side * 2;
  const point = { x: prey.x + .8 * prey.vx - lateral * nz + noise(), z: prey.z + .8 * prey.vz + lateral * nx + noise() };
  return { mode: 'cutoff', target: prey.id, point, boost: true };
}

function decide(s, car, cars) {
  if (car.delivering || car.mode === 'deliver' && car.cargo.length || car.tail.length >= car.traits.deliverAt || s.rush && car.tail.length >= 5) {
    const cost = b => distance2(car, b) * (s.hotBox === b.id ? .36 : 1);
    const box = car.delivering ? MAILBOXES[car.delivering.box] : MAILBOXES.reduce((a, b) => cost(a) < cost(b) ? a : b);
    return { mode: 'deliver', point: box, boost: distance2(car, box) > 36 };
  }
  const cut = intercept(s, car, cars);
  if (cut) return cut;
  let point, seen = 0, nearest = (car.name === 'nightOwl' ? 30 : 15) ** 2;
  const range = nearest;
  for (const l of s.scattered) {
    if (l.owner === car.id && l.unlock > s.tick) continue;
    const d = distance2(car, l);
    if (d <= range) seen++;
    if (d < nearest) { point = l; nearest = d; }
  }
  if (point) return { mode: 'scavenge', point, boost: seen >= 10 };
  let best = 0;
  for (const l of s.letters) {
    const d = distance2(car, l);
    const contested = cars.some(c => c !== car && !c.crashed && c.aim && distance2(c.aim, l) < 9 && distance2(c, l) + 4 < d);
    const value = (l.gold ? 5 : 1) / ((1 + Math.sqrt(d)) * (contested ? 3 : 1));
    if (value > best) { point = l; best = value; }
  }
  return { mode: 'collect', point, boost: car.name === 'hothead' || car.name === 'racer' || car.boost > .18 };
}

export function pilot(s, car, cars, events) {
  car.decisionIn -= STEP;
  if (car.decisionIn <= 1e-8) {
    car.decisionIn = .2;
    const intent = decide(s, car, cars);
    const r = VEHICLES[car.vehicle].radius;
    const aim = intent.point && waypoint(car, fitToStreet(intent.point, r), r + .3);
    car.evasion = dodge(s, car, cars, aim);
    const d = car.evasion && s.tick >= car.avoidAt ? car.evasion : intent;
    if (d.target === 0 && car.target !== 0) events.push({ type: 'targeted', id: car.id, target: 0, mode: d.mode });
    car.target = d.target ?? null;
    car.mode = d.mode;
    car.aim = d === intent ? aim : d.point;
    car.wantsBoost = !!d.boost;
    car.wantsDrift = !!d.drift;
  }
  // 感知以 0.2 秒采样，实际打方向的延迟按物理帧结算。
  if (car.evasion && s.tick >= car.avoidAt && car.mode !== 'avoid') {
    car.mode = 'avoid';
    car.target = null;
    car.aim = car.evasion.point;
    car.wantsBoost = false;
    car.wantsDrift = true;
  }
  if (!car.aim || distance2(car, car.aim) < .16) return {};
  const steer = { x: car.aim.x - car.x, z: car.aim.z - car.z };
  const angle = Math.atan2(steer.z, steer.x) - car.heading;
  const turn = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const canBurn = car.mode === 'cutoff' || car.name === 'hothead' || car.mode === 'scavenge' && car.tail.length > 6;
  return {
    steer, boost: car.wantsBoost && (car.boost > .08 || canBurn) && (car.boost > 1e-9 || car.cargo.length > 1) && turn < .65,
    drift: car.wantsDrift || turn > .45
  };
}
