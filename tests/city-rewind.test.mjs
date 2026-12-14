import test from 'node:test';
import assert from 'node:assert/strict';

import { createRewindRecorder } from '../src/world/rewind-recorder.js';
import { createRewindPlayer, findMajor, timelineBuckets } from '../src/world/rewind-player.js';

const start = 1_800_000_000_000;
const venues = ['stadium', 'bridge', 'mint'];
function recorder(openedAt = start, now = () => start) {
  return createRewindRecorder({ places: venues, openedAt, now });
}

test('同一秒的活动按场所相加，重叠数据不重复累计', () => {
  const log = recorder();
  log.record(start + 1100, 'bridge', 2);
  log.record(start + 1900, 'bridge', 3);
  log.record(start + 1900, 'mint', 1);
  log.record(start + 1900, 'mint', 1, '0x01:0');
  log.record(start + 2200, 'mint', 1, '0x01:0');
  assert.deepEqual(log.counts(start + 1700), { bridge: 5, mint: 2 });
  assert.deepEqual(log.counts(start + 2200), {});
});

test('快照以覆盖起点及事件实际时间预热', () => {
  const log = recorder();
  log.warm(start - 10 * 60_000, [
    { at: start - 123_000, place: 'bridge', count: 2 },
    { at: start - 253_000, place: 'mint', entry: { place: 'mint', tier: 'major' } },
  ]);
  assert.equal(log.bounds().from, start - 10 * 60_000);
  assert.deepEqual(log.counts(start - 123_000), { bridge: 2 });
  assert.deepEqual(log.entries().map(row => [row.at, row.entry.tier]), [[start - 253_000, 'major']]);
});

test('记录环裁剪到 60 分钟，连续写入保持内存上限并优先保留大事', () => {
  let now = start;
  const log = recorder(start, () => now);
  log.record(start, 'mint', 5);
  log.addEntry(start, { kind: 'whale', place: 'bridge' });
  for (let i = 1; i <= 4000; i++) {
    now = start + i * 1000;
    log.record(now, 'mint');
    log.addEntry(now, { tier: i === 1100 ? 'major' : 'medium', place: 'mint' });
  }
  assert.deepEqual(log.bounds(), { from: now - 3600_000, to: now });
  assert.deepEqual(log.counts(start), {});
  assert.equal(log.counts(now).mint, 1);
  assert.equal(log.entries().some(row => row.at === start), false);
  assert.ok(log.entries().some(row => row.entry.tier === 'major'));
  assert.ok(log.byteLength <= 1_000_000);
  const fullCity = createRewindRecorder({ places: Array.from({ length: 32 }, (_, i) => 'place' + i) });
  assert.ok(fullCity.byteLength <= 1_000_000);
});

test('时间轴采用 15 秒桶，末桶保留实际跨度', () => {
  const log = recorder(start, () => start + 31_000);
  log.record(start, 'bridge', 2);
  log.record(start + 14999, 'mint');
  log.record(start + 15000, 'bridge', 4);
  log.record(start + 31_000, 'bridge');
  assert.deepEqual(timelineBuckets(log, log.bounds()), [3, 4, 1]);
});

test('方向键跳过中事，按时间严格跳到前后大事', () => {
  const entries = [
    { at: 10, entry: { tier: 'major' } },
    { at: 15, entry: { tier: 'medium' } },
    { at: 20, entry: { tier: 'major' } },
  ];
  assert.equal(findMajor(entries, 10, 1)?.at, 20);
  assert.equal(findMajor(entries, 20, -1)?.at, 10);
  assert.equal(findMajor(entries, 10, -1), undefined);
});

test('改变倍率保持播放头连续，快进不会漏掉跨越的条目', () => {
  const log = recorder(start, () => start + 120_000);
  log.addEntry(start + 3100, { place: 'mint', tier: 'medium' });
  const shows = [];
  const rewind = createRewindPlayer(log, { show: row => shows.push(row.at) });
  rewind.toggle();
  rewind.update(100);
  assert.equal(rewind.at, start + 3000);
  rewind.setSpeed(60);
  rewind.update(100);
  assert.equal(rewind.at, start + 9000);
  rewind.setSpeed(10);
  rewind.update(250);
  assert.equal(rewind.at, start + 11_500);
  assert.deepEqual(shows, [start + 3100]);
});

test('关闭时恢复最新实时数据，回放期间保留实时活动', () => {
  let now = start + 120_000;
  const log = recorder(start, () => now);
  let display = '实时';
  const rewind = createRewindPlayer(log, {
    frame: () => { display = '回放'; },
    restore: () => { display = log.counts(now).bridge; },
  });
  assert.equal(display, '回放');
  now += 1000;
  log.record(now, 'bridge', 7);
  rewind.close();
  rewind.update(1000);
  assert.equal(display, 7);
});

