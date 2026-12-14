import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, createRun, addPool, advance, goal, summary, MAILBOXES, VEHICLES } from '../src/minigames/sorter/rules.js';
import { pilot } from '../src/minigames/sorter/ai.js';
import { updateTail } from '../src/minigames/sorter/vehicles.js';
import { distance2, STARTS, street, waypoint } from '../src/minigames/sorter/world.js';

const letter = (bag = 'EUR', at = 1, tier = 'small') => ({ bag, at, tier, kind: 'out', category: 'pos', live: false });
const pool = Array.from({ length: 120 }, (_, i) => {
  const p = i * 37 % 120;
  return letter(p < 42 ? 'EUR' : p < 78 ? 'USD' : p < 96 ? 'GBP' : p < 108 ? 'SGD' : 'other', i, i % 13 === 0 ? 'large' : 'small');
});
const forward = { steer: { x: 1, z: 0 } };
function quiet() {
  const s = createRun({ pool: [letter()] });
  s.letters = [];
  s.spawnIn = Infinity;
  for (const c of s.rivals) c.decisionIn = Infinity;
  return s;
}
function run(s, steps, input, events = []) {
  for (let i = 0; i < steps; i++) {
    const r = advance(s, typeof input === 'function' ? input(s) : input);
    s = r.state;
    events.push(...r.events);
  }
  return s;
}
function stock(s, n) {
  s.letters = Array.from({ length: n }, (_, i) => ({ ...letter(), id: 500 + i, x: s.player.x, z: s.player.z }));
  return run(s, 1);
}
function atSecond(s, second) {
  return { ...s, tick: second * 60 - 1, time: second - STEP, timeLeft: 180 - second + STEP };
}
const almost = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b);
test('八车开局和渲染字段，配发信不计入数据，完整轮次追加后才重复', () => {
  const s = createRun({ pool: pool.slice(0, 2) });
  assert.equal(s.rivals.length, 7);
  assert.equal(new Set([s.player, ...s.rivals].map(c => c.name)).size, 8);
  for (const car of [s.player, ...s.rivals]) {
    for (const key of 'traits x z heading speed vehicle boost boosting drift driftBoostLeft stun crashed invulnerable banked delivering target mode kills crashes longest'.split(' ')) assert.ok(key in car, key);
    assert.equal(car.tail.length, 3);
  }
  assert.equal(s.timeLeft, 180);
  assert.equal(createRun({ pool }).letters.length, 40);
  const idle = createRun();
  assert.ok(advance(idle).state === idle);
  const extended = addPool(s, [letter('USD', 123)]);
  const third = run({ ...extended, spawnIn: 0 }, 1);
  assert.equal(third.letters.at(-1).at, 123);
  const fourth = run({ ...third, spawnIn: 0 }, 1);
  assert.deepEqual(summary(fourth).data, { real: 3, sinceMs: 0, untilMs: 123, looped: true, sample: 3 });
});
test('撞龙沿原轨迹散落、计分、最远处重生，双方长龙在无敌期可穿行', () => {
  let s = quiet();
  const owner = s.rivals[0];
  owner.tail = owner.tail.map(p => ({ ...p, x: .46, z: 0 }));
  const old = s.player.tail;
  const r = advance(s);
  const e = r.events.find(e => e.type === 'crash');
  assert.deepEqual([e.victim, e.by, e.letters], [0, 1, 3]);
  s = r.state;
  assert.deepEqual([s.player.crashed, s.rivals[0].banked, s.rivals[0].kills, s.player.crashes], [2, 30, 1, 1]);
  assert.deepEqual(s.scattered.map(p => [p.x, p.z, p.remaining]), old.map(p => [p.x, p.z, 10]));
  assert.equal(summary(s).nemesis, owner.name);
  assert.deepEqual(summary(s).worstCrash, { time: STEP, letters: 3 });
  s = run(s, 119);
  assert.ok(s.player.crashed > 0);
  const revived = advance(s);
  s = revived.state;
  assert.ok(revived.events.some(e => e.type === 'respawn'));
  assert.deepEqual([s.player.tail.length, s.player.invulnerable, s.player.crashed], [3, 1.5, 0]);
  assert.ok(s.player.trail.every(p => distance2(p, s.player) <= 2.5 ** 2));
  assert.ok(s.player.tail.every(p => p.x < s.player.x && p.z === s.player.z));
  const clearance = p => Math.min(...s.rivals.map(c => distance2(c, p)));
  almost(clearance(s.player), Math.max(...STARTS.map(([x, z]) => clearance({ x, z }))));
  const enemy = s.rivals[0];
  enemy.tail = enemy.tail.map(p => ({ ...p, x: s.player.x + .46, z: s.player.z }));
  s.player.tail = s.player.tail.map(p => ({ ...p, x: enemy.x + .46, z: enemy.z }));
  assert.ok(!advance(s).events.some(e => e.type === 'crash'));
});
test('车头相撞只弹开眩晕，自己的长龙可穿过，碰墙保留切向位移', () => {
  let s = quiet();
  Object.assign(s.rivals[0], { x: 1, z: 0, heading: Math.PI });
  const r = advance(s, forward);
  assert.ok(r.events.some(e => e.type === 'bump'));
  assert.deepEqual([r.state.player.stun, r.state.rivals[0].stun, r.state.player.crashes], [.25, .25, 0]);
  s = quiet();
  s.player.tail = s.player.tail.map(p => ({ ...p, x: .46, z: 0 }));
  assert.equal(run(s, 1).player.crashes, 0);
  Object.assign(s.player, { x: 35.54, heading: Math.PI / 4, speed: 6.8 });
  const c = run(s, 1, { steer: { x: 1, z: 1 }, drift: true }).player;
  assert.ok(c.z > 0 && c.x <= 35.54 && c.speed < 6.8 && !c.crashes);
});
test('满条三秒，耗尽后每十五帧烧末封、禁捡与回充', () => {
  let s = quiet();
  s.rivals = [];
  const input = { dash: true };
  const events = [];
  s = run(s, 7, input, events);
  almost(s.player.speed, 6.8 * 1.65);
  assert.equal(events.filter(e => e.type === 'boostStart').length, 1);
  // 在测试直道中段重新定位，避开邮筒和墙。
  const lane = state => ({ ...state, player: { ...state.player, x: 0, z: -5 } });
  s = run(lane(s), 173, input);
  almost(s.player.boost, 0);
  assert.equal(s.player.tail.length, 3);
  s = run(lane(s), 14, input);
  assert.equal(s.player.tail.length, 3);
  s = run(s, 1, input, events);
  const burnt = s.scattered.at(-1);
  assert.ok(events.some(e => e.type === 'burn'));
  assert.equal(burnt.remaining, 6);
  const camp = { ...s, player: { ...s.player, x: burnt.x, z: burnt.z, speed: 0 } };
  assert.equal(run(camp, 47).player.tail.length, 2);
  assert.equal(run(camp, 48).player.tail.length, 3);
  s = run(lane(s), 30, input);
  assert.equal(s.player.tail.length, 0);
  assert.equal(run(s, 1, input).player.boosting, false);
  s = run(s, 30);
  almost(s.player.boost, 0);
  almost(run(s, 240).player.boost, 1);
});
test('漂移三档、释放倍率和时长、撞击清零', () => {
  for (const [frames, tier, duration, refund] of [[30, 1, .5, .2], [66, 2, .9, .35], [108, 3, 1.4, .5]]) {
    let s = quiet();
    s.rivals = [];
    Object.assign(s.player, { speed: 6.8, boost: .05 });
    const turn = s => ({ steer: { x: -Math.sin(s.player.heading), z: Math.cos(s.player.heading) }, drift: true });
    const events = [];
    s = run(s, frames, turn, events);
    assert.equal(s.player.drift.tier, tier);
    assert.equal(events.filter(e => e.type === 'driftTier').length, tier);
    const previous = s.player.boost;
    s = run(s, 1, forward, events);
    assert.ok(events.some(e => e.type === 'driftRelease'));
    almost(s.player.driftBoostLeft, duration - STEP);
    assert.ok(s.player.boost >= Math.min(1, previous + refund) - 1e-8);
    s = run(s, Math.round(duration / STEP) - 1, forward);
    almost(s.player.speed, 1.5 * 6.8);
    almost(s.player.driftBoostLeft, 0);
  }
  const s = quiet();
  Object.assign(s.player, { drift: { tier: 3, seconds: 1.9 }, speed: 6.8 });
  Object.assign(s.rivals[0], { x: 1, z: 0, heading: Math.PI });
  const c = run(s, 1, { steer: { x: 0, z: 1 }, drift: true }).player;
  assert.equal(c.drift.tier, 0);
});
test('按封数换车，金信一次五封，最长八十，地面金信六秒消失', () => {
  for (const [n, v] of [[9, 0], [10, 1], [24, 1], [25, 2], [44, 2], [45, 3], [85, 3]]) {
    const c = stock(quiet(), n - 3).player;
    assert.deepEqual([c.vehicle, c.longest, c.tail.length], [v, Math.min(n, 80), Math.min(n, 80)]);
  }
  const r = advance(quiet(), { arrivals: [{ ...letter(), live: true }] });
  const g = r.events.find(e => e.type === 'gold');
  Object.assign(r.state.player, { x: g.x, z: g.z });
  assert.equal(run(r.state, 1).player.tail.length, 8);
  r.state.player.x = 0;
  r.state.player.z = 0;
  assert.ok(!run(r.state, 360).letters.some(l => l.id === g.id));
});
test('光圈内每秒二十五封，跨档补分，离圈、吸空分别结单', () => {
  let s = stock(quiet(), 39);
  const box = MAILBOXES[s.hotBox];
  Object.assign(s.player, { x: box.x, z: box.z });
  const events = [];
  s = run(s, 60, {}, events);
  assert.deepEqual([s.player.delivering.count, s.player.banked], [25, 25 * 10 * 2 * 2]);
  const away = run({ ...s, player: { ...s.player, x: 0, z: 0 } }, 1, {}, events);
  assert.equal(away.player.delivering, null);
  assert.equal(events.at(-1).type, 'deliver');
  assert.equal(away.player.tail.length, 17);
  s = run(s, 41, {}, events);
  assert.equal(s.player.delivering, null);
  assert.equal(s.player.banked, 2520);
  assert.deepEqual(summary(s).biggest, { count: 42, score: 2520 });
  assert.deepEqual([...new Set(events.filter(e => e.type === 'vacuum').map(e => e.multiplier))], [1, 1.5, 2, 3]);
});
test('热门轮换及预告、两次查岗、真实爆单、冲刺双倍出信与存分', () => {
  let s = stock(quiet(), 5);
  const events = [];
  s = run(atSecond(s, 25), 1, {}, events);
  assert.ok(events.some(e => e.type === 'hot' && e.preview));
  const next = s.nextHotBox;
  s = run(atSecond(s, 30), 1, {}, events);
  assert.equal(s.hotBox, next);
  s.player.banked = 0;
  for (const c of s.rivals) c.banked = 1;
  s = run(atSecond(s, 60), 1, {}, events);
  assert.equal(s.player.tail.length, 4);
  assert.equal(s.scattered.length, 4);
  assert.ok(s.burst && events.some(e => e.type === 'burst'));
  const cursor = s.cursor;
  s = run(s, 719);
  assert.ok(s.letters.length > 0);
  assert.ok(s.letters.every(l => l.at === 1 && l.bag === 'EUR'));
  assert.equal(s.cursor, cursor);
  s = run(s, 1);
  assert.equal(s.burst, null);
  s = run(atSecond(s, 120), 1, {}, events);
  assert.equal(events.filter(e => e.type === 'audit').length, 2);
  s = run(atSecond(s, 160), 1, {}, events);
  assert.ok(s.rush && events.some(e => e.type === 'rush'));
  const b = MAILBOXES[(s.hotBox + 1) % 5];
  Object.assign(s.player, { x: b.x, z: b.z });
  const before = s.player.banked;
  s = run(s, 3);
  assert.equal(s.player.banked - before, 15);
  const count = state => run(state, 60).nextId - state.nextId;
  const base = { ...quiet(), spawnIn: createRun().spawnIn };
  assert.equal(count({ ...base, spawnIn: base.spawnIn / 2, rush: true }), 2 * count(base));
});
test('每个名次的称号、星数、差分与复盘，只用已存分排名', () => {
  for (let place = 1; place <= 8; place++) {
    const s = quiet();
    s.player.banked = 85 - place * 10;
    s.rivals.forEach((c, i) => c.banked = 70 - i * 10);
    const r = advance(atSecond(s, 180));
    const report = summary(r.state);
    assert.equal(report.place, place);
    assert.equal(report.nearMiss, 5);
    assert.equal(report.neighbor, s.rivals[Math.max(0, place - 2)].name);
    assert.equal(report.title, place === 1 ? 'chainLegend' : place <= 3 ? 'goldCourier' : place <= 5 ? 'rider' : 'intern');
    assert.equal(report.stars, place === 1 ? 3 : place <= 3 ? 1 : 0);
    assert.ok(report.recap.key && report.recap.params && r.events.some(e => e.type === 'over'));
    assert.deepEqual([report.kills, report.crashes, report.longest, report.nemesis, report.worstCrash], [0, 0, 3, null, null]);
    assert.ok(advance(r.state).state === r.state);
  }
  const s = quiet();
  s.player.crashes = 1;
  assert.deepEqual([summary(s).title, summary(s).stars], ['postalKing', 2]);
});
test('固定种子同输入逐步一致，下一步不写回上一帧', () => {
  let a = createRun({ pool, seed: 715 }), b = createRun({ pool, seed: 715 });
  for (let i = 0; i < 10800; i++) {
    const input = {
      steer: { x: Math.cos(i / 15), z: .3 }, boost: i % 30 < 10, drift: i % 70 < 40,
      arrivals: i === 60 ? [{ ...letter('SGD', 600), live: true }] : []
    };
    const original = i < 180 || i % 300 === 0 ? structuredClone(a) : null;
    const l = advance(a, input), r = advance(b, input);
    if (original) assert.deepEqual(a, original);
    assert.deepEqual(l, r);
    a = l.state;
    b = r.state;
  }
});

