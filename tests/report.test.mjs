// 战报统计与绘制测试：假球员坐标、真实引擎流程，不访问网络。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as reports from '../src/match/report.js';
import * as card from '../src/ui/report-card.js';
import { createMatch } from '../src/match/engine.js';
import { bus } from '../src/bus.js';
import { ZERO, FULLTIME_PAUSE } from '../src/config.js';
import { seat } from '../src/match/rules.js';
import { DICT } from '../src/i18n.js';
import { shortA } from '../src/ui/format.js';

const A = n => '0x' + n.toString(16).padStart(40, '0');
const event = (n, extra = {}) => ({ id: `tx:${n}`, from: A(1), to: A(3), amount: 1, amountRaw: 1000000n, block: n, hash: '0x' + n.toString(16).padStart(63, '0') + '0', ...extra });
const fresh = () => ({ match: 1, startedAt: 1000, firstBlock: null, lastBlock: null, score: [0, 0], passes: [0, 0], steals: 0, shots: 0, seen: 0, volume: 0, biggest: 0, goals: [], touches: new Map(), links: new Map() });
const build = s => reports.buildReport(s, { net: 'testnet', endedAt: 2000 });
function harness() {
  const m = createMatch(() => ({ x: 0, z: 0 }), { net: 'testnet' });
  let now = 100;
  const tick = (dt = 0.05) => { now += dt * 1000; m.update(dt, now); };
  tick(0);
  const play = ev => { m.queue.push(ev); for (let i = 0; i < 400; i++) { tick(); if (!m.queue.length && !m.anim && m.S.phase === 'play') return; } assert.fail('动作未结束'); };
  return { m, tick, play, now: () => now };
}

test('零上场快照字段严格、可序列化且不引用状态', () => {
  const s = fresh(), r = build(s);
  assert.deepEqual(Object.keys(r).sort(), 'v match net startedAt endedAt firstBlock lastBlock score passes possession steals shots seen volume biggest goals star slots links'.split(' ').sort());
  assert.deepEqual(r.possession, [50, 50]); assert.equal(r.star, null);
  assert.equal(r.firstBlock, null); assert.equal(r.lastBlock, null); assert.deepEqual(r.goals, []);
  assert.equal(r.slots.length, 22); assert.ok(r.slots.every(x => x.count === 0));
  assert.deepEqual(structuredClone(r), r); assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
  r.score[0] = 9; assert.equal(s.score[0], 0);
});

test('最活跃地址按次数、金额、地址排序；号位合并同位置地址触球', () => {
  const s = fresh();
  s.touches = new Map([[A(3), { team: 0, idx: 1, count: 3, amount: 10 }], [A(1), { team: 0, idx: 1, count: 3, amount: 10 }], [A(2), { team: 1, idx: 0, count: 3, amount: 11 }]]);
  assert.equal(build(s).star.addr, A(2));
  s.touches.get(A(2)).amount = 10; assert.equal(build(s).star.addr, A(1));
  s.touches.get(A(3)).count++; assert.equal(build(s).star.addr, A(3));
  assert.equal(build(s).slots.find(x => x.team === 0 && x.idx === 1).count, 7);
});

test('进球按分钟排序限 8 个、只保留设计字段；连线按次数降序限 40 条', () => {
  const s = fresh(); s.score = [2, 1];
  s.goals = [3, 1, 2].map((minute, i) => ({ minute, team: i === 2 ? 1 : 0, idx: 0, addr: A(1), amount: 10, hash: '0x0', id: 'ignored', amountRaw: 10n }));
  const r = build(s); assert.deepEqual(r.score, [2, 1]); assert.deepEqual(r.goals.map(x => x.minute), [1, 2, 3]);
  assert.deepEqual(Object.keys(r.goals[0]).sort(), ['minute', 'team', 'idx', 'addr', 'amount', 'hash'].sort());
  s.goals.push(...Array.from({ length: 10 }, (_, i) => ({ ...s.goals[0], minute: 4 + i })));
  for (let i = 0; i < 50; i++) s.links.set(`0:${Math.floor(i / 11)}>1:${i % 11}`, i + 1);
  const many = build(s); assert.equal(many.goals.length, 8); assert.equal(many.links.length, 40);
  assert.deepEqual(many.links[0], { from: [0, 4], to: [1, 5], count: 50 });
  assert.equal(many.links.at(-1).count, 11); assert.doesNotThrow(() => JSON.stringify(many));
});

