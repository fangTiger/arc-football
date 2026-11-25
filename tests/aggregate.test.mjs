// 图谱聚合纯函数测试，不依赖 DOM 或布局库。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as graph from '../src/graph/aggregate.js';
import { ZERO } from '../src/config.js';
import { seat, roleOf } from '../src/match/rules.js';

const A = (i) => '0x' + i.toString(16).padStart(40, '0');
const C = A(1), same = A(3), other = A(2);
const ev = (idx, from, to, amount = 1) => ({ id: `交易:${idx}`, hash: '同一交易', idx, block: 100, from, to, amount, amountRaw: BigInt(Math.round(amount * 1e6)) });
const edge = (g, from, to, kind) => g.edges.find((e) => e.source === from && e.target === to && (!kind || e.kind === kind));

test('同队两笔合并传球、跨队抢断，保留方向和同交易多条事件', () => {
  const input = [ev(0, C, same, 2), ev(1, C, same, 3), ev(2, C, other, 4), ev(3, same, C, 5), ev(4, A(9), A(8))];
  const before = structuredClone(input);
  const g = graph.aggregate(input, C.toUpperCase().replace('0X', '0x'));
  assert.equal(g.nodes.length, 3); assert.equal(g.edges.length, 3);
  assert.equal(edge(g, C, same).kind, 'pass'); assert.equal(edge(g, C, same).count, 2); assert.equal(edge(g, C, same).amount, 5);
  assert.equal(edge(g, C, other).kind, 'steal'); assert.equal(edge(g, same, C).amount, 5);
  const n = g.nodes.find((n) => n.id === same);
  assert.equal(n.team, seat(same).team); assert.equal(n.idx, seat(same).idx); assert.equal(n.role, roleOf(n.idx));
  assert.deepEqual(n.sent, { count: 1, amount: 5 }); assert.deepEqual(n.received, { count: 2, amount: 5 });
  assert.deepEqual(input, before);
});

test('零地址只有一个场外节点，铸造和销毁分开，自己转给自己计一条边', () => {
  const g = graph.aggregate([ev(0, ZERO, C, 2), ev(1, C, ZERO, 3), ev(2, C, C, 4)], C);
  assert.equal(g.nodes.length, 2);
  const outside = g.nodes.find((n) => n.id === ZERO);
  assert.equal(outside.team, null); assert.equal(outside.idx, null); assert.equal(outside.role, null);
  assert.equal(edge(g, ZERO, C).kind, 'throw'); assert.equal(edge(g, C, ZERO).kind, 'out');
  assert.equal(edge(g, C, C).count, 1);
  const s = graph.summarize(g.transfers, C);
  assert.deepEqual(s.sent, { count: 2, amount: 7 }); assert.deepEqual(s.received, { count: 2, amount: 6 });
  assert.equal(s.counterparties, 1); assert.equal(s.passes, 1); assert.equal(s.steals, 0);
});

test('150 个邻居时总节点最多 80，其他节点汇总余下 72 个，金额笔数守恒', () => {
  const events = Array.from({ length: 150 }, (_, i) => ev(i, C, A(i + 2), i + 1));
  const g = graph.aggregate(events, C);
  assert.equal(g.nodes.length, 80);
  const rest = g.nodes.find((n) => n.other);
  assert.equal(rest.otherCount, 72); assert.equal(rest.expandable, false);
  assert.equal(rest.received.count, 72); assert.equal(rest.received.amount, 72 * 73 / 2);
  assert.ok(g.nodes.some((n) => n.id === A(151))); assert.ok(!g.nodes.some((n) => n.id === A(2)));
  assert.equal(g.edges.reduce((n, e) => n + e.count, 0), 150);
  assert.equal(g.edges.reduce((n, e) => n + e.amount, 0), 150 * 151 / 2);
  assert.equal(g.edges.filter((e) => e.target === rest.id).length, 2);
});

test('恰好 79 个邻居时不生成其他节点，空数据仍有中心节点', () => {
  const g = graph.aggregate(Array.from({ length: 79 }, (_, i) => ev(i, C, A(i + 2))), C);
  assert.equal(g.nodes.length, 80); assert.ok(g.nodes.every((n) => !n.other));
  assert.equal(graph.aggregate([], C).nodes[0].id, C);
  assert.deepEqual(graph.summarize([], C), { sent: { count: 0, amount: 0 }, received: { count: 0, amount: 0 }, counterparties: 0, passes: 0, steals: 0 });
});

test('展开保留已有节点间的边、选金额前十新邻居，并且重复展开不重复计数', () => {
  const original = graph.aggregate([ev(0, C, same), ev(1, C, other)], C);
  const before = structuredClone(original);
  const additions = [ev(0, C, same), ev(2, same, other, 5), ...Array.from({ length: 15 }, (_, i) => ev(i + 3, same, A(i + 10), i + 1)), ev(99, A(90), A(91))];
  const expanded = graph.mergeExpansion(original, same, additions);
  assert.equal(expanded.nodes.length, 13); assert.equal(edge(expanded, same, other).amount, 5);
  assert.ok(expanded.nodes.some((n) => n.id === A(24))); assert.ok(!expanded.nodes.some((n) => n.id === A(10)));
  assert.equal(edge(expanded, C, same).count, 1);
  assert.deepEqual(graph.mergeExpansion(expanded, same, additions), expanded);
  assert.deepEqual(original, before);
});

