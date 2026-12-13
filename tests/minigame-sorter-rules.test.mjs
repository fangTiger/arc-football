import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, createRun, addPool, advance, goal, summary, MAILBOXES, VEHICLES, PERKS } from '../src/minigames/sorter/rules.js';
import { fitToStreet, waypoint } from '../src/minigames/sorter/world.js';
import { pilot } from '../src/minigames/sorter/ai.js';
import { updateTail, tonnage } from '../src/minigames/sorter/vehicles.js';

const letter = (bag = 'EUR', at = 1, tier = 'small') => ({ bag, at, tier, kind: 'out', category: 'pos', live: false });
const pool = Array.from({ length: 120 }, (_, i) => {
  const p = i * 37 % 120;
  return letter(p < 42 ? 'EUR' : p < 78 ? 'USD' : p < 96 ? 'GBP' : p < 108 ? 'SGD' : 'other', i, i % 13 === 0 ? 'large' : 'small');
});
const box = bag => MAILBOXES.find(b => b.bag === bag);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const step = (s, input) => advance(s, input).state;
function ticks(s, n, input) {
  for (let i = 0; i < n; i++) s = step(s, input);
  return s;
}
function emptyStreet() {
  return { ...createRun({ pool: [letter()] }), letters: [], rivals: [], spawnIn: Infinity };
}
function load(s, items, where = s.player) {
  // 通过正常车头拾取建立长龙及轨迹，不直接构造长龙格。
  s = { ...s, player: { ...s.player, x: where.x, z: where.z }, letters: items.map((item, i) => ({
    ...item, x: where.x, z: where.z, gold: !!item.live, id: 1000 + i, remaining: Infinity,
  })) };
  return step(s);
}
const copies = (n, bag = 'EUR') => Array.from({ length: n }, () => letter(bag));
function post(s, bag = 'EUR') {
  const b = box(bag);
  const result = advance({ ...s, player: { ...s.player, x: b.x, z: b.z } });
  return { ...result, delivery: result.events.find(e => e.type === 'deliver') };
}

test('开局六车同场，五班长度与依次淘汰后剩余车数正确', () => {
  let s = createRun({ pool });
  assert.equal(s.rivals.length, 5);
  assert.deepEqual([s.player, ...s.rivals].map(c => c.name), ['player', 'grinder', 'hunter', 'camper', 'racer', 'uncle']);
  for (const c of [s.player, ...s.rivals]) {
    for (const key of ['traits', 'vehicle', 'heading', 'speed', 'dashLeft', 'cooldown', 'stun', 'eliminated', 'eliminatedAt',
      'shiftScore', 'totalScore', 'target', 'mode', 'grudge']) assert.ok(key in c, key);
  }
  assert.deepEqual(s.ranking, [0, 1, 2, 3, 4, 5]);
  for (const [i, length] of [45, 40, 40, 40, 45].entries()) {
    assert.equal(s.shiftLength, length);
    const end = advance({ ...s, shiftLeft: STEP });
    assert.equal(end.events.find(e => e.type === 'eliminate').id, 5 - i);
    assert.equal(end.state.ranking.length, 5 - i);
    s = end.state;
  }
  assert.equal(s.result, 'champion');
});

test('逐步确定且不写回输入，30/60 帧累积推进得到同一结果', () => {
  const initial = () => createRun({ seed: 715, pool });
  const inputAt = i => ({
    steer: { x: Math.cos(i / 25), z: .3 }, dash: i % 90 === 0,
    arrivals: i === 60 ? [{ ...letter('SGD', 600), live: true }] : [],
  });
  let a = initial(), b = initial();
  for (let i = 0; i < 180; i++) {
    const input = inputAt(i);
    const previous = structuredClone(a);
    const left = advance(a, input), right = advance(b, input);
    assert.deepEqual(a, previous);
    assert.deepEqual(left, right);
    a = left.state;
    b = right.state;
  }
  function render(fps) {
    let s = initial(), bank = 0;
    for (let i = 0; i < fps * 3; i++) {
      bank += 1 / fps;
      while (bank >= STEP) { s = step(s, inputAt(s.tick)); bank -= STEP; }
    }
    return s;
  }
  assert.deepEqual(render(30), render(60));
});

