import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as accumulation from '../src/graph/accumulate.js';
const a = '0x' + '1'.repeat(40), b = '0x' + '2'.repeat(40);
const ev = (i, raw = 100000n, from = a, to = b) => ({ id: `${i}`, hash: `${i}`, idx: i, block: i, from, to, amountRaw: raw, amount: Number(raw) / 1e6, blockTime: i * 1000 });

test('整数累加、自转账、最近两段去重和有限最新样本，快照可复制且隔离', () => {
  assert.equal(typeof accumulation.createAccumulator, 'function');
  const acc = accumulation.createAccumulator(a);
  acc.add([ev(100), ev(101, 200000n), ev(101, 200000n)]);
  acc.add([ev(101, 200000n), ...Array.from({ length: 60 }, (_, i) => ev(i))]);
  acc.add([ev(102, 300000n, a, a)]);
  const s = acc.snapshot();
  assert.equal(s.totals.count, 63); assert.equal(s.totals.sent.amount, 6.6);
  assert.equal(s.totals.received.amount, 0.3);
  assert.equal(s.recent.length, 20); assert.equal(s.recent[0].id, '102');
  assert.equal(s.counterparties.find(n => n.addr === b).samples.length, 20);
  assert.equal(s.counterparties.find(n => n.addr === b).sent.amountRaw, '6300000');
  assert.doesNotThrow(() => JSON.stringify(structuredClone(s)));
  s.recent.length = 0; assert.equal(acc.snapshot().recent.length, 20);
  assert.equal(acc.stats().count, 63);
});

test('去重集合只保留最近两段，不保存全历史 id', () => {
  const acc = accumulation.createAccumulator(a);
  acc.add([ev(1)]); acc.add([ev(2)]); acc.add([ev(3)]); acc.add([ev(1)]);
  assert.equal(acc.stats().count, 4);
});

test('精简明细按区块和序号有序，丢最旧不影响汇总，分页筛选与去重', () => {
  const acc = accumulation.createAccumulator(a, { ledgerMax: 3 });
  assert.equal(typeof acc.ledger, 'function');
  acc.add([ev(2), ev(4), ev(1), ev(3)]);
  assert.deepEqual(acc.ledger().rows.map(e => e.block), [4, 3, 2]);
  assert.equal(acc.ledgerStats().dropped, 1); assert.equal(acc.stats().count, 4);
  acc.add([ev(4), ev(5, 2n, b, a)]);
  assert.deepEqual(acc.ledger({ page: 2, size: 2 }).rows.map(e => e.block), [3]);
  assert.equal(acc.ledger({ dir: 'in' }).total, 1);
  assert.deepEqual(acc.ledger({ sort: 'amount-asc' }).rows.map(e => e.block), [5, 4, 3]);
  assert.equal(acc.ledgerStats().dropped, 2);
  const row = acc.ledger().rows[0];
  assert.deepEqual(Object.keys(row).sort(), ['hash', 'idx', 'block', 'from', 'to', 'amountRaw', 'kind', 'blockTime'].sort());
  assert.equal(typeof row.amountRaw, 'bigint'); assert.equal('ledger' in acc.snapshot(), false);
});

test('同区块按序号降序，实时新块插入顶部，相同排序键稳定', () => {
  const acc = accumulation.createAccumulator(a);
  acc.add([{ ...ev(1), block: 10, idx: 1 }, { ...ev(2), block: 10, idx: 2 }, { ...ev(3), block: 10, idx: 2 }]);
  assert.deepEqual(acc.ledger().rows.map(row => row.hash), ['2', '3', '1']);
  acc.add([ev(20)]); assert.equal(acc.ledger().rows[0].block, 20);
});

test('升序只读明细视图可复用，截止筛选缓存按 maxBlock 隔离', () => {
  const acc = accumulation.createAccumulator(a); acc.add([ev(3), ev(1), ev(2)]);
  const view = acc.orderedRows();
  assert.deepEqual([...view].map(r => r.block), [1, 2, 3]);
  assert.throws(() => { [...view][0].block = 99; }, TypeError);
  assert.equal(acc.ledger({ maxBlock: 2 }).total, 2); assert.equal(acc.ledger().total, 3);
  acc.add([ev(4)]); assert.deepEqual([...view].map(r => r.block), [1, 2, 3, 4]);
});
