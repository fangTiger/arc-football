import { WORLD, BLOCKS, MAILBOXES, VEHICLES, STARTS, STOPS, deliveryDistance, distance2, random, street, waypoint } from './world.js';
import { STEP, vehicle, changeVehicle, drive, move, size, updateTail } from './vehicles.js';
import { leading, pilot, PERSONALITIES, shiftTraits } from './ai.js';
import { award, collide, drop } from './combat.js';

export { WORLD, BLOCKS, MAILBOXES, VEHICLES, STEP };
// 下标为等级，0 表示尚未获得。数值直接用于半径、格数、比例或倍数。
export const PERKS = {
  magnet: [0, .8, 1.6, 2.4], tail: [0, 6, 12, 18], dash: [0, .2, .35, .5],
  tonnage: [0, 3, 6, 9], keep: [0, 1, 2, 3], parcel: [4, 5, 6, 7],
};
export const SHIFT_NAMES = ['morning', 'midday', 'evening', 'overnight', 'final'];
const SHIFT_LENGTHS = [45, 40, 40, 40, 45];
export const TITLES = ['intern', 'rider', 'goldCourier', 'postalKing', 'chainLegend'].map(key => ({ key }));
const BANDS = [1, 3, 6, 10].map((count, i) => ({ count, multiplier: [1, 2, 3, 5][i] }));
export const LIVE_SECONDS = 6;
const INTERVAL = 0.55;
const LIMIT = 30;
const PICKUP_RADIUS = 1.25;
const EPS = 1e-8;
const perk = (s, key) => PERKS[key][s.perks[key]];
const fleet = s => [s.player, ...s.rivals].filter(c => !c.eliminated);

// 五条取件街与投递光圈留出往返路程，骑手可以在街内连续收同色信。
const mailStops = STOPS.filter(clearOfBoxes);
const depots = [[14, -9], [-14, 9], [5, 17], [1, -15], [-3, -18]];
function clearOfBoxes(p) {
  return MAILBOXES.every(b => distance2(p, b) >= (b.radius + 2.5) ** 2);
}
function clearOfMail(s, p, ignoreId) {
  return s.letters.every(l => distance2(l, p) >= 9)
    && s.scattered.every(l => l.id === ignoreId || distance2(l, p) >= 9);
}
const districts = Object.fromEntries(MAILBOXES.map((box, i) => {
  const [x, z] = depots[i];
  return [box.bag, mailStops.filter(p => distance2(p, { x, z }) <= 20 ** 2)];
}));
const firstStops = Object.fromEntries(MAILBOXES.map(box => [box.bag,
  mailStops.filter(p => {
    const d = deliveryDistance(p, box) / VEHICLES[0].speed;
    // 镜头从南偏西俯拍，北侧的首封需要留在倾斜的画面上缘以内。
    return d >= 5 && d <= 7 && Math.abs(p.x) <= 23 && Math.abs(p.z) <= 15 && p.z - .08 * p.x >= -12.5;
  }).sort((a, b) => distance2(a, { x: 0, z: 0 }) - distance2(b, { x: 0, z: 0 }))]));

function emptyStop(s, points, first) {
  const start = first ? 0 : Math.floor(random(s) * points.length);
  const cars = fleet(s);
  for (let i = 0; i < points.length; i++) {
    const p = points[(start + i) % points.length];
    if (cars.every(c => distance2(c, p) >= 16) && clearOfMail(s, p)) return p;
  }
}

function record(s, l, repeated) {
  const d = s.data;
  s.data = { real: d.real + (repeated ? 0 : 1), sinceMs: Math.min(d.sinceMs ?? l.at, l.at),
    untilMs: Math.max(d.untilMs ?? l.at, l.at), looped: d.looped || repeated, sample: s.pool.length };
}