test('冲刺横跨同一封信时，后一个子步才接触的低编号车也优先', () => {
  const s = emptyStreet();
  const mail = { ...letter(), id: 55, gold: false, remaining: Infinity, x: VEHICLES[0].headRadius + 1.25 + .15, z: 0 };
  const rival = { ...createRun().rivals[0], x: 2.6, z: 0, decisionIn: 10 };
  const r = advance({ ...s, rivals: [rival], letters: [mail] }, { steer: { x: 1, z: 0 }, dash: true });
  assert.equal(r.events.find(e => e.type === 'pickup').id, s.player.id);
});

test('追加回放样本保持顺序，只在实际再次上场时标记重复', () => {
  const s = createRun({ pool: [letter(), letter('GBP', 3)] });
  assert.deepEqual(s.letters.map(l => l.at), [1, 3]);
  assert.equal(summary(s).data.looped, false);
  const extended = addPool(s, [letter('USD', 4)]);
  const third = step({ ...extended, spawnIn: 0 });
  assert.deepEqual(third.letters.map(l => l.at), [1, 3, 4]);
  const fourth = step({ ...third, spawnIn: 0 });
  assert.deepEqual(fourth.letters.map(l => l.at), [1, 3, 4, 1]);
  assert.deepEqual(summary(fourth).data, { real: 3, sinceMs: 1, untilMs: 4, looped: true, sample: 3 });
});

test('导航绕过同一街区的两角，抵达第一角后继续前进', () => {
  const b = { x: 26, z: -14 };
  let p = { x: 14, z: -14 };
  for (let i = 0; i < 4 && dist(p, b) > .01; i++) {
    const next = waypoint(p, b, 1);
    assert.ok(dist(p, next) > .01);
    p = next;
  }
  assert.equal(dist(p, b), 0);
});


function nearest(car, points) {
  return points.reduce((best, p) => !best || dist(p, car) < dist(best, car) ? p : best, null);
}

// 三种驾驶员共用同一套取送路线，仅在遇到各自的对抗条件时改道。
function robot(s, strategy, route) {
  const car = s.player;
  const rivals = s.rivals.filter(c => !c.eliminated);
  const g = goal(s);
  const boxes = MAILBOXES.filter(b => car.cargo.some(l => l.bag === b.bag));
  const stock = [...s.letters, ...s.scattered];
  if (!boxes.includes(route.post)) route.post = null;
  if (!route.post && car.cargo.length >= 5) route.post = box(g.bag);
  let target = route.post ?? nearest(car, stock);
  let dash = false;
  if (strategy === 'evade') {
    const threat = nearest(car, rivals.filter(c => c.target === 0 && dist(c, car) <= 15));
    if (threat) {
      const post = nearest(car, boxes);
      const radius = VEHICLES[car.vehicle].radius;
      const next = post && waypoint(car, post, radius + .4);
      // 邮筒在追兵身后时，冲去交信会直接穿过对方车头。
      const dx = next ? next.x - car.x : 0, dz = next ? next.z - car.z : 0;
      const along = Math.max(0, Math.min(1, ((threat.x - car.x) * dx + (threat.z - car.z) * dz) / (dx * dx + dz * dz || 1)));
      const blocked = along > 0 && dist(threat, { x: car.x + along * dx, z: car.z + along * dz }) <= 2.5;
      route.post = post && !blocked ? post : null;
      target = route.post ?? fitToStreet({ x: 2 * car.x - threat.x, z: 2 * car.z - threat.z }, radius);
      dash = true;
    }
  }
  if (strategy === 'attack') {
    let gain = 0, nearestCut = Infinity;
    for (const rival of rivals) {
      if (rival.tail.length < 4) continue;
      for (const [i, slot] of rival.tail.entries()) {
        const dx = slot.x - car.x, dz = slot.z - car.z, d = Math.hypot(dx, dz);
        if (d > 8 || Math.cos(car.heading) * dx + Math.sin(car.heading) * dz < d * Math.cos(Math.PI / 6)) continue;
        // 同时能切到多格时选可截下最多格的切点，平手取最近。
        const count = rival.tail.length - i;
        if (count > gain || (count === gain && d < nearestCut)) {
          gain = count;
          nearestCut = d;
          target = slot;
          dash = true;
        }
      }
    }
  }
  const p = target && waypoint(car, target, VEHICLES[car.vehicle].radius + .4);
  return { steer: p && { x: p.x - car.x, z: p.z - car.z }, dash };
}