test('控球率与 HUD 同算法：先四舍五入青队，橙队用补数', () => {
  for (const passes of [[0, 0], [1, 2], [1, 7], [5, 3], [99, 1]]) {
    const s = fresh(); s.passes = passes;
    const total = passes[0] + passes[1], w = total ? Math.round(passes[0] / total * 100) : 50;
    assert.deepEqual(build(s).possession, [w, 100 - w]);
  }
});

test('引擎只统计上场、零地址不触球、方向为出脚到接球、墙钟时间和 reset 清空', () => {
  const { m, play, tick } = harness(), wall = Date.now();
  assert.ok(Math.abs(m.S.startedAt - wall) < 1000);
  play(event(9, { from: ZERO })); play(event(4, { to: A(2) })); play(event(7, { to: ZERO }));
  play(event(8, { from: A(1).toUpperCase(), to: A(1) }));
  const r = build(m.S); assert.equal(r.seen, 4); assert.equal(r.firstBlock, 4); assert.equal(r.lastBlock, 9);
  assert.equal(m.S.touches.has(ZERO), false); assert.equal(m.S.touches.get(A(1)).count, 4);
  assert.equal(r.slots.reduce((sum, x) => sum + x.count, 0), 6);
  const f = seat(A(1)), to = seat(A(2));
  assert.ok(r.links.some(x => x.from[0] === f.team && x.to[0] === to.team)); assert.equal(r.links.length, 2);
  const previous = structuredClone(r);
  m.endMatch(); tick(); tick(FULLTIME_PAUSE + 0.1);
  const reset = build(m.S); assert.equal(reset.match, 2); assert.equal(reset.seen, 0);
  assert.deepEqual(reset.score, [0, 0]); assert.deepEqual(reset.goals, []); assert.deepEqual(reset.links, []);
  assert.equal(reset.star, null); assert.equal(reset.firstBlock, null); assert.equal(reset.lastBlock, null);
  assert.equal(m.hist.size, 0); assert.equal(m.S.minute, 0); assert.equal(m.S.lastKickoff, null);
  assert.deepEqual(r, previous);
});

test('真实进球流程、终场事件及哨后进球更新同场快照，不修改旧快照', () => {
  const { m, play, tick } = harness(), full = [], updates = [];
  const off = [bus.on('fulltime', e => full.push(e)), bus.on('report:update', e => updates.push(e))];
  try {
    for (let i = 0; i < 12; i++) play(event(i));
    play(event(12, { amount: 2 })); play(event(13, { amount: 3 }));
    play(event(14, { from: A(2), amount: 4 }));
    assert.deepEqual(m.S.score, [2, 1]);
    m.queue.push(event(15, { amount: 5 })); tick(0);
    assert.equal(m.anim.kind, 'shot'); m.endMatch(); tick(0);
    assert.equal(full.length, 1); assert.deepEqual(full[0].report.score, [2, 1]);
    assert.equal(full[0].report.goals.length, 3); assert.equal(full[0].report.net, 'testnet');
    for (let i = 0; i < 100 && m.anim; i++) tick();
    assert.equal(updates.length, 1); assert.equal(updates[0].match, full[0].match);
    assert.deepEqual(updates[0].score, [3, 1]); assert.equal(updates[0].goals.length, 4);
    assert.equal(updates[0].endedAt, full[0].report.endedAt); assert.deepEqual(full[0].report.score, [2, 1]);
    assert.deepEqual(JSON.parse(JSON.stringify(updates[0])), structuredClone(updates[0]));
    assert.equal(m.S.phase, 'fulltime');
  } finally { off.forEach(f => f()); }
});

test('未开始 update 时 endMatch 仍在下一帧走真实终场', () => {
  const m = createMatch(() => ({ x: 0, z: 0 })); m.endMatch(); m.update(0, 1234);
  assert.equal(m.S.phase, 'fulltime'); assert.equal(m.S.minute, 90);
});