// 比较两车到交点的时间。提前量过大时猎物能绕开，过小时会迎头相撞。
function interception(s, destination) {
  const car = s.player;
  if (!destination || car.speed < 3) return;
  const speed = VEHICLES[car.vehicle].speed * 1.65;
  const r = VEHICLES[car.vehicle].radius;
  let cut, best = 0;
  for (const prey of s.rivals) {
    if (prey.crashed || prey.invulnerable || prey.tail.length < 10 || prey.speed < 3 || distance2(car, prey) > 144) continue;
    for (const eta of [.4, .6, .8, 1]) {
      const cross = { x: prey.x + eta * prey.vx, z: prey.z + eta * prey.vz };
      const dx = cross.x - car.x, dz = cross.z - car.z, reach = Math.hypot(dx, dz);
      if (reach < .5) continue;
      const nx = dx / reach, nz = dz / reach;
      if (Math.abs(nx * prey.vz - nz * prey.vx) < prey.speed * .55) continue;
      const point = { x: cross.x + nx * 2, z: cross.z + nz * 2 };
      if (!street(point.x, point.z, r) || waypoint(car, point, r + .3) !== point) continue;
      const turn = Math.acos(Math.min(1, Math.max(-1, nx * Math.cos(car.heading) + nz * Math.sin(car.heading))));
      const arrival = turn / VEHICLES[car.vehicle].turn + reach / speed;
      const margin = eta - arrival;
      if (margin < .12 || margin > .4) continue;
      const detour = reach + 2 + Math.sqrt(distance2(point, destination)) - Math.sqrt(distance2(car, destination));
      if (detour > 5) continue;
      const value = prey.tail.length * (prey.id === s.ranking[0] ? 1.5 : 1) / (1 + detour + turn);
      if (value > best) {
        best = value;
        cut = { id: prey.id, point, until: s.tick + Math.ceil((arrival + 2 / speed) * 60) };
      }
    }
  }
  return cut;
}