test('三种驾驶策略、20 个固定种子的完整对抗校准', t => {
  const standings = {}, totals = { seconds: 0, targets: 0, maxTargeting: 0, fights: 0, ai: 0, first: 0, shifts: 0, saves: 0 };
  for (const strategy of ['passive', 'evade', 'attack']) {
    const places = [], times = [];
    for (let seed = 1; seed <= 20; seed++) {
      const route = {};
      let s = createRun({ pool, seed }), bottom;
      while (!s.over && s.tick < 210 / STEP) {
        const next = advance(s, robot(s, strategy, route));
        s = next.state;
        const targeting = s.rivals.filter(c => !c.eliminated && c.target === 0).length;
        totals.maxTargeting = Math.max(totals.maxTargeting, targeting);
        assert.ok(targeting <= 2);
        for (const e of next.events) {
          if (e.type === 'targeted' && ['hunt', 'ram', 'ambush'].includes(e.mode)) totals.targets++;
          // 撞车造成的散落属于同一次交战。
          if (e.type === 'bump' || (e.type === 'scatter' && e.cause === 'tail')) {
            totals.fights++;
            if (e.attacker && e.victim) totals.ai++;
          }
          if (e.type === 'bell') bottom = s.ranking.at(-1);
          if (e.type === 'eliminate') {
            totals.shifts++;
            if (e.id !== bottom) totals.saves++;
            if (e.place === 6 && s.rivals.find(c => c.id === e.id)?.name === 'uncle') totals.first++;
          }
        }
      }
      assert.ok(s.over);
      assert.equal(s.tick * STEP, [45, 85, 125, 165, 210][s.shift - 1]);
      places.push(summary(s).place);
      times.push(s.tick * STEP);
      totals.seconds += s.tick * STEP;
    }
    const count = f => places.filter(f).length;
    times.sort((a, b) => a - b);
    standings[strategy] = { survived: count(p => p < 6), early: count(p => p >= 4),
      wins: count(p => p === 1), finals: count(p => p <= 2), median: (times[9] + times[10]) / 2 };
    t.diagnostic(strategy + ' ' + JSON.stringify(standings[strategy]));
  }
  const { passive: p, evade: e, attack: a } = standings;
  const targetRate = 60 * totals.targets / totals.seconds, fightRate = 60 * totals.fights / totals.seconds;
  t.diagnostic(JSON.stringify({ ...totals, targetRate, fightRate, aiShare: totals.ai / totals.fights,
    firstShare: totals.first / 60, saveShare: totals.saves / totals.shifts }));
  assert.ok(p.survived >= 12, '被动首班保级至少 12/20');
  assert.ok(p.early >= 12 && p.wins <= 1, '被动前三班下岗至少 12/20，冠军至多 1/20');
  assert.ok(e.wins >= 2 && e.wins <= 6, '躲避夺冠 2～6/20');
  assert.ok(a.wins >= 6 && a.wins <= 12 && a.finals >= 12, '进攻夺冠 6～12/20，进决赛至少 12/20');
  assert.ok(a.wins > e.wins && e.wins > p.wins, '胜率严格按进攻、躲避、被动递减');
  assert.ok(targetRate >= 3, '每分钟至少三次开始盯玩家');
  assert.ok(fightRate >= 8 && fightRate <= 20, '每分钟全场交战 8～20 次');
  assert.ok(totals.ai / totals.fights >= .4, '交战中 AI 互打至少四成');
  assert.ok(totals.first / 60 >= .4 && totals.first / 60 <= .75, '大叔首班下岗 40%～75%');
  assert.ok(totals.saves / totals.shifts >= .2, '铃响时的末位保级至少占两成班次');
  assert.ok(a.median >= 170 && a.median <= 210, '进攻局长中位数 170～210 秒');
});