function spawn(s, live, events, opening = false) {
  const rush = !live && s.rush;
  const index = rush ? rush.indices[rush.cursor] : s.cursor;
  const sample = live ?? s.pool[index];
  if (!sample) return false;
  const first = !s.data.real && !live;
  let spots = districts[sample.bag];
  if (live) spots = mailStops.filter(p => {
    const d = distance2(s.player, p);
    return d >= 4.5 ** 2 && d <= 10 ** 2 && waypoint(s.player, p, VEHICLES[s.player.vehicle].radius) === p;
  });
  else if (first) spots = firstStops[sample.bag];
  let spot = emptyStop(s, spots, first) ?? emptyStop(s, mailStops, false);
  if (opening && !first) {
    // 开局优先填补空街，同币种候选仍参与选择，后续补货再偏向币种街区。
    const clearance = p => Math.min(...s.letters.map(l => distance2(l, p)));
    for (let i = 0; i < 3; i++) {
      const candidate = emptyStop(s, mailStops, false);
      if (candidate && (!spot || clearance(candidate) > clearance(spot))) spot = candidate;
    }
  }
  if (!spot) return false;
  const l = { ...sample, ...spot, id: ++s.nextId, gold: !!live, remaining: live ? LIVE_SECONDS : Infinity };
  s.letters = [...s.letters, l];
  record(s, sample, !live && s.used.has(index));
  if (live) {
    events.push({ type: 'gold', id: l.id, bag: l.bag, x: l.x, z: l.z, remaining: LIVE_SECONDS });
  } else {
    if (!s.used.has(index)) s.used = new Set(s.used).add(index);
    if (rush) s.rush = { ...rush, cursor: (rush.cursor + 1) % rush.indices.length };
    else s.cursor = (index + 1) % s.pool.length;
  }
  return true;
}

function opening(s) {
  for (let i = 0; i < Math.min(LIMIT, s.pool.length); i++) spawn(s, null, null, true);
}

export function createRun({ seed = 1, best = 0, pool = [] } = {}) {
  const s = {
    rng: seed >>> 0, best, pool: [...pool], cursor: 0, used: new Set(), nextId: 0,
    player: vehicle(0, ...STARTS[0]), rivals: Object.keys(PERSONALITIES).map((name, i) =>
      vehicle(i + 1, ...STARTS[i + 1], 0, name, shiftTraits(name, 1))),
    letters: [], scattered: [], gates: [], tick: 0,
    shift: 1, shiftLength: SHIFT_LENGTHS[0], shiftLeft: SHIFT_LENGTHS[0], shiftName: SHIFT_NAMES[0], bell: false, rush: null,
    ranking: STARTS.map((_, i) => i), history: [], clutchRisk: false, over: false, result: null, nearMiss: null,
    score: 0, delivered: 0, stats: { steals: 0, stolen: 0, revenges: 0, bestStreak: 0,
      stolenBy: Object.fromEntries(Object.keys(PERSONALITIES).map(k => [k, 0])), biggest: { count: 0, score: 0 } },
    perks: Object.fromEntries(Object.keys(PERKS).map(k => [k, 0])),
    spawnIn: INTERVAL, data: { real: 0, sinceMs: null, untilMs: null, looped: false, sample: pool.length },
  };
  opening(s);
  return s;
}

// 新样本接在轮尾。恰好一轮结束时，先消费追加的部分再绕回轮首。
export function addPool(state, letters) {
  if (!letters.length || state.over) return state;
  const pool = [...state.pool, ...letters];
  const s = { ...state, pool, data: { ...state.data, sample: pool.length } };
  if (!state.pool.length) opening(s);
  else if (!state.cursor) s.cursor = state.pool.length;
  return s;
}

export function goal(s) {
  const { bag, count } = leading(s.player.cargo);
  if (!count) return { kind: 'pickup' };
  const next = BANDS.find(b => b.count > count);
  return { kind: 'deliver', bag, count, next: next ? { need: next.count - count, multiplier: next.multiplier } : null };
}

function deliver(s, car, box, events) {
  const order = car.cargo.filter(l => l.bag === box.bag);
  if (!order.length) return;
  const count = order.reduce((n, l) => n + size(l), 0);
  const band = BANDS.findLast(b => b.count <= count);
  const factor = band.multiplier * (s.bell ? 1.5 : 1);
  const parcelFactor = car.id ? 4 : perk(s, 'parcel');
  let score = 0, gold = 0;
  for (const l of order) {
    const special = (l.tier === 'large' ? parcelFactor : 1) * (l.gold ? 3 : 1);
    score += size(l) * 10 * Math.min(10, special * band.multiplier) * (s.bell ? 1.5 : 1);
    if (l.gold) gold++;
  }
  award(car, score);
  if (!car.id) {
    s.delivered += count;
    const biggest = s.stats.biggest;
    if (count > biggest.count || (count === biggest.count && score > biggest.score))
      s.stats = { ...s.stats, biggest: { count, score } };
  }
  events.push({ type: 'deliver', id: car.id, bag: box.bag, x: box.x, z: box.z,
    count, gold, multiplier: factor, score, bell: s.bell });
  car.cargo = car.cargo.filter(l => l.bag !== box.bag);
  updateTail(car);
}