test('展开遵守 80 节点上限，其他节点不可展开，已有节点不被替换', () => {
  const g = graph.aggregate(Array.from({ length: 100 }, (_, i) => ev(i, C, A(i + 2), i + 1)), C);
  const n = g.nodes.find((n) => n.id === A(101));
  const expanded = graph.mergeExpansion(g, n.id, [ev(200, n.id, C, 4), ev(201, n.id, A(300), 1000)]);
  assert.equal(expanded.nodes.length, 80);
  for (const node of g.nodes.filter((n) => !n.other)) assert.ok(expanded.nodes.some((n) => n.id === node.id));
  assert.equal(edge(expanded, n.id, C).amount, 4);
  assert.ok(!expanded.nodes.some((n) => n.id === A(300)));
  assert.deepEqual(graph.mergeExpansion(g, g.nodes.find((n) => n.other).id, []), g);
});

test('汇总只看中心一跳，重复事件只计一次，同交易不同日志分别计数', () => {
  const a = ev(0, C, same, 2);
  const s = graph.summarize([a, a, ev(1, C, same, 3), ev(2, other, C, 4), ev(3, same, other)], C);
  assert.deepEqual(s, { sent: { count: 2, amount: 5 }, received: { count: 1, amount: 4 }, counterparties: 2, passes: 2, steals: 1 });
});

test('溢出时低金额零地址仍保留为唯一场外节点', () => {
  const input = [ev(0, ZERO, C, 1), ...Array.from({ length: 100 }, (_, i) => ev(i + 1, C, A(i + 2), i + 10))];
  const g = graph.aggregate(input, C);
  assert.equal(g.nodes.length, 80);
  assert.equal(g.nodes.filter((n) => n.id === ZERO).length, 1);
  assert.equal(edge(g, ZERO, C).kind, 'throw');
  assert.equal(g.nodes.find((n) => n.other).otherCount, 23);
});

test('USDC 六位小数汇总不积累浮点尾差', () => {
  const s = graph.summarize([ev(0, C, same, 0.1), ev(1, C, same, 0.2)], C);
  assert.equal(s.sent.amount, 0.3);
});

test('分三段累计与数组的节点、边、笔数和金额一致，包含溢出、零地址和自转账', async () => {
  const { createAccumulator } = await import('../src/graph/accumulate.js');
  assert.equal(typeof graph.aggregateTotals, 'function');
  const events = [ev(900, C, C, 0.1), ev(901, ZERO, C, 0.2), ev(902, C, ZERO, 0.3),
    ...Array.from({ length: 900 }, (_, i) => ev(i, i % 2 ? C : A(i % 150 + 2), i % 2 ? A(i % 150 + 2) : C, (i + 1) / 10))];
  const acc = createAccumulator(C);
  for (let i = 0; i < events.length; i += 301) acc.add(events.slice(i, i + 301));
  const strip = g => ({ nodes: [...g.nodes].sort((a, b) => a.id.localeCompare(b.id)), edges: g.edges.map(({ transfers, ...e }) => e).sort((a, b) => a.id.localeCompare(b.id)) });
  assert.deepEqual(strip(graph.aggregateTotals(acc.snapshot(), C)), strip(graph.aggregate(events, C)));
});

test('累计图展开不会把历史总额降为二十条样本，也不会重复中心边', async () => {
  const { createAccumulator } = await import('../src/graph/accumulate.js');
  const acc = createAccumulator(C); acc.add(Array.from({ length: 100 }, (_, i) => ev(i, C, same)));
  const g = graph.aggregateTotals(acc.snapshot(), C);
  const expanded = graph.mergeExpansion(g, same, [ev(99, C, same), ev(101, same, other, 7)]);
  assert.equal(edge(expanded, C, same).count, 100);
  assert.equal(edge(expanded, same, other).amount, 7);
  assert.equal(edge(expanded, C, same).transfers.length, 20);
  assert.deepEqual(graph.mergeExpansion(expanded, same, [ev(101, same, other, 7)]), expanded);
});

test('累计和数组均统计超过旧五千条上限的全部转账', async () => {
  const { createAccumulator } = await import('../src/graph/accumulate.js');
  const events = Array.from({ length: 6000 }, (_, i) => ev(i, C, same, 0.1));
  const acc = createAccumulator(C); acc.add(events);
  assert.equal(edge(graph.aggregate(events, C), C, same).count, 6000);
  assert.equal(edge(graph.aggregateTotals(acc.snapshot(), C), C, same).count, 6000);
});

test('金额相同的前八十名不受浮点加法顺序影响，跨邻居重复日志不重复累计', async () => {
  const { createAccumulator } = await import('../src/graph/accumulate.js');
  const events = [ev(0, C, A(200), 0.1), ev(1, C, A(200), 0.2), ev(2, C, A(199), 0.3),
    ...Array.from({ length: 78 }, (_, i) => ev(i + 3, C, A(i + 2), 10))];
  const acc = createAccumulator(C); acc.add(events);
  const array = graph.aggregate(events, C), totals = graph.aggregateTotals(acc.snapshot(), C);
  assert.deepEqual(array.nodes.map(n => n.id), totals.nodes.map(n => n.id));
  let g = graph.mergeExpansion(totals, A(2), [ev(1000, A(2), A(3), 7)]);
  g = graph.mergeExpansion(g, A(3), [ev(1000, A(2), A(3), 7)]);
  assert.equal(edge(g, A(2), A(3)).count, 1);
});