function quiet(seed = 1) {
  const s = createRun({ pool: [letter()], seed });
  s.letters = [];
  s.spawnIn = Infinity;
  for (const car of s.rivals) car.decisionIn = Infinity;
  return s;
}
function stockCar(car, count) {
  car.cargo = copies(count).map((l, i) => ({ ...l, id: car.id * 100 + i + 50, remaining: Infinity }));
  updateTail(car);
}

test('积分先于车尾格数，平分再比编号，未投递的货原样跨班', () => {
  const s = quiet();
  for (const c of s.rivals) c.shiftScore = c.totalScore = 10;
  const [short, longer] = s.rivals;
  short.shiftScore = longer.shiftScore = s.player.shiftScore = 0;
  stockCar(s.player, 8);
  stockCar(longer, 2);
  const r = advance({ ...s, shiftLeft: STEP });
  assert.equal(r.events.find(e => e.type === 'eliminate').id, short.id);
  assert.deepEqual(r.state.history, [4]);
  assert.equal(r.state.player.cargo.length, 8);
  assert.equal(r.state.player.totalScore, 0);
  assert.ok(r.state.rivals.every(c => c.shiftScore === 0));
  assert.equal(r.state.rivals.at(-1).totalScore, 10);
  assert.deepEqual(r.state.ranking, [0, 2, 3, 4, 5]);
});

test('下岗整尾散落，八秒后消失，玩家下岗记录距保级线的分差', () => {
  let s = quiet();
  const loser = s.rivals.at(-1);
  stockCar(loser, 5);
  for (const c of [s.player, ...s.rivals.slice(0, -1)]) c.shiftScore = 10;
  s = advance({ ...s, shiftLeft: STEP }).state;
  assert.equal(s.scattered.length, 5);
  assert.ok(s.scattered.every(l => l.remaining === 8));
  assert.deepEqual([s.rivals.at(-1).eliminated, s.rivals.at(-1).eliminatedAt, s.rivals.at(-1).tail.length], [true, STEP, 0]);
  s.rivals = [];
  s = ticks(s, 479);
  assert.equal(s.scattered.length, 5);
  assert.equal(step(s).scattered.length, 0);
  const down = quiet();
  down.rivals.forEach(c => { c.shiftScore = 35; });
  stockCar(down.player, 7);
  const end = advance({ ...down, shiftLeft: STEP });
  assert.deepEqual(end.events.at(-1), { type: 'over', result: 'eliminated' });
  assert.equal(summary(end.state).nearMiss, 35);
  assert.equal(summary(end.state).place, 6);
  assert.equal(step(end.state), end.state);
});