function pickup(s, car, list, events, path) {
  const radius = VEHICLES[car.vehicle].headRadius + PICKUP_RADIUS + (car.id ? 0 : perk(s, 'magnet'));
  for (const l of s[list]) {
    if (l.dropped === s.tick || !path.some(p => distance2(p, l) <= radius ** 2) || size(l) + car.tail.length > car.capacity) continue;
    const goldLeft = l.goldUntil == null ? l.remaining : l.goldUntil - s.tick * STEP;
    car.cargo = [...car.cargo, { ...l, gray: 0, remaining: l.gold ? Math.min(l.remaining, goldLeft) : Infinity }];
    updateTail(car);
    s[list] = s[list].filter(m => m.id !== l.id);
    events.push({ type: 'pickup', id: car.id, letterId: l.id, bag: l.bag, tier: l.tier, gold: l.gold,
      x: l.x, z: l.z, count: size(l), length: car.tail.length });
  }
}

function landing(s, origin) {
  if (street(origin.x, origin.z, .2) && clearOfBoxes(origin) && clearOfMail(s, origin)) return { x: origin.x, z: origin.z };
  let spot, nearest = Infinity;
  for (const p of mailStops) {
    const d = distance2(origin, p);
    if (d < nearest && clearOfMail(s, p)) { spot = p; nearest = d; }
  }
  return spot ?? { x: origin.x, z: origin.z };
}

function gates(s) {
  const choices = Object.keys(PERKS).filter(k => s.perks[k] < 3);
  const car = s.player, result = [];
  const dx = Math.cos(car.heading), dz = Math.sin(car.heading);
  const lanes = [0, -1, 1];
  for (const lane of lanes) {
    if (!choices.length) break;
    const target = { x: car.x + dx * 12 - dz * lane * 3.5, z: car.z + dz * 12 + dx * lane * 3.5 };
    let spot = target;
    if (!street(spot.x, spot.z, 1.3) || result.some(g => distance2(g, spot) < 9)) {
      const valid = STOPS.filter(p => distance2(p, car) >= 9 ** 2 && distance2(p, car) <= 15 ** 2
        && result.every(g => distance2(g, p) >= 9));
      spot = valid.reduce((a, b) => distance2(a, target) < distance2(b, target) ? a : b);
    }
    const [key] = choices.splice(Math.floor(random(s) * choices.length), 1);
    result.push({ ...spot, perk: key, remaining: 8, radius: 1.25 });
  }
  return result;
}

function promote(s, events) {
  s.shift++;
  s.shiftName = SHIFT_NAMES[Math.min(s.shift - 1, 4)];
  s.shiftLength = s.shiftLeft = SHIFT_LENGTHS[s.shift - 1];
  s.bell = s.clutchRisk = false;
  for (const car of fleet(s)) {
    car.shiftScore = 0;
    changeVehicle(car, Math.min(3, s.shift - 1));
    if (car.id) car.traits = shiftTraits(car.name, s.shift);
  }
  s.ranking = rank(fleet(s));
  s.gates = gates(s);
  if (s.shift === 5) s.spawnIn /= 1.3;
  events.push({ type: 'shift', shift: s.shift, shiftName: s.shiftName, final: s.shift === 5 });
  if (s.gates.length) events.push({ type: 'gate', gates: s.gates });
  if (s.shift !== 3 || !s.pool.length) return;
  const groups = MAILBOXES.map(b => ({ bag: b.bag, indices: [] }));
  s.pool.forEach((l, i) => groups.find(g => g.bag === l.bag).indices.push(i));
  const max = Math.max(...groups.map(g => g.indices.length));
  const leaders = groups.filter(g => g.indices.length === max);
  s.rush = { ...leaders[Math.floor(random(s) * leaders.length)], cursor: 0, remaining: 12, spawnIn: 0 };
  events.push({ type: 'rush', bag: s.rush.bag, remaining: 12 });
}

