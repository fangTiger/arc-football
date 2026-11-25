// 链上日志解析纯函数测试：校验、挑选、窗口统计、出块时间
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLog, pickTop, RollingStats, BlockClock } from '../src/chain/parse.js';

const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const pad = (a) => '0x' + '0'.repeat(24) + a.slice(2);
const log = (o = {}) => ({
  topics: [T, pad('0x' + '1'.repeat(40)), pad('0x' + '2'.repeat(40))],
  data: '0x' + (o.raw ?? 1_500_000n).toString(16).padStart(64, '0'),
  transactionHash: o.hash ?? '0x' + 'ab'.repeat(32), blockNumber: '0x' + (o.block ?? 100).toString(16), logIndex: '0x' + (o.idx ?? 0).toString(16), ...o.override,
});

test('合法日志解析为转账（6 位小数）', () => {
  const e = parseLog(log(), 1000);
  assert.equal(e.from, '0x' + '1'.repeat(40)); assert.equal(e.to, '0x' + '2'.repeat(40));
  assert.equal(e.amount, 1.5); assert.equal(e.amountRaw, 1_500_000n); assert.equal(e.block, 100); assert.equal(e.seenAt, 1000);
  assert.equal(e.id, e.hash + ':0');
});

test('非法哈希、topics 不足、金额 0 都被丢弃', () => {
  assert.equal(parseLog(log({ hash: '0x123' })), null);
  assert.equal(parseLog(log({ hash: '0x' + 'zz'.repeat(32) })), null);
  assert.equal(parseLog(log({ override: { topics: [T] } })), null);
  assert.equal(parseLog(log({ raw: 0n })), null);
  assert.equal(parseLog(log({ override: { data: '<img>' } })), null);
  assert.equal(parseLog(null), null);
});

test('挑金额最大的 3 笔，再按区块和日志序号排序', () => {
  const evs = [5, 1, 9, 7, 3].map((a, i) => ({ amount: a, block: 10 - i, idx: i }));
  const p = pickTop(evs, 3);
  assert.deepEqual(p.map((e) => e.amount), [7, 9, 5]); // 区块 7、8、10
});

test('10 分钟滑动窗口统计', () => {
  const s = new RollingStats(600_000);
  s.add([{ amount: 10, seenAt: 0 }, { amount: 5, seenAt: 0 }]);
  s.add([{ amount: 1, seenAt: 500_000 }]);
  assert.deepEqual(s.snapshot(500_000), { volume: 16, count: 3 });
  assert.deepEqual(s.snapshot(650_000), { volume: 1, count: 1 });
});

test('出块时间按区块高度随时间的增长估算', () => {
  const c = new BlockClock();
  assert.equal(c.seconds(), null);
  c.observe(100, 0); c.observe(106, 3000); c.observe(112, 6000);
  assert.ok(Math.abs(c.seconds() - 0.5) < 1e-9);
});

test('18 位日志截断到六位整数，默认仍为六位', () => {
  assert.equal(parseLog(log({ raw: 1500000999999999999n }), 1000, 18).amountRaw, 1500000n);
  assert.equal(parseLog(log({ raw: 999999999999n }), 1000, 18), null);
});