test('最后十秒全车投递乘 1.5，铃响一次，最大订单和绝地保级有据可查', () => {
  const s = quiet();
  Object.assign(s.player, box('EUR'));
  Object.assign(s.rivals[0], box('USD'));
  stockCar(s.player, 3);
  stockCar(s.rivals[0], 1);
  s.rivals[0].cargo[0].bag = 'USD';
  const r = advance({ ...s, shiftLeft: 10 + STEP });
  assert.deepEqual(r.events.filter(e => e.type === 'deliver').map(e => [e.id, e.score, e.multiplier, e.bell]),
    [[0, 90, 3, true], [1, 15, 1.5, true]]);
  assert.equal(r.events.filter(e => e.type === 'bell').length, 1);
  assert.deepEqual(summary(r.state).biggest, { count: 3, score: 90 });
  const last = quiet();
  last.rivals.forEach(c => { c.shiftScore = 1; });
  const risk = step({ ...last, shiftLeft: 10 });
  assert.equal(risk.ranking.at(-1), 0);
  stockCar(risk.player, 1);
  Object.assign(risk.player, box('EUR'));
  const end = advance({ ...risk, shiftLeft: STEP });
  assert.ok(end.events.some(e => e.type === 'clutch'));
  assert.ok(!end.events.some(e => e.type === 'bell'));
});

test('按吨位弹开或击退，连续接触只结算一次，眩晕期间屏蔽方向和冲刺', () => {
  const s = quiet(), rival = s.rivals[0];
  Object.assign(rival, { x: .8, z: 0, speed: 3 });
  s.player.speed = 3;
  stockCar(rival, 2);
  const light = advance(s, { steer: { x: 1, z: 0 } });
  const e = light.events.find(e => e.type === 'bump');
  assert.deepEqual([e.gap, e.stunned, light.state.player.stun], [2, false, 0]);
  assert.ok(light.state.player.vx < 0 && light.state.rivals[0].vx > 0);
  assert.ok(Math.abs(light.state.player.speed - (3 + 24 * STEP) * .3) < 1e-8);
  assert.ok(!advance(light.state).events.some(e => e.type === 'bump'));
  stockCar(s.player, 5);
  const heavy = advance(s);
  const stunned = heavy.state.rivals[0];
  assert.deepEqual([stunned.stun, stunned.speed, stunned.tail.length, heavy.state.player.shiftScore], [.6, 4, 1, 15]);
  assert.equal(heavy.events.find(e => e.type === 'scatter').cause, 'bump');
  stockCar(s.player, 2);
  stockCar(rival, 5);
  const loss = step(s);
  const frozen = ticks(loss, 36, { dash: true, steer: { x: 0, z: 1 } });
  assert.deepEqual([frozen.player.stun, frozen.player.heading, frozen.player.dashLeft, frozen.player.cooldown], [0, loss.player.heading, 0, 0]);
  assert.ok(frozen.player.x < loss.player.x - 2.3);
  assert.ok(advance(frozen, { dash: true }).events.some(e => e.type === 'dash'));
});

test('车头切尾按格计分，复仇和连截在各自时间窗内独立叠加', () => {
  const s = quiet();
  const rival = s.rivals[0];
  stockCar(s.player, 4);
  s.player.tail = s.player.tail.map((p, i) => ({ ...p, x: rival.x + .46 + i * 1.6, z: rival.z }));
  const cut = advance(s);
  assert.deepEqual([cut.state.stats.stolen, cut.state.stats.stolenBy[rival.name], summary(cut.state).nemesis], [1, 1, rival.name]);
  const hit = cut.events.find(e => e.type === 'scatter');
  assert.deepEqual([hit.attacker, hit.victim, hit.cause, hit.count, hit.score], [1, 0, 'tail', 4, 60]);
  assert.ok(cut.state.scattered.every(l => l.remaining === 6));
  function returnCut(after, last) {
    const run = structuredClone(cut.state);
    run.tick += after / STEP - 1;
    const owner = run.rivals[0];
    // 两车已经脱离首次接触，再从相反方向切到第三格。
    run.player.contacts = owner.contacts = 0;
    stockCar(owner, 6);
    owner.tail = owner.tail.map((p, i) => ({ ...p, x: .46 + (i - 2) * 1.6, z: 0 }));
    run.player.lastSteal = (run.tick + 1) * STEP - last;
    run.player.streak = 1;
    return advance(run);
  }
  const counter = returnCut(15, 8);
  assert.equal(counter.state.player.shiftScore, 4 * 15 + 50 + 25);
  assert.ok(counter.events.some(e => e.type === 'revenge') && counter.events.some(e => e.type === 'streak'));
  assert.deepEqual([counter.state.stats.revenges, counter.state.stats.bestStreak, counter.state.stats.steals], [1, 2, 1]);
  assert.equal(returnCut(15 + STEP, 8 + STEP).state.player.shiftScore, 60);
});