function chooseGate(s, events) {
  const gate = s.gates.find(g => distance2(g, s.player) <= (g.radius + VEHICLES[s.player.vehicle].radius) ** 2);
  if (!gate) return;
  const level = s.perks[gate.perk] + 1;
  s.perks = { ...s.perks, [gate.perk]: level };
  s.player.capacity = 24 + perk(s, 'tail');
  s.gates = [];
  events.push({ type: 'perk', x: gate.x, z: gate.z, perk: gate.perk, level });
}

const decay = seconds => Math.max(0, seconds - STEP);
function streetMail(s) {
  s.scattered = s.scattered.slice();
  for (const [i, l] of s.scattered.entries()) {
    const remaining = decay(l.remaining);
    const x = l.x + l.vx * STEP, z = l.z + l.vz * STEP;
    // 逐封移动并占位，后移的信也必须与本步已移动的散件保持间距。
    const point = { x, z };
    const clear = street(x, z, .2) && clearOfBoxes(point) && clearOfMail(s, point, l.id);
    const gold = l.gold && (l.goldUntil == null || l.goldUntil > s.tick * STEP + EPS);
    s.scattered[i] = { ...l, remaining, gold, gray: Math.min(1, (s.tick - l.dropped) * STEP / 3),
      x: clear ? x : l.x, z: clear ? z : l.z, vx: clear ? l.vx * .965 : 0, vz: clear ? l.vz * .965 : 0 };
  }
  s.scattered = s.scattered.filter(l => l.remaining > EPS);
  // 金信转移到车尾后继续沿用剩余派送时间，撞散也不会重新获得六秒。
  const ageGold = l => l.gold ? { ...l, remaining: decay(l.remaining) } : l;
  if (s.letters.some(l => l.gold)) s.letters = s.letters.map(ageGold).filter(l => l.remaining > EPS);
  for (const car of fleet(s)) {
    if (!car.cargo.some(l => l.gold)) continue;
    const before = car.cargo.length;
    car.cargo = car.cargo.map(ageGold).filter(l => !l.gold || l.remaining > EPS);
    if (car.cargo.length !== before) updateTail(car);
  }
}

function dispatch(s) {
  const timer = s.rush ?? s;
  timer.spawnIn -= STEP;
  if (timer.spawnIn > EPS || !s.pool.length) return;
  const interval = s.rush ? .25 : INTERVAL / (s.shift === 5 ? 1.3 : 1);
  if (s.letters.filter(l => !l.gold).length >= LIMIT) {
    const oldest = s.letters.find(l => !l.gold);
    s.letters = s.letters.filter(l => l !== oldest);
  }
  spawn(s);
  (s.rush ?? s).spawnIn = Math.max(0, timer.spawnIn + interval);
}

function rank(cars) {
  return cars.slice().sort((a, b) => b.shiftScore - a.shiftScore || b.tail.length - a.tail.length || a.id - b.id).map(c => c.id);
}

function closeShift(s, cars, events) {
  const id = s.ranking.at(-1), loser = cars.find(c => c.id === id);
  const place = s.ranking.indexOf(0) + 1;
  s.history = [...s.history, place];
  if (s.clutchRisk && id !== 0) events.push({ type: 'clutch', shift: s.shift, place });
  loser.eliminated = true;
  drop(s, loser, 0, 0, 8, landing);
  // 保留车和名次数据，渲染可按比赛秒数让车体淡出。
  loser.eliminatedAt = s.tick * STEP;
  loser.target = null;
  loser.mode = 'eliminated';
  loser.speed = loser.vx = loser.vz = 0;
  for (const c of cars) if (c.target === id) { c.target = null; c.decisionIn = 0; }
  events.push({ type: 'eliminate', id, player: id === 0, place: cars.length });
  s.ranking = s.ranking.slice(0, -1);
  if (id !== 0 && s.shift < 5) return promote(s, events);
  s.over = true;
  s.result = id === 0 ? 'eliminated' : 'champion';
  if (!id) s.nearMiss = cars.find(c => c.id === s.ranking.at(-1)).shiftScore - loser.shiftScore;
  events.push({ type: 'over', result: s.result });
}

