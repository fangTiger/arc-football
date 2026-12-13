import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, createRun, addPool, advance, goal, summary, WORLD, MAILBOXES, VEHICLES, PERKS, TITLES } from '../src/minigames/sorter/rules.js';
import { waypoint } from '../src/minigames/sorter/world.js';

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

test('开局第一封到五种对应邮筒各需约 5～8 秒车程', () => {
  for (const b of MAILBOXES) {
    const s = createRun({ pool: [letter(b.bag)] });
    const first = s.letters[0];
    let p = first, length = 0;
    for (let i = 0; i < 12 && p !== b; i++) {
      const next = waypoint(p, b, VEHICLES[0].radius + .4);
      length += dist(p, next);
      p = next;
    }
    assert.ok(p === b && Math.abs(first.x) <= 23 && Math.abs(first.z) <= 15);
    const seconds = (length - b.radius) / VEHICLES[0].speed;
    assert.ok(seconds >= 5 && seconds <= 8, b.bag + ' ' + seconds);
    assert.equal(s.clock, 45);
    assert.equal(s.rivals.length, 2);
  }
});

test('同色整批结算、拆单与续时上限', () => {
  const s = load(emptyStreet(), [...copies(6, 'GBP'), ...copies(2, 'USD')]);
  const { state, delivery } = post(s, 'GBP');
  assert.equal(state.score, 180);
  assert.ok(Math.abs(delivery.seconds - 9.6) < 1e-8);
  assert.deepEqual(goal(state), { kind: 'deliver', bag: 'USD', count: 2, next: { need: 1, multiplier: 2 } });
  const bulk = post(load(emptyStreet(), copies(10)));
  const pair = post(load(emptyStreet(), copies(2)));
  assert.deepEqual([bulk.delivery.seconds, bulk.state.score, pair.delivery.seconds * 5, pair.state.score * 5], [15, 500, 6, 100]);
  assert.equal(post({ ...s, clock: 59 }, 'GBP').state.clock, 60);
  const four = load(emptyStreet(), copies(4));
  assert.deepEqual(goal(four).next, { need: 2, multiplier: 3 });
  assert.equal(goal(load(emptyStreet(), copies(10))).next, null);
});

test('金信、末班车、大包裹和总倍数封顶', () => {
  let s = load(emptyStreet(), [{ ...letter(), live: true }]);
  let d = post({ ...s, clock: 9 });
  assert.equal(d.state.score, 45);
  assert.equal(d.delivery.seconds, 3.6);
  s = load(emptyStreet(), [letter('EUR', 2, 'large')]);
  assert.equal(s.player.tail.length, 3);
  assert.equal(post(s).state.score, 240);
  const drive = { steer: { x: 1, z: 0 } };
  const slow = ticks(s, 55, drive).player.speed;
  const fast = ticks(emptyStreet(), 55, drive).player.speed;
  assert.ok(Math.abs(slow / fast - .85) < .001);
  const parcels = Array.from({ length: 4 }, () => ({ ...letter('EUR', 2, 'large'), live: true }));
  d = post({ ...load(emptyStreet(), parcels), clock: 9 });
  assert.equal(d.state.score, 12 * 10 * 10);
  assert.equal(d.delivery.seconds, 15);
});

