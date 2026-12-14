import { WORLD, BLOCKS, MAILBOXES, VEHICLES, STARTS, STOPS, STREET_AXES, distance2, random, street } from './world.js';
import { STEP, CAPACITY, vehicle, drive, move, updateTail } from './vehicles.js';
import { PERSONALITIES, pilot } from './ai.js';
import { collisions, drop, revive } from './combat.js';
import { finishOrder, multiplier, vacuum } from './delivery.js';

export { WORLD, BLOCKS, MAILBOXES, VEHICLES, STEP };
export const LIVE_SECONDS = 6;
const LIMIT = 40, END = 180 * 60;
const INTERVAL = 1 / 16;
const stops = STOPS.filter(p => MAILBOXES.every(b => distance2(b, p) > (b.radius + 2) ** 2));
// 取件街口位于横纵车道的交汇处，复用路面斑马线的坐标。
const depotStops = stops.filter(p => STREET_AXES.x.some(x => Math.abs(p.x - x) <= 5) &&
  STREET_AXES.z.some(z => Math.abs(p.z - z) <= 5));
const junctions = depotStops.filter(p => street(p.x, p.z, 3));
const choose = (s, items) => items[Math.floor(random(s) * items.length)];

// 普通取件点在街面铺开。爆单沿用固定街口半径，拥挤时取候选中空隙最大的位置。
function pickupSpot(s, center, burst) {
  const width = burst ? Math.sqrt(32) : 7;
  let best = center, clearance = -1;
  for (let i = 0; i < 24; i++) {
    const p = { x: center.x + (random(s) - .5) * width, z: center.z + (random(s) - .5) * width };
    if (!street(p.x, p.z, .7) || burst && distance2(p, center) > 8) continue;
    let nearest = Infinity;
    for (const letter of s.letters) nearest = Math.min(nearest, distance2(p, letter));
    if (nearest >= .9 ** 2) return p;
    if (nearest > clearance) { best = p; clearance = nearest; }
  }
  return best;
}

function spawn(s, live, events, openingStop) {
  const burst = !live && s.burst;
  const index = burst ? burst.indices[burst.cursor] : s.cursor;
  const sample = live ?? s.pool[index];
  if (!sample) return;
  // 三条取件街按批次交替回放。每条街完成一批后迁往信件较少的街口。
  const batch = s.time < 15 ? 6 : 30;
  const lane = Math.floor(s.dispatches / batch) % 3;
  if (!openingStop && !live && !burst && (!s.depots[lane] || s.dispatches % (12 * batch) < 3 * batch && s.dispatches % batch === 0)) {
    let farthest = -1, next;
    for (let i = 0; i < 5; i++) {
      const spot = choose(s, depotStops);
      let nearest = Infinity;
      for (const depot of s.depots) if (depot) nearest = Math.min(nearest, distance2(depot, spot));
      if (nearest > farthest) { farthest = nearest; next = spot; }
    }
    s.depots = s.depots.slice();
    s.depots[lane] = next;
  }
  const center = openingStop ?? (live ? choose(s, stops) : burst ? burst.point : s.depots[lane]);
  const { x, z } = pickupSpot(s, center, burst);
  const l = { ...sample, id: ++s.nextId, x, z, gold: !!live, remaining: live ? LIVE_SECONDS : Infinity };
  // 街面满载仍推进回放，用新到的信替换最老的普通信。
  let letters = s.letters;
  if (!live && letters.length >= LIMIT && letters.filter(p => !p.gold).length >= LIMIT) {
    // 保留车头几步内马上能捡到的信，避免正在收取的一片信突然消失。
    const cars = [s.player, ...s.rivals];
    let oldest = letters.findIndex(p => !p.gold && cars.every(c => c.crashed || distance2(c, p) > 16));
    if (oldest < 0) oldest = letters.findIndex(p => !p.gold);
    letters = letters.filter((_, i) => i !== oldest);
  }
  s.letters = letters.concat(l);
  const repeated = !live && s.used.has(index);
  const d = s.data;
  s.data = {
    real: d.real + Number(!repeated), looped: d.looped || repeated, sinceMs: Math.min(d.sinceMs ?? sample.at, sample.at),
    untilMs: Math.max(d.untilMs ?? sample.at, sample.at), sample: s.pool.length
  };
  if (live) {
    events.push({ type: 'gold', id: l.id, bag: l.bag, x, z, remaining: LIVE_SECONDS });
  } else {
    if (!repeated) s.used = new Set(s.used).add(index);
    if (burst) s.burst = { ...burst, cursor: (burst.cursor + 1) % burst.indices.length };
    else { s.cursor = (index + 1) % s.pool.length; s.dispatches++; }
  }
}
function opening(s) {
  const cars = [s.player, ...s.rivals];
  const nearStart = cars.map(car => choose(s, stops.filter(p => distance2(p, car) >= 9 && distance2(p, car) <= 64)));
  for (let i = 0; i < Math.min(LIMIT, s.pool.length); i++) spawn(s, null, null, nearStart[i % cars.length]);
}
export function createRun({ seed = 1, best = 0, pool = [] } = {}) {
  const s = {
    rng: seed >>> 0, best, pool: pool.slice(), used: new Set(), cursor: 0, nextId: 0,
    player: vehicle(0, ...STARTS[0]), rivals: Object.keys(PERSONALITIES).map((name, i) => vehicle(i + 1, ...STARTS[i + 1], name, PERSONALITIES[name])),
    tick: 0, time: 0, timeLeft: 180, rush: false, burst: null, over: false, score: 0,
    letters: [], scattered: [], spawnIn: INTERVAL, depots: [], dispatches: 0,
    hotBox: 0, nextHotBox: 1, hotIn: 30, ranking: STARTS.map((_, i) => i),
    stats: { biggest: { count: 0, score: 0 }, by: {}, worstCrash: null },
    data: { real: 0, looped: false, sinceMs: null, untilMs: null, sample: pool.length },
  };
  s.hotBox = Math.floor(random(s) * MAILBOXES.length);
  s.nextHotBox = (s.hotBox + 1) % MAILBOXES.length;
  opening(s);
  return s;
}

