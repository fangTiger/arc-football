import assert from 'node:assert/strict';
import { test } from 'node:test';

const rules = () => import('../src/season/xmas/days-rules.js');

test('平安夜、清晨、十二日和退场按本地时间切换', async () => {
  const { daysMoment } = await rules();
  const at = value => daysMoment(new Date(value));
  assert.equal(at('2026-12-24T17:59').tracking, false);
  assert.equal(at('2026-12-24T18:00').tracking, true);
  assert.equal(at('2026-12-25T05:59').morning, true);
  assert.equal(at('2026-12-25T06:00').morning, false);
  assert.equal(at('2026-12-26T15:00').boxing, true);
  assert.equal(at('2026-12-15T12:00').twelve, 12);
  assert.equal(at('2027-01-01T12:00').twelve, 12);
  assert.equal(at('2027-01-05T17:59').farewell, false);
  assert.equal(at('2027-01-05T21:00').farewell, true);
  assert.equal(at('2027-01-06T12:00').twelve, 12);
  assert.equal(at('2027-01-07T00:00').twelve, 0);
});

test('圣诞观测按交易日志去重，快照补齐范围限一小时', async () => {
  const { createEveObservations } = await rules();
  const date = new Date('2026-12-24T20:00');
  const tracker = createEveObservations();
  const event = (hash, minutes, amount, idx = 1) => ({ kind: 'usdc.transfer', hash, idx,
    blockTime: +date + minutes * 60_000, payload: { amount, amountRaw: BigInt(amount) * 1_000_000n } });
  tracker.live([event('a', -110, 37), event('b', -55, 50), event('c', -121, 500)], date);
  tracker.snapshot([event('a', -110, 37), event('b', -55, 50), event('b', -55, 100, 2)], date);
  assert.equal(tracker.read(date).count, 3);
  assert.equal(tracker.read(date).total, 187_000_000n);
  assert.equal(tracker.read(new Date('2026-12-24T18:30')).count, 1);
  assert.equal(tracker.read(new Date('2026-12-25T08:00')).count, 3);
});

test('节礼日二分计算半开区间，未覆盖完整历日时不给数字', async () => {
  const { christmasBlockCount } = await import('../src/season/xmas/days-boxing.js');
  const date = new Date('2026-12-26T15:00');
  const start = +new Date('2026-12-25T00:00');
  const base = start - 3_600_000;
  let requests = 0;
  const header = async height => { requests++; return { height, at: base + 2000 * Math.floor(height / 2) }; };
  assert.equal(await christmasBlockCount(date, 95_000, header), 86_400);
  assert.ok(requests < 38);
  assert.equal(await christmasBlockCount(date, 4000, header), undefined);
});

test('每日映射对应设计地点，阶段事件独立分道', async () => {
  const { TWELVE, twelveEvent } = await import('../src/season/xmas/twelve-data.js');
  assert.deepEqual(TWELVE.map(row => row.place),
    ['tree', 'bridge', 'fx', 'post', 'gold', 'mint', 'dock', 'vending', 'tree', 'launchpad', 'council', 'clock']);
  assert.equal(twelveEvent(2, { kind: 'bridge', payload: { direction: 'out' } }), 1);
  assert.equal(twelveEvent(3, { kind: 'fx.settle' }), 2);
  assert.equal(twelveEvent(8, { kind: 'x402' }), -1);
  assert.equal(twelveEvent(8, { kind: 'mint' }), undefined);
});

test('十二日轮播只演奏到已开放的段落', async () => {
  const { twelveScore } = await import('../src/season/xmas/audio/scores.js');
  const first = twelveScore(1);
  assert.equal(first.verses, 1);
  assert.equal(twelveScore(8).verses, 8);
  assert.ok(twelveScore(12).bars.length > twelveScore(8).bars.length);
  assert.ok(first.bars.length < twelveScore(2).bars.length);
});

test('区块计数合并并发请求，失败后可恢复，成功写入会话', async () => {
  const { readBoxingDay } = await import('../src/season/xmas/days-boxing.js');
  const date = new Date('2026-12-26T15:00');
  const rows = new Map(), storage = { getItem: key => rows.get(key), setItem: (key, value) => rows.set(key, value) };
  assert.equal(await readBoxingDay(date, 'test-network', 120, async () => undefined, { storage }), undefined);
  const base = +new Date('2026-12-24T00:00');
  const read = async height => ({ height, at: base + height * 1_800_000 });
  const first = readBoxingDay(date, 'test-network', 120, read, { storage });
  assert.ok(first === readBoxingDay(date, 'test-network', 120, read, { storage }));
  assert.equal(await first, 48);
  assert.equal(rows.size, 1);
  assert.equal(await readBoxingDay(date, 'test-network', 120, () => { throw new Error('命中缓存时不读取'); }, { storage }), 48);
});