test('散落从碰撞格截断，保留加成、自撞、灰化及再次拾取', () => {
  let s = load(emptyStreet(), copies(7));
  s = ticks(s, 155, { steer: { x: 1, z: 0 } });
  assert.equal(s.player.tail.length, 7);
  const crossing = s.player.tail[3];
  const self = advance({ ...s, player: { ...s.player, x: crossing.x, z: crossing.z } });
  assert.equal(self.state.player.tail.length, 7);
  assert.ok(!self.events.some(e => e.type === 'scatter'));
  function hit(index, keep) {
    const target = s.player.tail[index];
    const rival = { ...createRun().rivals[0], x: target.x, z: target.z, decisionIn: 10 };
    return advance({ ...s, perks: { ...s.perks, keep }, rivals: [rival] });
  }
  const cut = hit(4, 0);
  assert.equal(cut.state.player.tail.length, 4);
  assert.equal(cut.state.scattered.length, 3);
  for (const level of [1, 2, 3]) assert.equal(hit(0, level).state.player.tail.length, level);
  const clear = { ...cut.state, rivals: [], player: { ...cut.state.player, x: -30, z: 0 } };
  const gray = ticks(clear, 180);
  assert.equal(gray.scattered[0].gray, 1);
  const faded = gray.scattered[0];
  const reclaimed = step({ ...gray, player: { ...gray.player, x: faded.x, z: faded.z } });
  const cargo = reclaimed.player.cargo.find(l => l.id === faded.id);
  assert.ok(cargo && !cargo.gray, '捡回车尾的旧信应恢复币种色');
  assert.equal(ticks(gray, 180).scattered.length, 0);
  const rival = { ...cut.state.rivals[0], x: clear.scattered[1].x, z: clear.scattered[1].z };
  assert.ok(step({ ...clear, rivals: [rival] }).rivals[0].tail.length > 0);
});

test('升班奖励、车型、门限级、穿门和过期', () => {
  const s = emptyStreet();
  const shiftAt = (tick, shift, perks = s.perks) => advance({ ...s, tick, shift, clock: 30, perks, rivals: createRun().rivals });
  const second = shiftAt(2699, 1);
  const next = second.state;
  assert.deepEqual([next.shift, next.rivals.length, next.player.vehicle, next.clockRate], [2, 3, 1, 1.06]);
  assert.ok(Math.abs(next.clock - (35 - STEP)) < 1e-6);
  assert.ok(second.events.some(e => e.type === 'shift'));
  assert.equal(new Set(next.gates.map(g => g.perk)).size, 3);
  assert.equal(ticks(next, 480).gates.length, 0);
  const perks = Object.fromEntries(Object.keys(PERKS).map(k => [k, k === 'tail' ? 0 : 3]));
  const sole = shiftAt(2699, 1, perks).state;
  assert.deepEqual(sole.gates.map(g => g.perk), ['tail']);
  const gate = sole.gates[0];
  const selected = advance({ ...sole, player: { ...sole.player, x: gate.x, z: gate.z } });
  assert.equal(selected.state.player.capacity, 30);
  assert.equal(selected.state.gates.length, 0);
  assert.ok(selected.events.some(e => e.type === 'perk'));
  assert.equal(shiftAt(6299, 2).state.shift, 3);
});

test('爆单只循环最多币种的真实样本，结束后续接普通回放', () => {
  const samples = [letter('SGD', 8), letter('USD', 11), letter('SGD', 14)];
  let s = createRun({ pool: samples });
  s = step({ ...s, rivals: [], letters: [], tick: 6299, shift: 2, clock: 59 });
  assert.equal(s.rush.bag, 'SGD');
  const cursor = s.cursor;
  const seen = [];
  for (let i = 0; i < 900; i++) {
    seen.push(...s.letters);
    s = step({ ...s, letters: [] });
  }
  assert.ok(seen.length >= 59);
  assert.deepEqual(new Set(seen.map(l => l.at)), new Set([8, 14]));
  assert.equal(s.rush, null);
  assert.equal(s.cursor, cursor);
  assert.ok(summary(s).data.looped);
});

