import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { test } from 'node:test';

const venues = 'mint bridge dock exchange fx vault lighthouse vending launchpad keys gold apartments workshop lending agents gallery post council cinema arcade newsstand'.split(' ');
const tx = '0x' + 'a'.repeat(64);

test('节日室内为每个场所提供独立加载入口', async () => {
  const found = await Promise.all(venues.map(id => access(new URL('../src/season/xmas/venues/' + id + '.js', import.meta.url)).then(() => true, () => false)));
  assert.deepEqual(venues.filter((_, i) => !found[i]), []);
});

test('清算为融冰，部署玩具确定，历史价格用最早已观测价', async () => {
  const { holidayAction, rallyPrices } = await import('../src/season/xmas/venues/events.js');
  assert.equal(holidayAction('lending', { kind: 'lendingLiquidate' }).shape, 'ice');
  assert.equal(holidayAction('lending', { kind: 'lendingSupply' }).shape, 'passbook');
  const address = '0x' + '1'.repeat(39) + '5';
  assert.equal(holidayAction('workshop', { kind: 'workshopLaunch', address }).variant, 5);
  const date = new Date(2026, 11, 26), start = +new Date(2026, 11, 24);
  assert.deepEqual(rallyPrices(new Map([['USDC:EURC', [{ at: start + 2, price: 1.1 },
    { at: start - 1, price: .4 }, { at: start + 1, price: 1 }]]]), date).map(row => [row.key, row.first, row.last]), [['USDC:EURC', 1, 1.1]]);
});

test('壁炉只接受实时 USDC，重复日志不添柴，静默时回落', async () => {
  const { createHearth } = await import('../src/season/xmas/yule-state.js');
  const hearth = createHearth();
  const transfer = { kind: 'usdc.transfer', idx: 3, hash: tx, block: 81, payload: { symbol: 'USDC', amount: 250, amountRaw: 250_000_000n } };
  const burn = { ...transfer, kind: 'burn', idx: 4 };
  assert.deepEqual(hearth.ingest([transfer, transfer, burn, burn, { ...burn, idx: 5, payload: { symbol: 'EURC', amountRaw: 1n } }], 1000)
    .map(row => row.kind), ['usdc.transfer', 'burn']);
  assert.equal(hearth.read(1000).count, 1);
  assert.equal(hearth.read(1000).logs[0].hash, tx);
  const active = hearth.read(1000);
  const quiet = hearth.read(11_001);
  assert.equal(quiet.count, 0);
  assert.ok(active.height > quiet.height);
});

test('降临节目只列已发行，未来日期只产生锁定日期', async () => {
  const { adventScreenings } = await import('../src/cinema/advent.js');
  const entries = adventScreenings(new Date(2026, 11, 11), () => true);
  assert.equal(entries.length, 24);
  assert.equal(entries[10].episode.slug, 'ep10-approve');
  assert.equal(entries[11].episode, undefined);
  assert.equal(entries[11].day, 12);
  assert.equal(adventScreenings(new Date(2026, 11, 31), ep => ep.slug.startsWith('after-class')).length, 4);
});

test('块高停滞或 RPC 断线时保留炭火，恢复出块后火势回升', async () => {
  const { createHearth } = await import('../src/season/xmas/yule-state.js');
  const hearth = createHearth();
  hearth.block({ head: 256, rpcOk: true }, 100);
  hearth.block({ head: 256, rpcOk: true }, 9000);
  assert.equal(hearth.read(10_101).embers, true);
  hearth.block({ head: 257, rpcOk: true }, 10_102);
  assert.equal(hearth.read(10_102).embers, false);
  hearth.block({ head: 257, rpcOk: false }, 10_103);
  assert.equal(hearth.read(10_103).embers, true);
});
