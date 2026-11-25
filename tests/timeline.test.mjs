import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as timeline from '../src/graph/timeline.js';
import { aggregate, aggregateTotals } from '../src/graph/aggregate.js';
import { createAccumulator } from '../src/graph/accumulate.js';
const A = n => '0x' + n.toString(16).padStart(40, '0'), center = A(1);
const row = (block, to = A(2), raw = 1000000n, idx = 0) => ({ from: center, to, block, idx, hash: `${block}:${idx}`, amountRaw: raw });

test('区块分桶、首次往来、中间累计、recent 边界与输入隔离', () => {
  const rows = [row(200, A(3)), row(100), row(200, A(3), 2000000n, 1)];
  const before = structuredClone(rows), graph = aggregate(rows, center);
  const data = timeline.buildTimeline(rows, center, { bins: 2, nodes: graph.nodes });
  assert.deepEqual(data.bins, [1, 2]); assert.equal(data.firstBlock[A(3)], 200);
  const state = timeline.cutoffState(data, 150, { stepBlocks: 50 });
  assert.equal(state.nodes.get(A(2)).visible, true); assert.equal(state.nodes.get(A(3)).visible, false);
  assert.equal(state.totals.count, 1); assert.equal(state.totals.counterparties, 1);
  assert.equal([...state.edges.values()][0].recent, false);
  const full = timeline.cutoffState(data, 200, { stepBlocks: 50 });
  for (const edge of graph.edges) { assert.equal(full.edges.get(edge.id).count, edge.count); assert.equal(full.edges.get(edge.id).amount, edge.amount); }
  assert.equal([...full.edges.values()].filter(e => e.recent).length, 1);
  assert.deepEqual(rows, before);
});

test('其他成员汇总、全量图节点优先于保留明细排名，零地址、自转账与精确金额', () => {
  const rows = [row(10, A(2), 100000n), row(20, A(2), 200000n), row(30, A(3)), row(40, center)];
  const nodes = [{ id: center }, { id: A(3) }, { id: 'other', other: true }];
  const data = timeline.buildTimeline(rows, center, { nodes });
  assert.deepEqual([...timeline.cutoffState(data, 25).nodes.keys()], nodes.map(n => n.id));
  const state = timeline.cutoffState(data, 25);
  assert.equal(state.nodes.get('other').amount, 0.3); assert.equal(state.nodes.get('other').count, 2);
  assert.equal(data.firstBlock.other, 10); assert.equal(data.firstBlock[A(2)], 10);
  assert.equal(timeline.cutoffState(data, 40).totals.count, 4);
  assert.equal(timeline.cutoffState(timeline.buildTimeline([], center), 0).totals.count, 0);
  const acc = createAccumulator(center); acc.add(rows);
  const graph = aggregateTotals(acc.snapshot());
  const full = timeline.cutoffState(timeline.buildTimeline(rows, center, { nodes: graph.nodes }), 40);
  for (const e of graph.edges) assert.equal(full.edges.get(e.id).amount, e.amount);
});

test('50,000 笔、80 节点截止查询真实耗时断言', context => {
  const rows = Array.from({ length: 50000 }, (_, i) => row(i + 1, A(i % 79 + 2), BigInt(i + 1)));
  const data = timeline.buildTimeline(rows, center);
  const start = performance.now(); const state = timeline.cutoffState(data, 25000);
  const elapsed = performance.now() - start;
  context.diagnostic(`cutoffState 50,000 笔 / ${state.nodes.size} 节点：${elapsed.toFixed(3)}ms`);
  assert.equal(state.nodes.size, 80); assert.equal(state.totals.count, 25000);
  // 为共享 CI 调度留出少量余量，仍对单次查询设硬上限。
  assert.ok(elapsed < 60, `截止查询耗时 ${elapsed}ms，超过 60ms 容差`);
});


test('溢出时每条时间轴边与数组及累计全量图一致，包含双向、零地址和自转账', () => {
  const zero = A(0);
  const rows = [...Array.from({ length: 150 }, (_, i) => row(i + 1, A(i + 2), BigInt(i + 1) * 100000n)),
    { ...row(160, center), from: zero }, row(161, zero), row(162, center),
    { ...row(163, center), from: A(2) }];
  const acc = createAccumulator(center); acc.add(rows);
  for (const graph of [aggregate(rows, center), aggregateTotals(acc.snapshot())]) {
    const data = timeline.buildTimeline(rows, center, { nodes: graph.nodes }), state = timeline.cutoffState(data, 163);
    assert.equal(state.edges.size, graph.edges.length);
    for (const e of graph.edges) { assert.equal(state.edges.get(e.id).count, e.count); assert.equal(state.edges.get(e.id).amount, e.amount); }
    for (const n of graph.nodes) { assert.equal(state.nodes.get(n.id).count, n.sent.count + n.received.count); assert.ok(Math.abs(state.nodes.get(n.id).amount - n.sent.amount - n.received.amount) < 1e-9); }
    assert.equal(data.firstBlock.other, 1);
  }
});