test('空池等待、实时金信寿命和独立数据统计、归零作废', () => {
  const idle = ticks(createRun(), 600);
  assert.deepEqual([idle.tick, idle.clock, goal(idle).kind], [0, 45, 'pickup']);
  const mail = { ...letter('GBP', 17), live: true };
  const result = advance(idle, { arrivals: [mail] });
  assert.ok(result.events.some(e => e.type === 'gold'));
  assert.equal(result.state.letters[0].gold, true);
  assert.ok(dist(result.state.player, result.state.letters[0]) <= 10, '附近可直达的实时信优先');
  assert.equal(ticks({ ...result.state, rivals: [] }, 360).letters.length, 0);
  const added = addPool(idle, [letter('USD', 9)]);
  assert.equal(step(added).letters[0].bag, 'USD');
  assert.equal(idle.pool.length, 0);
  const loaded = load(emptyStreet(), copies(7));
  const last = advance({ ...loaded, clock: 10 });
  assert.ok(last.events.some(e => e.type === 'lastBus'));
  const end = advance({ ...last.state, clock: STEP / 2 });
  assert.ok(end.events.some(e => e.type === 'over'));
  const report = summary(end.state);
  assert.equal(report.voided, 7);
  assert.equal(end.state.over, true);
  assert.deepEqual(report.data, { real: 1, sinceMs: 1, untilMs: 1, looped: false, sample: 1 });
  for (const k of ['score','title','titleIndex','stars','survived','shift','biggest','delivered','toNextTitle','toBest','recap']) assert.ok(k in report);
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

test('磁吸范围、容量、冲刺冷却和续时使用所选等级', () => {
  for (const level of [0, 1, 2, 3]) {
    let s = emptyStreet();
    s.perks = { ...s.perks, magnet: level, dash: level, time: level };
    const pickup = extra => step({ ...s, letters: [{ ...letter(), id: 6, gold: false,
      remaining: Infinity, x: VEHICLES[0].headRadius + 1.25 + level * .8 + extra, z: 0 }] }).player.tail.length;
    assert.equal(pickup(-.001), 1);
    assert.equal(pickup(.001), 0);
    const d = advance(s, { dash: true });
    assert.ok(d.events.some(e => e.type === 'dash'));
    assert.ok(Math.abs(d.state.player.cooldown + STEP - 1.2 * (1 - [0,.2,.35,.5][level])) < 1e-8);
    assert.equal(ticks(d.state, 23).player.dashLeft, 0);
    assert.equal(post(load(s, copies(1))).delivery.seconds, .6 * (1 + level * .2));
    assert.equal(post(load(s, copies(10))).delivery.seconds, 15);
  }
  const full = load(emptyStreet(), [...copies(23), letter('USD', 9, 'large')]);
  assert.equal(full.player.tail.length, 23);
  assert.equal(full.letters.length, 1);
});

test('抢单车决策找信、追玩家车尾和优先送满八格的主色', () => {
  const s = emptyStreet();
  const rival = { ...createRun().rivals[0], x: 8, z: 0 };
  const source = { ...letter(), id: 3, x: 5, z: 5, remaining: Infinity };
  const addRival = (run, car) => ({ ...run, letters: [source], rivals: [car] });
  const seek = step(addRival(s, rival)).rivals[0];
  assert.equal(seek.mode, 'seek');
  assert.ok(dist(seek.aim, source) < .5);
  const loaded = load(s, copies(9));
  assert.equal(step(addRival(loaded, rival)).rivals[0].mode, 'chase');
  const stocked = { ...rival, cargo: loaded.player.cargo, tail: loaded.player.tail };
  const delivery = step(addRival(s, stocked)).rivals[0];
  assert.equal(delivery.mode, 'deliver');
  assert.ok(dist(delivery.aim, waypoint(stocked, box('EUR'), VEHICLES[0].radius + .35)) < .5);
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

test('爆单在满街时也按四分之一秒上新，轮换旧普通信并保留金信', () => {
  let s = createRun({ pool });
  assert.equal(s.letters.length, 30);
  s = step({ ...s, shift: 2, tick: 6299 }, { arrivals: [{ ...letter('GBP'), live: true }] });
  const firstId = s.nextId;
  const goldId = s.letters.find(l => l.gold).id;
  s = ticks(s, 15);
  assert.equal(s.nextId, firstId + 1);
  assert.ok(s.letters.some(l => l.id === goldId));
  assert.ok(s.letters.filter(l => !l.gold).length <= 30);
});

test('冲刺遇到街区和外墙会停在路面上，松开方向后滑行至停', () => {
  const s = emptyStreet();
  let run = { ...s, player: { ...s.player, x: 15, z: -14 } };
  const radius = VEHICLES[0].radius;
  for (let i = 0; i < 90; i++) {
    run = step(run, { steer: { x: 99, z: 0 }, dash: i === 0 });
    assert.ok(run.player.x <= 17 - radius);
  }
  run = { ...s, player: { ...s.player, x: 34, z: 0 } };
  run = ticks(run, 60, { steer: { x: 1, z: 0 }, dash: true });
  assert.ok(run.player.x <= WORLD.width / 2 - radius);
  const fast = ticks(s, 25, { steer: { x: 1, z: 0 } });
  const coast = step(fast, { steer: null });
  assert.ok(coast.player.x > fast.player.x && coast.player.speed < fast.player.speed);
  assert.equal(ticks(coast, 60).player.speed, 0);
});

test('末班车告警一次，升班流速、抢单车和车型各自封顶', () => {
  const s = emptyStreet();
  const near = advance({ ...s, clock: 10 });
  assert.deepEqual(near.events.map(e => e.type), ['lastBus']);
  assert.equal(advance(near.state).events.some(e => e.type === 'lastBus'), false);
  assert.equal(post(load(near.state, copies(5))).state.lastBus, false);
  let run = s;
  for (let shift = 1; shift <= 18; shift++) {
    run = step({ ...run, tick: 2699 + (shift - 1) * 3600, clock: 58,
      rivals: shift === 1 ? createRun().rivals : run.rivals });
    assert.equal(run.rivals.length, Math.min(5, shift + 2));
    assert.equal(run.clockRate, Math.min(1.8, 1 + .06 * shift));
    assert.ok([run.player, ...run.rivals].every(c => c.vehicle === Math.min(3, shift)));
    assert.equal(run.clock, 60);
  }
});

test('新上场信件与所有车辆和已有信件保持净距，金信与回放分别计数', () => {
  const initial = createRun({ seed: 11, pool });
  for (const l of initial.letters) {
    for (const car of [initial.player, ...initial.rivals]) assert.ok(dist(l, car) >= 4);
    for (const other of initial.letters) if (l !== other) assert.ok(dist(l, other) >= 2);
  }
  const live = { ...letter('EUR', 1234), live: true };
  const state = step(initial, { arrivals: [live] });
  assert.deepEqual(summary(state).data, { real: initial.letters.length + 1,
    sinceMs: 0, untilMs: live.at, looped: false, sample: pool.length });
});

test('玩家能冲刺撞断抢单车，散落包裹保留原重量', () => {
  const s = emptyStreet();
  const loaded = ticks(load(s, [letter(), letter('GBP', 3, 'large'), letter('USD')]), 140, { steer: { x: 1, z: 0 } });
  const target = loaded.player.tail[2];
  const rival = { ...loaded.player, id: 1, vx: 0, vz: 0, speed: 0, decisionIn: 10 };
  const hit = advance({ ...s, rivals: [rival], player: { ...s.player, x: target.x, z: target.z } }, { dash: true });
  assert.ok(hit.events.some(e => e.type === 'scatter' && e.attacker === 0 && e.id === 1));
  assert.deepEqual(hit.state.scattered.map(l => l.tier), ['large', 'small']);
  assert.equal(hit.state.rivals[0].tail.length, 1);
});

test('归零时同一步进圈的待投信作废，结算后输入不再生效', () => {
  const loaded = load(emptyStreet(), copies(7));
  const b = box('EUR');
  const end = advance({ ...loaded, clock: STEP / 2, player: { ...loaded.player, x: b.x, z: b.z } });
  assert.ok(end.state.over);
  assert.deepEqual([end.state.score, end.state.voided], [0, 7]);
  const again = advance(end.state, { arrivals: [{ ...letter(), live: true }], dash: true });
  assert.ok(again.state === end.state);
  assert.deepEqual(again.events, []);
});

test('三档包裹加成逐封封顶，称号分界、最高分差额与最大订单可直接结算', () => {
  for (const level of [0, 1, 2, 3]) {
    const s = emptyStreet();
    s.perks = { ...s.perks, parcel: level };
    const result = post(load(s, [letter('EUR', 12, 'large')]));
    const expected = 30 * Math.min(10, 2 * (4 + level));
    assert.equal(result.state.score, expected);
    const report = summary({ ...result.state, best: 600 });
    assert.deepEqual(report.biggest, { count: 3, score: expected });
    assert.equal(report.delivered, 3);
    assert.equal(report.toBest, 600 - expected);
    assert.equal(report.recap.key, 'biggest');
  }
  for (const [i, title] of TITLES.entries()) {
    const report = summary({ ...emptyStreet(), score: title.score });
    assert.equal(report.titleIndex, i);
    assert.equal(report.title, title.key);
    assert.ok(report.stars >= 1 && report.stars <= 3);
    assert.equal(report.toNextTitle, i < 4 ? TITLES[i + 1].score - title.score : 0);
  }
});

test('贴街区边界升班时，新车型能从墙边驶离', () => {
  const s = emptyStreet();
  const player = { ...s.player, x: -5 + VEHICLES[0].radius, z: 0 };
  const up = step({ ...s, player, tick: 2699 });
  assert.ok(up.player.x >= -5 + VEHICLES[1].radius);
  const free = ticks(up, 20, { steer: { x: 1, z: 0 } });
  assert.ok(free.player.x > up.player.x + .5);
});

test('金信挂上或被撞散后仍共用从首次上场起的六秒期限', () => {
  const live = { ...letter('SGD'), live: true };
  let s = step(emptyStreet(), { arrivals: [live] });
  s = ticks(s, 350);
  const mail = s.letters.find(l => l.gold);
  s = step({ ...s, player: { ...s.player, x: mail.x, z: mail.z } });
  assert.equal(s.player.tail.length, 1);
  assert.equal(ticks(s, 9).player.tail.length, 0);

  const p = s.player.tail[0];
  const rival = { ...createRun().rivals[0], x: p.x, z: p.z, decisionIn: 5 };
  const cut = step({ ...s, rivals: [rival] });
  assert.equal(cut.scattered.length, 1);
  assert.ok(cut.scattered[0].remaining < .2);
  const cleared = ticks({ ...cut, rivals: [], player: { ...s.player, cargo: [], tail: [], x: 32, z: 0 } }, 8);
  assert.equal(cleared.scattered.length, 0);
});

const nearest = (car, items) => items.reduce((best, p) => !best || dist(p, car) < dist(best, car) ? p : best, null);
function simulate(seed, threshold, { seconds = 1200, inspect, arrivals } = {}) {
  let s = createRun({ seed, pool }), destination, aim;
  let focus;
  inspect?.(s);
  while (!s.over && s.tick < seconds / STEP) {
    const car = s.player;
    if (s.tick % 6 === 0 || !aim) {
      const g = goal(s);
      if (destination && !car.tail.some(c => c.bag === destination.bag)) {
        destination = null;
        focus = null;
      }
      if (!destination && g.count >= threshold) destination = box(g.bag);
      const letters = [...s.letters, ...s.scattered].filter(l => l.tier !== 'large' || car.tail.length <= car.capacity - 3);
      // 新手就近捡，普通骑手补车上主色，高手先选有望凑成整单的街口。
      if (threshold === 2) focus = null;
      else if (threshold === 5) focus = g.bag;
      else if (!focus || !letters.some(l => l.bag === focus)) {
        // 优先开往有货可攒的街口，选定币种后捡最近一封。
        let best = -Infinity;
        for (const b of MAILBOXES) {
          const stock = letters.filter(l => l.bag === b.bag);
          const first = nearest(car, stock);
          if (!first) continue;
          const held = car.tail.filter(c => c.bag === b.bag).length;
          const count = held + stock.reduce((n, l) => n + (l.tier === 'large' ? 3 : 1), 0);
          const value = Math.min(threshold, count) - dist(car, first) / 25;
          if (value > best) { focus = b.bag; best = value; }
        }
      }
      const same = letters.filter(l => l.bag === focus);
      const target = destination ?? nearest(car, same.length ? same : letters);
      aim = target && waypoint(car, target, VEHICLES[car.vehicle].radius + .4);
    }
    s = step(s, { steer: aim && { x: aim.x - car.x, z: aim.z - car.z }, dash: !!aim, arrivals: arrivals?.(s.tick) });
    inspect?.(s);
  }
  return summary(s);
}
const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
test('五种固定种子的三档攒单驾驶策略', t => {
  const medians = [];
  const titles = [];
  for (const threshold of [2, 5, 10]) {
    const reports = [1, 2, 3, 4, 5].map(seed => simulate(seed, threshold));
    const values = ['survived', 'shift', 'score'].map(k => median(reports.map(r => r[k])));
    const rows = reports.map(r => [Number(r.survived.toFixed(2)), r.shift, r.score]);
    t.diagnostic(`攒 ${threshold} 封 [秒,班,分] ${JSON.stringify(rows)} 中位 ${JSON.stringify(values)}`);
    titles.push(median(reports.map(r => r.titleIndex + 1)));
    medians.push(values);
  }
  const [a, b, c] = medians.map(([seconds]) => seconds);
  assert.ok(a < b && b < c, '中位存活随攒单门槛递增');
  assert.ok(b >= 150 && b <= 420, '五封策略中位存活 2.5～7 分钟');
  assert.ok(c >= 300, '十封策略中位存活至少 5 分钟');
  assert.ok(titles[1] >= 2 && titles[1] <= 3 && titles[2] >= 3 && titles[2] <= 4);
  assert.equal(TITLES.length, 5);
});

test('机器人行驶三分钟，沿街信件和滑动散件全程避开五个投递圈并保持三米间距', t => {
  const seen = new Set(), dropped = new Set();
  let gold = false, rush = false, minMargin = Infinity, minGap = Infinity;
  const report = simulate(1, 10, {
    seconds: 180,
    arrivals: tick => tick % 720 === 0 ? [{ ...letter('GBP', tick), live: true }] : [],
    inspect(s) {
      const street = [...s.letters, ...s.scattered];
      if (!s.tick) {
        assert.equal(street.length, 30);
        const quadrants = [0, 0, 0, 0];
        for (const l of street) quadrants[(l.x >= 0 ? 2 : 0) + (l.z >= 0 ? 1 : 0)]++;
        assert.ok(quadrants.every(n => n >= 3), '开局四片街区都应有信件');
      }
      for (const [i, mail] of street.entries()) {
        seen.add(mail.id);
        gold ||= mail.gold;
        for (const b of MAILBOXES) {
          const margin = dist(mail, b) - b.radius;
          minMargin = Math.min(minMargin, margin);
          assert.ok(margin >= 2.5, `第 ${s.tick} 步，信 ${mail.id} 离 ${b.bag} 邮筒过近`);
        }
        for (let j = 0; j < i; j++) {
          const gap = dist(mail, street[j]);
          minGap = Math.min(minGap, gap);
          assert.ok(gap >= 3, `第 ${s.tick} 步，信 ${mail.id} 与 ${street[j].id} 间距不足三米`);
        }
      }
      rush ||= Boolean(s.rush);
      for (const l of s.scattered) dropped.add(l.id);
    },
  });
  assert.equal(report.survived, 180);
  assert.ok(gold && rush && dropped.size && seen.size > 100);
  t.diagnostic(`街面信件 ${seen.size} 封，含散落过的 ${dropped.size} 封。最小圈外净距 ${minMargin.toFixed(3)} 米，信间距 ${minGap.toFixed(3)} 米`);
});
