import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { test } from 'node:test';

const venues = 'mint bridge dock exchange fx vault lighthouse vending launchpad keys gold apartments workshop lending agents gallery post council cinema arcade newsstand'.split(' ');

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

test('降临节目全季显示二十四场，媒体可用性单独标记', async () => {
  const { adventScreenings } = await import('../src/cinema/advent.js');
  const entries = adventScreenings(new Date(2026, 11, 11), () => true);
  assert.equal(entries.length, 24);
  assert.equal(entries[10].episode.slug, 'ep10-approve');
  assert.ok(entries[11].episode.slug && entries[11].playable);
  assert.equal(entries[11].day, 12);
  assert.equal(adventScreenings(new Date(2026, 11, 31), ep => ep.slug.startsWith('after-class')).filter(row => row.playable).length, 4);
});
