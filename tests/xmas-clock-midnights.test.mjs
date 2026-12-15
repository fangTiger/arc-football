import assert from 'node:assert/strict';
import test from 'node:test';
import * as clock from '../src/season/xmas/clock-rules.js';
import { createClockStorage } from '../src/season/xmas/clock-storage.js';
import { createSeasonStorage } from '../src/season/storage.js';

const date = (day, hour = 0, minute = 0, second = 0) => new Date(2026, 11, day, hour, minute, second);

test('季内降临门全开，今日仅作标记', () => {
  assert.equal(clock.doorStatus(1, new Date(2026, 10, 30, 23, 59, 59)), 'available');
  assert.equal(clock.doorStatus(10, date(10)), 'today');
  assert.equal(clock.doorStatus(9, date(10)), 'available');
  assert.equal(clock.doorStatus(11, date(10)), 'available');
  assert.equal(clock.doorStatus(24, new Date(2027, 0, 1)), 'available');
  assert.equal(clock.doorStatus(25, date(24)), 'locked');
});

test('降临门记录兼容旧版，允许任选并保留其他控制器写入', () => {
  const data = new Map([['arc-xmas-2026', '{"v":1,"ceremonySeen":true,"ceremonyDay":"2026-12-10"}']]);
  const storage = () => ({ getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) });
  const first = createSeasonStorage({ storage }), other = createSeasonStorage({ storage });
  const a = createClockStorage(first), b = createClockStorage(other);
  assert.deepEqual(first.get(date(10)), { v: 1 });
  assert.equal(a.openDoor(date(10), 11), true);
  assert.equal(a.openDoor(date(10), 9), true);
  assert.ok(a.openTwelve(date(10), 12));
  assert.deepEqual(b.twelve(date(14)), [12]);
  other.update(date(11), { daysRecap: { transfers: 1 } });
  assert.equal(a.openDoor(date(11), 11), true);
  assert.deepEqual(b.doors(date(11)), [9, 11]);
  assert.equal(first.get(date(11)).daysRecap.transfers, 1);
});

test('全球接力包括日期线、半点和四分之一时区，按实际午夜排序', () => {
  const rounds = clock.relayMidnights(2026);
  assert.equal(rounds[0].city, 'Kiritimati');
  assert.equal(rounds[0].at, Date.UTC(2026, 11, 31, 10));
  assert.equal(rounds.find(r => r.city === 'Adelaide').at, Date.UTC(2026, 11, 31, 13, 30));
  assert.equal(rounds.find(r => r.city === 'Kathmandu').at, Date.UTC(2026, 11, 31, 18, 15));
  assert.equal(rounds.at(-1).at, Date.UTC(2027, 0, 1, 11));
  assert.ok(rounds.every((r, i) => !i || r.at > rounds[i - 1].at));
});

test('本地倒数按秒切换，元旦清晨不重复降球', () => {
  assert.equal(clock.localShow(date(24, 23, 59, 49)), undefined);
  assert.equal(clock.localShow(date(24, 23, 59, 50)).elapsed, -10_000);
  assert.equal(clock.localShow(date(25)).kind, 'christmas');
  assert.equal(clock.localShow(date(31, 23, 59)).elapsed, -60_000);
  assert.equal(clock.localShow(new Date(2027, 0, 1, 0, 2, 59)).kind, 'new-year');
  assert.equal(clock.localShow(new Date(2027, 0, 1, 0, 3)), undefined);
  assert.equal(clock.localShow(new Date(2027, 0, 1, 5, 59)), undefined);
  assert.equal(clock.localShow(new Date(2027, 0, 1, 6)), undefined);
});

test('点播使用独立耗时，倒数后播放约定时长', () => {
  assert.equal(clock.replayShow('christmas', 0).elapsed, -10_000);
  assert.equal(clock.replayShow('new-year', 10_000).elapsed, 0);
  assert.equal(clock.replayShow('new-year', 29_999).elapsed, 19_999);
  assert.equal(clock.replayShow('new-year', 30_000), undefined);
  assert.equal(clock.replayShow('christmas', 59_999).elapsed, 49_999);
  assert.equal(clock.replayShow('christmas', 60_000), undefined);
  assert.equal(clock.replayShow('other', 0), undefined);
});

