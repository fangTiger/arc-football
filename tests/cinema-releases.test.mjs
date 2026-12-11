import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isReleased } from '../src/cinema/catalog.js';
import { cinemaSchedule, createCinemaVisit, LAST_CINEMA_VISIT, releaseDateLabel } from '../src/cinema/releases.js';

const before = Date.UTC(2026, 11, 9);
const now = Date.UTC(2026, 11, 11);
const premiere = { status: 'released', releasedAt: '2026-12-10' };
const next = { status: 'coming', releasedAt: '2026-12-12' };

test('上映日期以 UTC 为界，同日按清单顺序排定最新一集', () => {
  const sameDay = { ...premiere };
  assert.equal(isReleased(premiere, '/media', before), false);
  assert.equal(isReleased(premiere, '/media', Date.UTC(2026, 11, 10)), true);
  assert.equal(isReleased(next, '/media', Date.UTC(2026, 11, 13)), false);
  assert.equal(isReleased({ status: 'released' }, '/media', now), true);
  assert.equal(isReleased({ status: 'released', releasedAt: '2026-02-30' }, '/media', now), true);
  assert.equal(isReleased(premiere, '', now), false);
  const releases = cinemaSchedule([premiere, sameDay, next, { ...next, releasedAt: '2026-12-13' }],
    now, (ep, at) => isReleased(ep, '/media', at));
  assert.equal(releases.latest, sameDay);
  assert.equal(releases.next, next);
  assert.equal(releaseDateLabel(next, 'zh'), '2026年12月12日');
  assert.equal(releaseDateLabel(next, 'en'), 'Dec 12, 2026');
});

test('新集仅在上次访问之后标记，进厅写入时间保留本次比较基准', () => {
  const values = new Map([[LAST_CINEMA_VISIT, String(before)]]);
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const visit = createCinemaVisit(() => storage, () => now);
  assert.equal(visit.isNew(premiere, true), true);
  assert.equal(visit.isNew(premiere, false), false);
  assert.equal(visit.isNew({ ...premiere, releasedAt: '2026-12-09' }, true), false);
  assert.equal(visit.isNew({ ...premiere, releasedAt: '2026-12-12' }, true), false);
  visit.enter();
  assert.equal(values.get(LAST_CINEMA_VISIT), String(now));
  assert.equal(visit.isNew(premiere, true), true);
  assert.equal(createCinemaVisit(() => storage, () => now).isNew(premiere, true), false);
});

test('初次访问、无效时间或受限存储均忽略历史', () => {
  for (const value of [null, '', '1e3', 'garbage', '-100', String(now + 1)]) {
    const visit = createCinemaVisit(() => ({ getItem: () => value, setItem() {} }), () => now);
    assert.equal(visit.isNew(premiere, true), false);
    visit.enter();
  }
  const visit = createCinemaVisit(() => { throw new Error('本机存储不可用'); }, () => now);
  assert.equal(visit.isNew(premiere, true), false);
  assert.doesNotThrow(() => visit.enter());
});

test('同页离开放映厅后再次访问，使用最近一次到访时间', () => {
  let at = now;
  const values = new Map([[LAST_CINEMA_VISIT, String(before)]]);
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const visit = createCinemaVisit(() => storage, () => at);
  assert.equal(visit.isNew(premiere, true), true);
  visit.enter();
  visit.leave();
  at = Date.UTC(2026, 11, 13);
  assert.equal(visit.isNew(premiere, true), false);
  assert.equal(visit.isNew({ ...next, status: 'released' }, true), true);
});