test('吨位门只接受玩家，等级每级加三，冲刺再加四', () => {
  const s = quiet();
  assert.deepEqual(PERKS.tonnage, [0, 3, 6, 9]);
  s.perks = Object.fromEntries(Object.keys(PERKS).map(k => [k, k === 'tonnage' ? 0 : 3]));
  let run = advance({ ...s, shiftLeft: STEP }).state;
  for (let level = 1; level <= 3; level++) {
    const gate = run.gates[0];
    assert.equal(gate.perk, 'tonnage');
    Object.assign(run.rivals[0], { x: gate.x, z: gate.z, decisionIn: Infinity });
    run = step(run);
    assert.equal(run.perks.tonnage, level - 1);
    Object.assign(run.player, { x: gate.x, z: gate.z });
    const r = advance(run);
    assert.equal(r.events.find(e => e.type === 'perk').level, level);
    assert.equal(tonnage(r.state.player, r.state.perks), level * 3);
    assert.equal(tonnage({ ...r.state.player, dashLeft: .4 }, r.state.perks), level * 3 + 4);
    assert.equal(tonnage(r.state.rivals[0], r.state.perks), 0);
    run = step({ ...r.state, shiftLeft: STEP });
  }
});

test('第三班爆单独占十二秒，决赛普通回放按 1.3 倍发信', () => {
  const samples = [letter('SGD', 8), letter('USD', 11), letter('SGD', 14)];
  let s = createRun({ pool: samples });
  s = step({ ...s, shiftLeft: STEP });
  assert.equal(s.rush, null);
  const start = advance({ ...s, shiftLeft: STEP });
  s = start.state;
  assert.deepEqual([s.shift, s.rush.bag, s.rush.remaining], [3, 'SGD', 12]);
  assert.ok(start.events.some(e => e.type === 'rush'));
  const seen = new Set(), cursor = s.cursor;
  for (let i = 0; i < 719; i++) {
    s = step({ ...s, letters: [] });
    for (const l of s.letters) seen.add(l.at);
  }
  assert.deepEqual(seen, new Set([8, 14]));
  assert.equal(s.cursor, cursor);
  s = step(s);
  assert.equal(s.rush, null);
  const fourth = step({ ...s, shiftLeft: STEP });
  const fifth = advance({ ...fourth, shiftLeft: STEP });
  assert.equal(fifth.events.find(e => e.type === 'shift').final, true);
  const count = state => {
    const start = { ...state, spawnIn: 0, tick: 0 };
    return ticks(start, 600).nextId - start.nextId;
  };
  assert.ok(Math.abs(count(fifth.state) / count(fourth) - 1.3) < .06);
});

test('各名次结算称号、星级、轨迹、真实数据和复盘字段', () => {
  for (const [history, title, stars] of [
    [[6], 'intern', 0], [[3, 5], 'rider', 0], [[3, 2, 4], 'rider', 0],
    [[4, 2, 3, 3], 'goldCourier', 1], [[3, 3, 2, 2, 2], 'goldCourier', 1],
    [[3, 2, 2, 1, 1], 'postalKing', 2], [[2, 2, 1, 2, 1], 'chainLegend', 3],
  ]) {
    const s = quiet(), place = history.at(-1), result = place === 1 ? 'champion' : 'eliminated';
    const report = summary({ ...s, history, over: true, result, shift: history.length, nearMiss: place === 1 ? null : 30 });
    assert.deepEqual([report.result, report.place, report.title, report.stars, report.history, report.shift, report.score,
      report.nearMiss], [result, place, title, stars, history, history.length, 0, place === 1 ? null : 30]);
    assert.deepEqual([report.steals, report.stolen, report.nemesis, report.revenges, report.bestStreak, report.biggest],
      [0, 0, null, 0, 0, { count: 0, score: 0 }]);
    assert.ok(report.recap.key && report.recap.params);
    assert.deepEqual(report.data, { real: 1, sinceMs: 1, untilMs: 1, looped: false, sample: 1 });
  }
});