// 三种机器人共享取送、绕楼及避龙路线；普通车开启动力控制，进攻车多一次截路判断。
function robot(s, strategy, route) {
  const car = s.player, active = strategy !== 'passive';
  if (car.crashed) { route.post = route.cut = null; return {}; }
  if (s.tick % 6 && route.command) return route.command;
  if (!car.tail.length) route.post = null;
  if (car.tail.length >= (active ? 20 : 10) && !route.post) {
    route.post = MAILBOXES.reduce((a, b) => {
      const cost = p => distance2(p, car) * (p === MAILBOXES[s.hotBox] ? .36 : 1);
      return cost(b) < cost(a) ? b : a;
    });
  }
  let target = route.post, cutting = false;
  if (!target) {
    let best = 0;
    for (const l of [...s.letters, ...s.scattered]) {
      const value = (l.gold ? 5 : 1) / (1 + distance2(car, l));
      if (value > best) { best = value; target = l; }
    }
  }
  // 截路后折回吃掉被截长龙的散信，完成这一次横切再恢复取送路线。
  if (strategy === 'attack' && s.tick < route.lootUntil && !car.delivering) {
    const pieces = s.scattered.filter(l => l.owner === route.victim && l.dropped === route.crashTick && distance2(car, l) < 81);
    if (pieces.length) target = pieces.reduce((a, b) => distance2(car, a) < distance2(car, b) ? a : b);
  } else if (strategy === 'attack' && !car.delivering && car.tail.length >= 4) {
    if (!route.cut || s.tick >= route.cut.until || s.rivals[route.cut.id - 1].crashed || distance2(car, route.cut.point) < 1)
      route.cut = interception(s, target);
    if (route.cut) {
      target = route.cut.point;
      cutting = true;
    }
  }
  if (!target) return route.command = {};
  const parking = target === route.post && distance2(car, target) < 2;
  const p = waypoint(car, target, VEHICLES[car.vehicle].radius + .35);
  const angle = Math.atan2(p.z - car.z, p.x - car.x);
  let safest = angle, best = -Infinity;
  const nearby = [];
  for (const c of s.rivals) {
    if (c.crashed || c.invulnerable) continue;
    if (distance2(c, car) < 110) {
      nearby.push(c);
      if (!cutting || c.id !== route.cut.id)
        nearby.push({ x: c.x + .24 * c.vx, z: c.z + .24 * c.vz }, { x: c.x + .5 * c.vx, z: c.z + .5 * c.vz });
    }
    for (const l of c.tail) if (distance2(l, car) < 64) nearby.push(l);
  }
  if (parking && !nearby.some(l => distance2(l, car) < 6)) return route.command = {};
  let clearance = 0;
  for (const offset of [0, .4, -.4, .85, -.85, 1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI]) {
    const nx = Math.cos(angle + offset), nz = Math.sin(angle + offset);
    let clear = 6;
    for (const l of nearby) {
      const dx = l.x - car.x, dz = l.z - car.z;
      const along = dx * nx + dz * nz;
      if (along > -.15 && Math.abs(dx * nz - dz * nx) < 1.4) clear = Math.min(clear, Math.max(0, along));
    }
    if (!street(car.x + 3 * nx, car.z + 3 * nz, .65)) clear = Math.min(1, clear);
    const score = clear - .7 * Math.abs(offset) - .25 * (1 - Math.cos(angle + offset - car.heading));
    if (score > best) { best = score; safest = angle + offset; clearance = clear; }
  }
  const turn = Math.acos(Math.min(1, Math.cos(safest - car.heading)));
  return route.command = {
    steer: { x: Math.cos(safest), z: Math.sin(safest) },
    boost: active && (cutting || car.boost > .1) && turn < .55 && clearance > 3, drift: active && turn > .3
  };
}
const median = v => {
  const a = [...v].sort((a, b) => a - b);
  return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2;
};
test('三种驾驶策略、20 个固定种子的完整对抗校准', t => {
  const metrics = {};
  let total = 0, tail = 0, large = 0, targets = 0, maxTargets = 0, recoveries = 0, candidates = 0;
  let minLeads = Infinity, leads = 0, minLarge = Infinity;
  for (const strategy of ['passive', 'normal', 'attack']) {
    const places = [], crashes = [], kills = [];
    for (let seed = 1; seed <= 20; seed++) {
      let s = createRun({ pool, seed }), changes = 0, spills = 0;
      const route = {}, fallen = new Set();
      for (let tick = 0; tick < 10800; tick++) {
        const r = advance(s, robot(s, strategy, route));
        s = r.state;
        let chasing = 0;
        for (const c of s.rivals) if (c.target === 0) chasing++;
        maxTargets = Math.max(maxTargets, chasing);
        for (const e of r.events) {
          if (e.type === 'crash') {
            total++;
            if (strategy === 'attack' && e.by === 0 && route.cut?.id === e.victim) {
              route.victim = e.victim;
              route.crashTick = s.tick;
              route.lootUntil = s.tick + 120;
            }
            if (e.by !== e.victim && e.cause === 'tail') tail++;
            if (e.letters >= 20) { fallen.add(e.victim); spills++; }
          }
          if (e.type === 'targeted' && e.target === 0) targets++;
          if (e.type === 'lead') changes++;
        }
      }
      assert.ok(s.over && s.time === 180);
      places.push(summary(s).place);
      crashes.push(s.player.crashes);
      kills.push(s.player.kills);
      candidates += fallen.size;
      for (const id of fallen) if (s.ranking.indexOf(id) < 3) recoveries++;
      minLeads = Math.min(minLeads, changes);
      minLarge = Math.min(minLarge, spills);
      leads += changes;
      large += spills;
    }
    const sum = places.reduce((a, b) => a + b, 0);
    metrics[strategy] = {
      medianKills: median(kills), medianPlace: median(places), meanPlace: sum / 20, medianCrashes: median(crashes),
      top3: places.filter(p => p <= 3).length / 20, first: places.filter(p => p === 1).length / 20
    };
    t.diagnostic(strategy + ' ' + JSON.stringify(metrics[strategy]));
  }
  t.diagnostic(JSON.stringify({
    total, perMinute: total / 180, tailShare: tail / total, large, largePerGame: large / 60,
    minLarge, tail, targets, targetsPerMinute: targets / 180, maxTargets, leads, minLeads, recoveries, candidates, comeback: recoveries / candidates
  }));
  assert.ok(total / 180 >= 6 && total / 180 <= 14 && tail / total >= .7, '全场翻车与撞龙占比');
  assert.ok(minLarge >= 2, '每局至少两次大龙翻车');
  assert.ok(targets / 180 >= 3 && maxTargets <= 2, '截路频率与上限');
  assert.ok(minLeads >= 3, '每局至少三次领先易主');
  assert.ok(recoveries / candidates >= .1, '大龙翻车后仍进前三');
  for (const m of Object.values(metrics)) assert.ok(m.medianCrashes >= 1 && m.medianCrashes <= 5);
  const { passive: p, normal: n, attack: a } = metrics;
  assert.ok(p.medianPlace >= 4 && p.medianPlace <= 7);
  assert.ok(a.top3 >= .45 && a.first >= .15 && a.first <= .45);
  assert.ok(a.meanPlace < n.meanPlace && n.meanPlace < p.meanPlace);
  assert.ok(a.medianPlace < n.medianPlace && n.medianPlace < p.medianPlace);
});