export function addPool(state, letters) {
  if (state.over || !letters.length) return state;
  const s = { ...state, pool: state.pool.concat(letters), data: { ...state.data, sample: state.pool.length + letters.length } };
  if (!state.pool.length) opening(s);
  else if (!s.cursor) s.cursor = state.pool.length;
  return s;
}
export function goal(s) {
  const count = s.player.tail.length;
  if (!count) return { kind: 'pickup' };
  const next = [10, 20, 40].find(n => n > count);
  return { kind: 'deliver', count, next: next ? { need: next - count, multiplier: multiplier(next) } : null };
}
function clocks(s, events) {
  s.hotIn = (1800 - s.tick % 1800) * STEP;
  if (s.tick < END && s.tick % 1800 === 0) {
    s.hotBox = s.nextHotBox;
    s.nextHotBox = (s.hotBox + 1) % MAILBOXES.length;
    events.push({ type: 'hot', box: s.hotBox, preview: false });
  } else if (s.tick % 1800 === 1500 && s.tick + 300 < END) {
    events.push({ type: 'hot', box: s.nextHotBox, preview: true });
  }
  if (s.tick === 9600) { s.rush = true; events.push({ type: 'rush' }); }
  if (s.tick === 3600 && s.pool.length) {
    const bag = choose(s, s.pool).bag;
    const indices = [];
    s.pool.forEach((l, i) => { if (l.bag === bag) indices.push(i); });
    s.burst = { bag, indices, cursor: 0, point: choose(s, junctions), remaining: 12 };
    s.spawnIn = 0;
    events.push({ type: 'burst', ...s.burst.point, bag, remaining: 12 });
  } else if (s.burst) {
    s.burst = s.tick >= 4320 ? null : { ...s.burst, remaining: (4320 - s.tick) * STEP };
  }
}
function age(list) {
  return list.map(l => l.remaining === Infinity || l.remaining == null ? l : { ...l, remaining: l.remaining - STEP })
    .filter(l => l.remaining == null || l.remaining > 1e-8);
}
function pickup(s, car, list, events) {
  let cargo;
  const taken = [];
  for (const l of s[list]) {
    if (l.dropped === s.tick || l.owner === car.id && s.tick < l.unlock || distance2(car, l) > 1.2 ** 2) continue;
    const count = Math.min(CAPACITY - (cargo ?? car.cargo).length, l.gold ? 5 : 1);
    if (!count) break;
    cargo ??= car.cargo.slice();
    for (let i = 0; i < count; i++) cargo.push({ id: i ? ++s.nextId : l.id, bag: l.bag, gold: l.gold });
    taken.push(l);
    events.push({ type: 'pickup', id: car.id, letterId: l.id, bag: l.bag, gold: !!l.gold, count, length: cargo.length, x: l.x, z: l.z });
  }
  if (!cargo) return;
  car.cargo = cargo;
  updateTail(car);
  s[list] = s[list].filter(l => !taken.includes(l));
}
const rank = cars => cars.slice().sort((a, b) => b.banked - a.banked || a.id - b.id).map(c => c.id);