test('空池等待真实信，实时金信保持六秒寿命，包裹整件占三格', () => {
  const idle = createRun();
  assert.equal(step(idle), idle);
  const fresh = advance(idle, { arrivals: [{ ...letter('USD', 101), live: true }] });
  assert.equal(fresh.events.find(e => e.type === 'gold').remaining, 6);
  const street = ticks({ ...fresh.state, rivals: [], spawnIn: Infinity }, 350);
  const live = street.letters[0];
  assert.ok(live.gold);
  const held = step({ ...street, player: { ...street.player, x: live.x, z: live.z } });
  assert.equal(held.player.cargo[0].gold, true);
  assert.equal(ticks(held, 9).player.cargo.length, 0);
  assert.deepEqual(summary(held).data, { real: 1, sinceMs: 101, untilMs: 101, looped: false, sample: 0 });
  const loaded = load(emptyStreet(), [letter('EUR', 7, 'large')]);
  assert.equal(loaded.player.tail.length, 3);
  assert.equal(post(loaded).delivery.score, 240);
  for (const [count, multiplier] of [[1, 1], [3, 2], [6, 3], [10, 5]])
    assert.equal(post(load(emptyStreet(), copies(count))).delivery.multiplier, multiplier);
  assert.equal(post(load(emptyStreet(), [{ ...letter(), live: true }])).delivery.score, 30);
});

test('收班优先于交单，交单优先于复仇；升班提高攻击性、精度并缩短冷却', () => {
  const s = quiet();
  const car = s.rivals[1];
  Object.assign(car, { x: 8, z: 0, decisionIn: 0, grudge: { by: 0, until: 15 } });
  stockCar(s.player, 4);
  stockCar(car, car.traits.deliverAt);
  const decide = state => advance(state).state.rivals[1];
  assert.equal(decide(s).mode, 'deliver');
  assert.equal(decide({ ...s, shiftLeft: car.traits.bellRush }).mode, 'bell');
  stockCar(car, 1);
  assert.deepEqual([decide(s).mode, decide(s).target], ['revenge', 0]);
  const next = step({ ...s, shiftLeft: STEP });
  const rival = next.rivals[1];
  assert.equal(rival.traits.aggression, Math.min(.9, car.traits.aggression * 1.15));
  assert.equal(rival.traits.aimError, car.traits.aimError * .85);
  assert.equal(rival.traits.cooldown, car.traits.cooldown * .92);
});

test('第三辆攻击者改选其他车，持续追击只发一次盯人事件', () => {
  const s = quiet();
  stockCar(s.player, 5);
  stockCar(s.rivals[4], 4);
  const events = [], cars = [s.player, ...s.rivals];
  for (const [i, car] of s.rivals.slice(0, 3).entries()) {
    Object.assign(car, { x: 4 + i, z: 0, decisionIn: 0, traits: { ...car.traits, minPrey: 3, huntRange: 30, aggression: 1 } });
    pilot(s, car, cars, events);
    assert.equal(car.target, i === 2 ? 5 : 0);
    car.decisionIn = 0;
    pilot(s, car, cars, events);
  }
  assert.deepEqual(events.filter(e => e.type === 'targeted').map(e => e.id), [1, 2]);
});