test('第三辆截路车必须改选目标，持续截路不重复预警', () => {
  let s = stock(quiet(), 17);
  for (const [i, c] of s.rivals.entries()) {
    Object.assign(c, { x: 4 + i * 2, z: -8, heading: -Math.PI / 2, decisionIn: 0 });
    c.cargo = c.cargo.concat(c.cargo);
    c.tail = c.tail.concat(c.tail);
    c.traits = { ...c.traits, deliverAt: 80, aggression: 1, huntRange: 30, minPrey: 15, blunder: 1 };
  }
  const r = advance(s);
  assert.equal(r.state.rivals.filter(c => c.target === 0).length, 2);
  assert.equal(r.events.filter(e => e.type === 'targeted').length, 2);
  assert.ok(!advance(r.state).events.some(e => e.type === 'targeted'));
});
test('吸信中断后从第一封重新计数，普通信原币种和金额档均不改变计分', () => {
  let s = stock(quiet(), 25);
  Object.assign(s.player, { x: MAILBOXES[(s.hotBox + 1) % 5].x, z: MAILBOXES[(s.hotBox + 1) % 5].z });
  s = run(s, 24);
  assert.equal(s.player.delivering.count, 10);
  const score = s.player.banked;
  Object.assign(s.player, { x: 0, z: 0 });
  s = run(s, 1);
  Object.assign(s.player, { x: MAILBOXES[(s.hotBox + 1) % 5].x, z: MAILBOXES[(s.hotBox + 1) % 5].z });
  s = run(s, 3);
  assert.equal(s.player.delivering.count, 1);
  assert.equal(s.player.banked - score, 10);
  assert.equal(goal(s).count, s.player.tail.length);
});
test('爆单固定街口，只回放该币种原样本，结束后从普通队列原位置续播', () => {
  let s = createRun({ pool });
  s.rivals = [];
  s.player.crashed = 20;
  s = run(atSecond(s, 60), 1);
  const { point, bag } = s.burst, cursor = s.cursor;
  const original = new Set(pool.filter(l => l.bag === bag).map(l => l.at));
  for (let i = 0; i < 719; i++) {
    const last = s.nextId;
    s = run(s, 1);
    for (const l of s.letters) if (l.id > last) {
      assert.ok(original.has(l.at) && l.bag === bag && distance2(l, point) <= 8);
    }
  }
  assert.equal(s.cursor, cursor);
  s = run({ ...s, spawnIn: 0 }, 1);
  assert.equal(s.burst, null);
  assert.equal(s.letters.at(-1).at, pool[cursor].at);
});
test('碰到他车后半车身会翻车，未捡的整条散信恰好十秒到期', () => {
  let s = quiet();
  Object.assign(s.rivals[0], { x: .8, z: 0 });
  const r = advance(s);
  assert.ok(r.events.some(e => e.type === 'crash' && e.victim === 0 && e.cause === 'body'));
  s = { ...r.state, rivals: [], player: { ...r.state.player, crashed: 20 } };
  s = run(s, 599);
  assert.equal(s.scattered.length, 3);
  assert.equal(run(s, 1).scattered.length, 0);
});
test('八辆满载车同一步推进 640 格，记录整步耗时', t => {
  const s = createRun({ pool });
  for (const c of [s.player, ...s.rivals]) {
    c.cargo = Array.from({ length: 80 }, (_, i) => ({ id: 1000 + c.id * 80 + i, bag: 'EUR', gold: false }));
    updateTail(c);
    c.speed = VEHICLES[c.vehicle].speed;
  }
  // 固定起点采样，避免撞车、卸货后负载下降。包含每辆 AI 做决策的帧。
  const timings = [];
  for (let i = 0; i < 500; i++) {
    const start = performance.now();
    const r = advance(s, forward);
    timings.push(performance.now() - start);
    assert.equal(r.state.tick, 1);
  }
  timings.sort((a, b) => a - b);
  t.diagnostic('8 × 80 规则整步 ' + JSON.stringify({ medianMs: timings[250], p95Ms: timings[474] }));
});