test('覆盖不足两分钟时禁用，达到阈值即可打开', () => {
  let now = start + 119_999;
  const log = recorder(start, () => now);
  assert.equal(log.available(), false);
  now++;
  assert.equal(log.available(), true);
});

test('回填同一条活动时用快照时间替换观测秒，并保留晋级后的大事', () => {
  const log = recorder();
  const ref = '0x02:1';
  const observed = start - 1000, actual = start - 3000;
  log.record(observed, 'bridge', 1, ref);
  log.addEntry(observed, { place: 'bridge', tier: 'medium', ref }, ref);
  log.warm(start - 10 * 60_000, [
    { at: actual, place: 'bridge', count: 1, ref, entry: { place: 'bridge', tier: 'major', ref } },
  ]);
  assert.deepEqual(log.counts(observed), {});
  assert.deepEqual(log.counts(actual), { bridge: 1 });
  assert.deepEqual(createRewindPlayer(log).rows.map(row => [row.at, row.entry.tier]), [[actual, 'major']]);
});

test('现有场所快照解码后预热城市记录器，跨链条目使用链上时刻', async () => {
  const { loadRecentSnapshot } = await import('../src/chain/recent-snapshot.js');
  const { cityRewind } = await import('../src/world/rewind-source.js');
  const now = Date.now(), at = now - 320_000;
  const coverage = { fromBlock: 1, toBlock: 1000, fromMs: now - 600_000, toMs: now, minutes: 10 };
  const event = { kind: 'bridge', hash: '0x' + 'a'.repeat(64), idx: 0, block: 400, blockTime: at,
    payload: { direction: 'in', protocol: 'cctp', domain: 6, amount: 3_000_000, amountRaw: '3000000000000' } };
  const log = cityRewind();
  let requests = 0;
  await loadRecentSnapshot('mainnet', 'bridge', { now: () => now, fetch: async () => {
    requests++;
    return { ok: true, json: async () => ({ version: 1, net: 'mainnet', scope: 'bridge', generatedAt: now, coverage, events: [event] }) };
  } });
  assert.equal(requests, 1);
  assert.equal(log.bounds().from, coverage.fromMs);
  assert.deepEqual(log.counts(at), { bridge: 1 });
  const [major] = createRewindPlayer(log).rows;
  assert.equal(major.at, at);
  assert.equal(major.entry.tier, 'major');
});


test('分钟曲线覆盖完整一小时，在交界后续用实时记录', async () => {
  const { createCurvePlayback } = await import('../src/world/rewind-curve.js');
  const now = 1_800_000_000_000;
  const record = createRewindRecorder({ places: ['stadium'], openedAt: now - 3_000, now: () => now });
  const toMs = now - 1_000, fromMs = toMs - 3_600_000;
  const minutes = Array.from({ length: 60 }, () => ({ counts: {}, events: [] }));
  minutes[59] = { counts: { stadium: 120 }, events: [
    { place: 'stadium', kind: 'usdc.transfer', tier: 'major', amount: 100_000, at: toMs - 2_000 },
  ] };
  record.record(toMs - 2_000, 'stadium', 100);
  record.record(now, 'stadium', 3);
  record.addEntry(toMs - 2_000, { place: 'stadium', kind: 'usdc.transfer', tier: 'medium',
    payload: { amount: 100_000, symbol: 'USDC' } }, 'fixture', true);
  record.warmCurve(createCurvePlayback({ fromMs, toMs, minutes }));
  assert.equal(record.available(), true);
  assert.deepEqual(record.bounds(), { from: now - 3_600_000, to: now });
  assert.equal(record.counts(toMs - 2_000).stadium, 2);
  assert.equal(record.counts(now).stadium, 3);
  assert.equal(record.entries().length, 1);
  assert.equal(record.entries()[0].entry.tier, 'major');
});

test('不连续的旧曲线以实际历史窗口回放，更新曲线不移动已经打开的窗口', async () => {
  const { createCurvePlayback } = await import('../src/world/rewind-curve.js');
  const record = recorder();
  const toMs = start - 7200_000, fromMs = toMs - 3600_000;
  const minutes = Array.from({ length: 60 }, () => ({ counts: { bridge: 60 }, events: [] }));
  record.warmCurve(createCurvePlayback({ fromMs, toMs, minutes }));
  assert.equal(record.available(), true);
  const historical = record.playback();
  assert.deepEqual(historical.bounds(), { from: fromMs, to: toMs });
  assert.deepEqual(historical.counts(fromMs), { bridge: 1 });
  assert.deepEqual(record.bounds(), { from: start, to: start });
  record.warmCurve(createCurvePlayback({ fromMs: start - 3600_000, toMs: start, minutes }));
  assert.deepEqual(historical.bounds(), { from: fromMs, to: toMs });
  assert.deepEqual(record.playback().bounds(), { from: start - 3600_000, to: start });
});
