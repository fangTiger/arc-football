import test from 'node:test';
import assert from 'node:assert/strict';
import { adventDoor, adventSundays, seasonPhase, seasonWindow, twelfthDay, newYearRelay, localDay } from '../src/season/calendar.js';
import { createSeasonState } from '../src/season/state.js';
import { createSeasonStorage } from '../src/season/storage.js';
import { snowDepth } from '../src/season/xmas/snow.js';
import { weatherStyle } from '../src/world/city-weather-state.js';
import { createTreeLedger } from '../src/season/xmas/ledger.js';
import { createCeremonyCountdown } from '../src/season/xmas/countdown.js';

const at = (month, day, hour = 0) => new Date(month === 1 ? 2027 : 2026, month - 1, day, hour);
const memory = () => {
  const data = new Map();
  return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
};

test('降临主日与本地阶段跨年边界', () => {
  assert.deepEqual([2026, 2027, 2028, 2029, 2030].map(y => localDay(adventSundays(y)[0]).slice(5)),
    ['11-29', '11-28', '12-03', '12-02', '12-01']);
  assert.deepEqual(adventSundays(2026).map(d => d.getDate()), [29, 6, 13, 20]);
  assert.equal(seasonPhase(new Date(+at(11, 29) - 1)), 'off');
  assert.equal(seasonPhase(at(11, 29)), 'advent');
  assert.equal(seasonPhase(at(12, 21)), 'solstice');
  assert.equal(seasonPhase(at(12, 24)), 'christmas-eve');
  assert.equal(seasonPhase(at(12, 25)), 'christmas');
  assert.equal(seasonPhase(at(12, 26)), 'boxing-day');
  assert.equal(seasonPhase(at(12, 31)), 'new-years-eve');
  assert.equal(seasonPhase(at(1, 1)), 'new-years-day');
  assert.equal(seasonPhase(at(1, 5)), 'twelfth-night');
  assert.equal(seasonPhase(at(1, 6)), 'epiphany');
  assert.equal(seasonPhase(at(1, 7)), 'off');
  assert.equal(+seasonWindow(at(1, 1)).start, +at(11, 29));
  assert.equal(adventDoor(at(11, 30)), 0);
  assert.equal(adventDoor(at(12, 24)), 24);
  assert.equal(adventDoor(at(12, 25)), 24);
  assert.equal(twelfthDay(at(1, 5)), 12);
  assert.equal(twelfthDay(at(1, 6)), 0);
  assert.equal(newYearRelay(new Date('2026-12-31T10:00:00Z')), true);
  assert.equal(newYearRelay(new Date('2027-01-01T12:00:00Z')), false);
});

test('节日运行时发布当前态，URL 优先且关闭偏好只对各自会话生效', () => {
  const session = memory(), states = [];
  const config = { now: () => at(12, 15), storage: () => session, publish: s => states.push(s) };
  const season = createSeasonState({ ...config, search: '?season-date=2026-12-24T18:00:00' });
  assert.equal(season.start().phase, 'christmas-eve');
  assert.equal(season.get().enabled, true);
  assert.equal(season.toggle().enabled, false);
  assert.equal(session.getItem('arc-xmas-off'), '1');
  assert.equal(createSeasonState(config).get().enabled, false);
  assert.equal(createSeasonState({ ...config, storage: memory }).get().enabled, true);
  assert.equal(createSeasonState({ ...config, search: '?xmas=0' }).toggle().enabled, false);
  assert.equal(createSeasonState({ ...config, search: '?xmas=1&season-date=2026-08-01' }).get().eligible, true);
  assert.equal(season.debug('auto').phase, 'advent');
  assert.equal(states.length, 3);
});

test('本地仪式记录区分首访、同日和之后的日期并清理过期季节', () => {
  const storage = memory();
  const record = createSeasonStorage({ storage: () => storage, now: () => at(12, 24) });
  assert.equal(record.mode(at(12, 24)), 'full');
  record.mark(at(12, 24));
  assert.equal(record.mode(at(12, 24, 23)), 'short');
  assert.equal(record.mode(at(12, 25)), null);
  assert.equal(JSON.parse(storage.getItem('arc-xmas-2026')).v, 1);
  createSeasonStorage({ storage: () => storage, now: () => new Date(2027, 1, 6) }).prune();
  assert.equal(storage.getItem('arc-xmas-2026'), undefined);
});

test('积雪在最近一小时按天气积分，回放前后可独立重算', () => {
  const minute = 60_000;
  const rows = [{ state: 'rain', since: 0 }, { state: 'wet', since: 30 * minute }];
  assert.equal(snowDepth(rows, 15 * minute), .6);
  assert.equal(snowDepth(rows, 40 * minute), .85);
  assert.equal(snowDepth(rows, 90 * minute), 0);
  assert.equal(weatherStyle({ state: 'storm' }, 0, { winter: true, low: true }).rain, 0);
  assert.ok(weatherStyle({ state: 'storm' }, 0, { winter: true, low: true }).snow > 0);
  assert.equal(weatherStyle({ state: 'rain' }, 0, { winter: true, enabled: false }).snow, 0);
});

test('树只由唯一 USDC 转账点灯，最大金额在一小时后过期', () => {
  const now = +at(12, 24, 16);
  const ledger = createTreeLedger();
  const transfer = { id: 'transfer', kind: 'usdc.transfer', payload: { amount: 12 }, blockTime: now };
  ledger.snapshot([{ kind: 'whale', payload: { amount: 130_000, symbol: 'USDC' }, blockTime: now - 3300000 },
    { kind: 'whale', payload: { amount: 200_000, symbol: 'EURC' }, blockTime: now }]);
  assert.ok(ledger.add(transfer, now));
  assert.equal(ledger.add(transfer, now), undefined);
  assert.equal(ledger.add({ ...transfer, kind: 'x402' }, now), undefined);
  assert.equal(ledger.read(now).largest.amount, 130_000);
  assert.equal(ledger.read(now + 180_000).fresh, 0);
  assert.equal(ledger.read(now + 300_001).largest.amount, 12);
  assert.equal(ledger.read(now + 3_600_001).largest, undefined);
  assert.equal(ledger.read(+at(12, 25)).today, 0);
});

test('点灯倒数只使用观察到的新区块，断线后整秒且无块号', () => {
  const countdown = createCeremonyCountdown({ head: 100, now: 0, connected: true });
  countdown.feed({ head: 103, rpcOk: true }, 750);
  assert.deepEqual([750, 1000, 1250].map(now => countdown.next(now)),
    [{ n: 10, block: 101 }, { n: 9, block: 102 }, { n: 8, block: 103 }]);
  countdown.feed({ head: 103, rpcOk: false }, 1300);
  assert.equal(countdown.next(2299), undefined);
  assert.deepEqual(countdown.next(2300), { n: 7 });
  assert.deepEqual(countdown.next(3300), { n: 6 });
});