test('避让实际延迟按帧生效，能避则优先于送信；夜猫子会捡三十米内散件', () => {
  const s = quiet();
  const car = s.rivals[0], other = s.rivals[1];
  Object.assign(car, {
    x: 0, z: 0, speed: 6.8, heading: 0, decisionIn: 0,
    traits: { ...car.traits, reactLag: .09, blunder: 0, deliverAt: 3 }
  });
  Object.assign(other, { x: 2.5, z: .2 });
  const cars = [car, other];
  for (s.tick = 0; s.tick < 6; s.tick++) {
    pilot(s, car, cars, []);
    assert.equal(car.mode, 'deliver');
  }
  pilot(s, car, cars, []);
  assert.equal(car.mode, 'avoid');
  const owl = s.rivals.find(c => c.name === 'nightOwl');
  Object.assign(owl, { x: 0, z: 0, decisionIn: 0 });
  s.scattered = Array.from({ length: 10 }, (_, i) => ({ x: 20 + i / 10, z: 0 }));
  const command = pilot(s, owl, [owl], []);
  assert.equal(owl.mode, 'scavenge');
  assert.ok(command.boost);
});
test('零封禁用付费加速，满载时金信只补到八十，烧落信可被其他车立即拾取', () => {
  let s = quiet();
  s.player.cargo = [];
  updateTail(s.player);
  assert.ok(!run(s, 1, { boost: true }).player.boosting);
  s = stock(s, 78);
  s.letters = [{ ...letter(), id: 900, gold: true, x: s.player.x, z: s.player.z, remaining: 6 }];
  s = run(s, 1);
  assert.equal(s.player.tail.length, 80);
  s = quiet();
  s.player.boost = 0;
  s.player.burnTime = .25 - STEP;
  s = run(s, 1, { boost: true });
  const dropped = s.scattered[0];
  s.player.crashed = 20;
  Object.assign(s.rivals[0], { x: dropped.x, z: dropped.z });
  const r = advance(s);
  assert.ok(r.events.some(e => e.type === 'pickup' && e.id === 1 && e.letterId === dropped.id));
  assert.equal(r.state.scattered.length, 0);
});
test('车头对撞的眩晕期间仍会撞上第三辆车的长龙', () => {
  let s = quiet();
  Object.assign(s.rivals[0], { x: 1, z: 0, heading: Math.PI });
  s = run(s, 1);
  assert.equal(s.player.stun, .25);
  const third = s.rivals[1];
  third.tail = third.tail.map(p => ({ ...p, x: s.player.x - .46, z: s.player.z }));
  const r = advance(s);
  assert.ok(r.events.some(e => e.type === 'crash' && e.victim === 0 && e.by === third.id));
});

test('开局信件在街面散开，同一街口的信封留出间距', () => {
  const { letters } = createRun({ seed: 1, pool });
  for (const [i, letter] of letters.entries()) {
    assert.ok(street(letter.x, letter.z, .7));
    assert.ok(letters.slice(0, i).every(other => distance2(letter, other) >= .9 ** 2));
  }
  // 开局按八个街口轮流发信，同一街口的最远两封可以铺开整段街面。
  const groups = STARTS.map((_, index) => letters.filter((_, i) => i % STARTS.length === index));
  for (const axis of ['x', 'z']) {
    const spans = groups.map(group => {
      const values = group.map(p => p[axis]);
      return Math.max(...values) - Math.min(...values);
    });
    assert.ok(Math.max(...spans) > 4.5 && Math.max(...spans) <= 7.5);
  }
});
