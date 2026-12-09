import test from 'node:test';
import assert from 'node:assert/strict';
import * as quiet from '../src/venue/hud/quiet.js';
import * as session from '../src/venue/session.js';

const minute = 60_000;
const now = 120 * minute;
const observedSince = now - 3 * minute;
const input = { now, periodCount: 0, observedSince };

test('安静提示优先使用上一笔时间，有本期事件时立即隐藏', () => {
  assert.deepEqual(quiet.quietLine({ ...input, lastEventAt: now - 50 * minute }),
    [{ key: 'venueQuietLast', params: { n: 50 } }]);
  assert.deepEqual(quiet.quietLine({ ...input, periodCount: 1 }), []);
});

test('未知上一笔时只显示观察时长，有覆盖证据才附窗口笔数', () => {
  assert.deepEqual(quiet.quietLine(input), [{ key: 'venueQuietObserved', params: { n: 3 } }]);
  assert.deepEqual(quiet.quietLine({ ...input, lastEventAt: now - 50 * minute,
    knownWindow: { since: now - 60 * minute, until: now, count: 3 } }), [
    { key: 'venueQuietLast', params: { n: 50 } },
    { key: 'venueQuietWindow', params: { n: 60, count: 3 } },
  ]);
  for (const knownWindow of [
    { since: now - 60 * minute, until: now, count: 0 },
    { since: now - 60 * minute, until: now - 2 * minute, count: 3 },
  ]) assert.equal(quiet.quietLine({ ...input, knownWindow }).length, 1);
});

test('不足 1 分钟时不写“0 分钟”', () => {
  assert.deepEqual(quiet.quietLine({ ...input, observedSince: now - 20_000 }),
    [{ key: 'venueQuietObservedNow', params: { n: 0 } }]);
  assert.deepEqual(quiet.quietLine({ ...input, lastEventAt: now - 30_000 }),
    [{ key: 'venueQuietLastNow', params: { n: 0 } }]);
});

test('活动记录有上限，最早的记录先淘汰', () => {
  const activity = session.getVenueSession('test-cap', 'bazaar').activity;
  activity.observe(0);
  activity.record(Array.from({ length: 3005 }, (_, i) => ({ key: 'e' + i, at: i, block: i })), 3005, false);
  const { lastEventAt, periodCount } = activity.read({ start: 0, end: 10_000 });
  assert.equal(lastEventAt, 3004);
  assert.equal(periodCount, 3000);
});

test('空闲阈值严格大于指定分钟，首访无记录从进场起算', () => {
  for (const [id, threshold] of Object.entries({ fx: 10, vending: 2, bridge: 5, lending: 10 })) {
    const start = now - threshold * minute;
    assert.equal(quiet.venueIdle(id, { now, observedSince: start }), false, id);
    assert.equal(quiet.venueIdle(id, { now: now + 1, observedSince: start }), true, id);
    assert.equal(quiet.venueIdle(id, { now: now + 1, observedSince: start, lastLiveAt: now }), false, id);
    assert.equal(quiet.venueIdle(id, { now, observedSince, lastEventAt: start - 1 }), true, id);
  }
  assert.equal(quiet.venueIdle('lighthouse', input), true);
  assert.equal(quiet.venueIdle('lighthouse', { ...input, periodCount: 1 }), false);
  assert.equal(quiet.venueIdle('lighthouse', { ...input, lastLiveAt: now }), false);
});

test('场所会话保留首次观察和最近事件，去重并隔离回填与现场', () => {
  const activity = session.createVenueSession().activity;
  const record = (index, at, block) => ({ ref: { tx: 'a', logIndex: index }, at, block });
  const old = record(1, now - 50 * minute, 10), fresh = record(2, now, 11);
  const period = { start: now - minute, end: now + minute };
  activity.observe(observedSince);
  activity.observe(now);
  activity.record([old, old], now, false);
  assert.deepEqual(activity.read(period), { observedSince, lastEventAt: old.at, periodCount: 0, lastLiveAt: undefined });
  activity.record([fresh], now, true);
  activity.record([old], now + 1, false);
  assert.deepEqual(activity.read(period), { observedSince, lastEventAt: now, periodCount: 1, lastLiveAt: now });
  assert.deepEqual(activity.window({ from: 10, to: 11, since: now - 60 * minute, until: now }), {
    since: now - 60 * minute, until: now, count: 2,
  });
  assert.equal(activity.read({ start: now + minute, end: now + 2 * minute }).periodCount, 0);
});

test('自有数据源可以用区块编号记录上一笔，跨周期保留', () => {
  const activity = session.createVenueSession().activity;
  activity.observe(observedSince);
  activity.record([{ key: 'block:12', at: now - 2 * minute, block: 12 }], now, false);
  assert.equal(activity.read({ start: now - minute, end: now + minute }).lastEventAt, now - 2 * minute);
});

test('补读落后链头时，覆盖结束时间按实际读到的末块估算', () => {
  const window = session.blockRangeTimes({ from: 100, to: 160 }, { now, head: 400, blockSeconds: 1 });
  assert.deepEqual(window, { since: now - 5 * minute, until: now - 4 * minute });
  const lines = quiet.quietLine({ ...input, knownWindow: { ...window, count: 1 } });
  assert.equal(lines.length, 1);
});