export function advance(state, input = {}) {
  const events = [];
  if (state.over || !state.data.real && !input.arrivals?.some(l => l.live)) return { state, events };
  const s = { ...state, tick: state.tick + 1, player: { ...state.player }, rivals: state.rivals.map(c => ({ ...c })) };
  s.time = s.tick * STEP;
  s.timeLeft = (END - s.tick) * STEP;
  clocks(s, events);
  if (s.scattered.length) s.scattered = age(s.scattered);
  if (s.letters.some(l => l.gold)) s.letters = age(s.letters);
  for (const l of input.arrivals ?? []) if (l.live) spawn(s, l, events);
  if (s.pool.length) s.spawnIn -= STEP;
  if (s.spawnIn <= 1e-9 && s.pool.length) {
    spawn(s);
    s.spawnIn += INTERVAL / (s.rush || s.burst ? 2 : 1);
  }
  const cars = [s.player, ...s.rivals];
  if (s.tick === 3600 || s.tick === 7200) {
    const lastId = rank(cars).at(-1);
    const last = cars.find(c => c.id === lastId);
    const count = Math.floor(last.tail.length / 2);
    drop(s, last, last.tail.length - count);
    events.push({ type: 'audit', id: last.id, count });
  }
  for (const car of cars) {
    if (car.crashed) { revive(car, cars, events); continue; }
    car.invulnerable = Math.max(0, car.invulnerable - STEP);
    if (car.invulnerable < 1e-9) car.invulnerable = 0;
    const command = car.id ? car.stun ? {} : pilot(s, car, cars, events) : input;
    if (drive(car, command, events)) {
      drop(s, car, car.tail.length - 1, true);
      events.push({ type: 'burn', id: car.id, x: s.scattered.at(-1).x, z: s.scattered.at(-1).z });
      if (!car.cargo.length) car.boosting = false;
    }
    move(car);
    car.stun = Math.max(0, car.stun - STEP);
    if (car.stun < 1e-9) car.stun = 0;
  }
  collisions(s, cars, events);
  for (const car of cars) {
    if (car.crashed || car.invulnerable === 1.5) continue;
    pickup(s, car, 'letters', events);
    pickup(s, car, 'scattered', events);
    vacuum(s, car, events);
  }
  s.score = s.player.banked;
  s.ranking = rank(cars);
  const lastLeader = state.ranking[0] === 0 ? state.player : state.rivals.find(c => c.id === state.ranking[0]);
  if (lastLeader?.banked > 0 && state.ranking[0] !== s.ranking[0]) events.push({ type: 'lead', id: s.ranking[0], previous: state.ranking[0] });
  if (s.tick === END) {
    for (const car of cars) finishOrder(s, car, events);
    s.over = true;
    events.push({ type: 'over' });
  }
  return { state: s, events };
}

export function summary(s) {
  const car = s.player, place = s.ranking.indexOf(0) + 1;
  const title = place === 1 ? car.crashes ? 'postalKing' : 'chainLegend' : place <= 3 ? 'goldCourier' : place <= 5 ? 'rider' : 'intern';
  const { by, biggest, worstCrash } = s.stats;
  const nemesis = Object.keys(by).sort((a, b) => by[b] - by[a])[0] ?? null;
  const neighbor = s.rivals.find(c => c.id === s.ranking[place === 1 ? 1 : place - 2]);
  const nearMiss = Math.abs(car.banked - (neighbor?.banked ?? car.banked));
  const key = place === 1 ? title : worstCrash ? 'scatter' : biggest.count ? 'biggest' : 'empty';
  return {
    place, title, stars: title === 'chainLegend' ? 3 : place === 1 ? 2 : place <= 3 ? 1 : 0,
    score: car.banked, kills: car.kills, crashes: car.crashes, longest: car.longest, biggest: { ...biggest },
    nemesis, nearMiss, neighbor: neighbor?.name, worstCrash: worstCrash && { ...worstCrash }, recap: { key, params: { place, nemesis, nearMiss, biggest: biggest.count } }, data: { ...s.data }
  };
}