test('文字截断含极窄区域、中文和长串；布局镜像且节点不越界', () => {
  const measure = s => [...s].length * 10;
  for (const text of ['', '短文本', 'Long text '.repeat(100), '😀中文'.repeat(100)]) for (const width of [0, 5, 10, 30, 200]) {
    const fitted = card.fitText(measure, text, width);
    assert.ok(measure(fitted) <= width); if (measure(text) > width && width >= 10) assert.ok(fitted.endsWith('…'));
  }
  const r = build(fresh()), layout = card.reportLayout(r), p = layout.pitch;
  assert.equal(layout.width, 1200); assert.equal(layout.height, 675); assert.equal(layout.slots.length, 22);
  for (let i = 0; i < 11; i++) {
    const a = layout.slots[i], b = layout.slots[i + 11];
    assert.ok(a.x < p.x + p.width / 2); assert.equal(a.x + b.x, 2 * p.x + p.width);
    assert.equal(a.y + b.y, 2 * p.y + p.height);
  }
  for (const n of layout.slots) { assert.ok(n.x - n.r >= p.x && n.x + n.r <= p.x + p.width); assert.ok(n.y - n.r >= p.y && n.y + n.r <= p.y + p.height); }
});

test('绘图中英内容完整、仅缩写地址、页脚去查询参数和锚点、1200×675', () => {
  const s = fresh(); s.goals = [{ minute: 12, team: 0, idx: 1, addr: A(1), amount: 10, hash: '0x0' }];
  s.touches.set(A(1), { team: 0, idx: 1, count: 2, amount: 10 });
  for (const lang of ['en', 'zh']) {
    const texts = [], context = new Proxy({ measureText: text => ({ width: [...text].length * 7 }), fillText: text => texts.push(text) }, { get: (obj, key) => obj[key] ?? (() => {}) });
    const canvas = { getContext: () => context };
    const t = (key, vars = {}) => DICT[lang][key].replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
    card.drawReport(canvas, build(s), { t, lang, url: 'https://example.com/match?addr=secret#test' });
    assert.equal(canvas.width, 1200); assert.equal(canvas.height, 675);
    assert.ok(texts.includes('https://example.com/match')); assert.ok(texts.includes(DICT[lang].rpDisclaimer));
    assert.ok(texts.some(x => x.includes(shortA(A(1))))); assert.ok(texts.every(x => !x.includes(A(1)) && !x.includes('secret')));
    assert.ok(texts.some(x => x.includes(DICT[lang].rpFullTime)));
  }
});

test('1b 旧时序可丢预热：忙碌动作期间满队列追加射门，历史不足导致判为传球', () => {
  const { m, tick } = harness();
  m.queue.push(event(100, { from: ZERO })); tick();
  const warmup = Array.from({ length: 12 }, (_, i) => event(i));
  bus.emit('picked', warmup);
  for (let i = 0; i < 4; i++) tick(); // 旧测试固定等 200ms，当前动作还没落地。
  const shot = event(200, { amount: 9e9 }); bus.emit('picked', [shot]);
  assert.equal(m.queue.length, 12); assert.equal(m.queue.includes(warmup[0]), false);
  for (let i = 0; i < 400 && (m.anim || m.queue.length); i++) tick();
  assert.equal(shot.kind, 'pass'); assert.deepEqual(m.S.score, [0, 0]); assert.equal(m.S.lastKickoff, null);
});

test('最大触球点的半径仍在球场内，绘图不修改快照', () => {
  const s = fresh();
  for (const team of [0, 1]) for (let idx = 0; idx < 11; idx++) s.touches.set(`${team}:${idx}`, { team, idx, count: 100, amount: 1 });
  const report = build(s), before = structuredClone(report), { pitch: p, slots } = card.reportLayout(report);
  for (const n of slots) assert.ok(n.x - n.r >= p.x && n.x + n.r <= p.x + p.width && n.y - n.r >= p.y && n.y + n.r <= p.y + p.height);
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    const a = slots[i], b = slots[j]; assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r);
  }
  assert.deepEqual(report, before);
});

test('战报右侧图例的中英队名均使用对应队色', () => {
  for (const lang of ['en', 'zh']) {
    const legend = [];
    const context = new Proxy({ measureText: text => ({ width: String(text).length * 7 }), fillText(text, x, y) { if (y === 580) legend.push([text, this.fillStyle]); } }, { get: (o, key) => o[key] ?? (() => {}) });
    card.drawReport({ getContext: () => context }, build(fresh()), { t: key => DICT[lang][key], lang, url: 'https://example.com/' });
    assert.deepEqual(legend, [[DICT[lang].team0, '#2fb7a8'], [DICT[lang].team1, '#f08a24']]);
  }
});