test('逃跑、冲撞、埋伏、捡散件和优先取金信各自瞄准对应路点', () => {
  const s = quiet();
  const [grinder, hunter, camper, racer] = s.rivals;
  const cars = [s.player, ...s.rivals];
  const decide = car => {
    car.decisionIn = 0;
    return pilot(s, car, cars, []);
  };
  Object.assign(grinder, { x: 0, z: 0 });
  Object.assign(hunter, { x: 2, z: 0, mode: 'hunt', target: grinder.id });
  stockCar(grinder, 5);
  assert.equal(decide(grinder).dash, true);
  assert.equal(grinder.mode, 'flee');
  Object.assign(racer, { x: 4, z: 0 });
  stockCar(racer, 4);
  assert.equal(decide(racer).dash, true);
  assert.deepEqual([racer.mode, racer.target], ['ram', 0]);
  const post = box('EUR');
  Object.assign(s.player, { x: post.x + 10, z: post.z });
  stockCar(s.player, 5);
  Object.assign(camper, { x: post.x, z: post.z, traits: { ...camper.traits, aggression: 0 } });
  decide(camper);
  assert.deepEqual([camper.mode, camper.target], ['ambush', 0]);
  const scout = s.rivals.at(-1);
  s.scattered = [{ ...letter(), x: scout.x + 1, z: scout.z }];
  decide(scout);
  assert.equal(scout.mode, 'scavenge');
  s.scattered = [];
  s.letters = [ { ...letter(), x: scout.x + 2, z: scout.z }, { ...letter(), x: scout.x + 3, z: scout.z, gold: true } ];
  decide(scout);
  assert.equal(scout.mode, 'collect');
  assert.equal(scout.aim.x, scout.x + 3);
});

test('两车分离后再次接触可以重新结算', () => {
  let s = quiet();
  Object.assign(s.rivals[0], { x: .9, z: 0 });
  const first = advance(s);
  assert.equal(first.events.filter(e => e.type === 'bump').length, 1);
  s = first.state;
  assert.ok(!advance(s).events.some(e => e.type === 'bump'));
  s = step({ ...s, player: { ...s.player, x: 12, z: 0 } });
  const again = advance({ ...s, player: { ...s.player, x: 0, z: 0 } });
  assert.equal(again.events.filter(e => e.type === 'bump').length, 1);
});

test('目标接口指向主色邮筒，同批只交该色并保留下一档提示', () => {
  const s = load(emptyStreet(), [...copies(3, 'GBP'), ...copies(2, 'USD')]);
  assert.deepEqual(goal(s), { kind: 'deliver', bag: 'GBP', count: 3, next: { need: 3, multiplier: 3 } });
  const delivered = post(s, 'GBP');
  assert.deepEqual(goal(delivered.state), { kind: 'deliver', bag: 'USD', count: 2, next: { need: 1, multiplier: 2 } });
  assert.equal(delivered.state.score, 60);
});

test('下岗金信的散件留满八秒，金色奖励保持原到期时间', () => {
  const s = quiet(), loser = s.rivals.at(-1);
  for (const c of [s.player, ...s.rivals.slice(0, -1)]) c.shiftScore = 10;
  stockCar(loser, 1);
  Object.assign(loser.cargo[0], { gold: true, remaining: .5 });
  const sale = step({ ...s, shiftLeft: STEP });
  const [mail] = sale.scattered;
  assert.equal(mail.remaining, 8);
  assert.ok(mail.gold);
  const street = { ...sale, rivals: [] };
  const picked = step({ ...street, player: { ...street.player, x: mail.x, z: mail.z } });
  assert.ok(picked.player.cargo[0].gold && picked.player.cargo[0].remaining <= .5);
  assert.equal(ticks(picked, 30).player.cargo.length, 0);
  const faded = ticks(street, 30);
  assert.equal(faded.scattered[0].gold, false);
  assert.equal(ticks(faded, 450).scattered.length, 0);
});