// 每次恰好推进一个物理步。车辆取浅副本，轨迹、货物和统计在写入时才复制。
export function advance(state, input = {}) {
  const events = [];
  if (state.over || (!state.data.real && !input.arrivals?.some(l => l.live))) return { state, events };
  const s = { ...state, tick: state.tick + 1, player: { ...state.player }, rivals: state.rivals.map(c => ({ ...c })) };
  s.shiftLeft = Math.max(0, s.shiftLeft - STEP);
  if (s.shiftLeft < EPS) s.shiftLeft = 0;
  if (!s.bell && s.shiftLeft <= 10 + EPS) {
    s.bell = true;
    s.clutchRisk = s.ranking.at(-1) === 0;
    events.push({ type: 'bell', shift: s.shift });
  }
  streetMail(s);
  for (const l of input.arrivals ?? []) if (l.live) spawn(s, l, events);
  if (s.rush) {
    s.rush = { ...s.rush, remaining: decay(s.rush.remaining) };
    if (s.rush.remaining < EPS) s.rush = null;
  }
  s.gates = s.gates.map(g => ({ ...g, remaining: decay(g.remaining) })).filter(g => g.remaining > EPS);
  dispatch(s);
  const cars = fleet(s);
  for (const car of cars) {
    const command = car.id ? pilot(s, car, cars, events) : input;
    drive(car, command.steer, command.dash, car.traits.cooldown * (car.id ? 1 : 1 - perk(s, 'dash')), events);
    if (car.stun > 0) {
      car.stun = car.stun <= STEP + EPS ? 0 : decay(car.stun);
      if (!car.stun && !car.id) car.mode = 'player';
    }
  }
  const parts = cars.some(c => c.dashLeft > EPS) ? 3 : 1;
  const paths = cars.map(() => []);
  for (let part = 0; part < parts; part++) {
    for (const [i, car] of cars.entries()) {
      move(car, STEP / parts);
      paths[i].push({ x: car.x, z: car.z });
    }
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) collide(s, cars[i], cars[j], events, landing);
    }
    if (s.gates.length) chooseGate(s, events);
  }
  // 全步的扫掠路径都确定后再按车辆编号收信，子步先后不改变争信优先权。
  for (const [i, car] of cars.entries()) {
    pickup(s, car, 'letters', events, paths[i]);
    pickup(s, car, 'scattered', events, paths[i]);
    if (car.cargo.length) {
      for (const b of MAILBOXES) if (paths[i].some(p => distance2(p, b) <= b.radius ** 2)) deliver(s, car, b, events);
    }
  }
  for (const car of cars) {
    car.cooldown = car.cooldown <= STEP + EPS ? 0 : decay(car.cooldown);
    car.dashLeft = car.dashLeft <= STEP + EPS ? 0 : decay(car.dashLeft);
  }
  s.score = s.player.totalScore;
  s.ranking = rank(cars);
  if (s.bell && s.ranking.at(-1) === 0) s.clutchRisk = true;
  if (!s.shiftLeft) closeShift(s, cars, events);
  return { state: s, events };
}

export function summary(s) {
  const place = s.over ? s.history.at(-1) : s.ranking.indexOf(0) + 1;
  const champion = s.result === 'champion';
  const legend = champion && s.history.every(p => p <= 2);
  const title = champion ? (legend ? 'chainLegend' : 'postalKing') : place <= 3 ? 'goldCourier' : place <= 5 ? 'rider' : 'intern';
  const { steals, stolen, revenges, bestStreak, biggest, stolenBy } = s.stats;
  const nemesis = stolen ? Object.keys(stolenBy).reduce((a, b) => stolenBy[b] > stolenBy[a] ? b : a) : null;
  const key = champion ? title : revenges ? 'revenge' : stolen ? 'scatter' : biggest.count ? 'biggest' : 'empty';
  return { result: s.result, place, title, stars: legend ? 3 : champion ? 2 : place <= 3 ? 1 : 0,
    history: [...s.history], shift: s.shift, score: s.player.totalScore, nearMiss: s.nearMiss,
    steals, stolen, nemesis, revenges, bestStreak, biggest: { ...biggest },
    recap: { key, params: { place, nemesis, stolen, revenges, biggest: biggest.count } }, data: { ...s.data } };
}