test('烟花按总数封顶且同一发射器每秒至多二十弹', () => {
  assert.equal(clock.fireworkCount(900), 300);
  assert.equal(clock.fireworkCount(530, 80), 600);
  assert.equal(clock.fireworkCount(5, 7), 12);
  assert.equal(clock.fireworkCount(-2), 0);
  const fire = clock.createFireworkBudget();
  fire.enqueue(300);
  assert.equal(fire.take(0), 1);
  assert.equal(fire.take(49), 0);
  assert.equal(fire.take(50), 1);
  assert.equal(fire.take(999), 18);
  assert.equal(fire.take(1900), 2);
  assert.equal(fire.take(9000), 20);
  assert.equal(clock.MAX_SPARKS, 40);
});

test('六钟变奏由区块哈希决定，排列有效且每次只和相邻钟换位', () => {
  const hash = '0x123456789abc' + '0'.repeat(52);
  const rows = clock.changeRinging(hash);
  assert.deepEqual(rows, clock.changeRinging(hash));
  assert.notDeepEqual(rows, clock.changeRinging('0xabcdef543211' + '0'.repeat(52)));
  assert.equal(rows.length, 12);
  assert.ok(rows.every(row => new Set(row).size === 6));
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i].every((bell, position) => Math.abs(rows[i - 1].indexOf(bell) - position) <= 1));
  }
  assert.equal(clock.changeRinging('0x123'), undefined);
});

test('铜牌只承认跨过午夜的相邻区块', () => {
  const block = (height, at) => ({ height, at });
  assert.equal(clock.midnightBoundary([block(15, 99), block(17, 100)], 100), undefined);
  assert.deepEqual(clock.midnightBoundary([block(16, 100), block(15, 99), block(17, 100)], 100),
    { last: block(15, 99), first: block(16, 100) });
});

test('圣诞播报保留金额和回放前缀，礼物签保留原始字段', async () => {
  const { broadcastText } = await import('../src/world/broadcast-text.js');
  const { festiveBroadcast } = await import('../src/season/xmas/clock-broadcast.js');
  const { describeDetailCard } = await import('../src/venue/hud/detail-card.js');
  const entry = { place: 'stadium', kind: 'usdc.transfer', payload: { amount: 12.34 }, rewind: true };
  assert.match(broadcastText(entry, 'zh', true, true, false, festiveBroadcast), /回放.*一笔 12\.34 USDC 转账/);
  const details = describeDetailCard({ ref: { tx: '0x' + 'a'.repeat(64) }, fields: [{ label: '金额', value: '12.340001 USDC' }] });
  assert.equal(details.attrs?.['data-season'], 'xmas');
  assert.match(JSON.stringify(details), /12\.340001 USDC/);
});

test('午夜区块优先用真实时间锚定位，并能在读取失败后换候选', () => {
  const at = Date.UTC(2026, 11, 25);
  const anchor = { height: 1000, at: at - 4000 };
  const choose = (headers, tried) => clock.boundaryProbe({ head: 1160, at, anchor, seconds: .5, headers, tried: new Set(tried) });
  assert.equal(choose([], []), 1008);
  assert.equal(choose([], [1008]), 1007);
  assert.equal(choose([{ height: 1008, at }], [1008]), 1007);
  assert.equal(choose([{ height: 1008, at: at - 1000 }], [1008]), 1009);
});

test('大钟报时十二下，静夜随后以八音盒演奏且曲谱可在演出窗内奏完', async () => {
  const { clockScore } = await import('../src/season/xmas/audio/clock.js');
  const christmas = clockScore({ type: 'christmas' });
  assert.equal(christmas.filter(note => note.instrument === 'churchBell').length, 12);
  assert.ok(christmas.slice(12).every(note => note.instrument === 'musicBox' && note.at > christmas[11].at));
  assert.ok(christmas.at(-1).at + christmas.at(-1).duration < 60);
  const newYear = clockScore({ type: 'new-year' });
  assert.equal(newYear.length, 16 + 12);
  assert.ok(newYear.every(note => note.instrument === 'churchBell'));
});
