import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdaptiveSpectacles } from '../src/world/spectacle-cadence.js';

const transfer = (kind, amount, more = {}) => ({ kind, payload: {
  amount, ...kind === 'whale' && { amountUsd: amount }, ...more,
} });

test('逐类分位、低金额下限及绝对大档共同决定等级', () => {
  const city = createAdaptiveSpectacles();
  const warm = (kind, step) => {
    for (let i = 1; i <= 100; i++) city.observe(transfer(kind, i * step), i, { warm: true });
  };
  warm('mint', 100);
  warm('burn', 20);
  assert.equal(city.take(100), null, '预热样本不可排演出');
  assert.equal(city.observe(transfer('mint', 8_500), 101), null);
  assert.equal(city.observe(transfer('mint', 9_200), 102)?.tier, 'medium');
  assert.equal(city.observe(transfer('mint', 10_100), 103)?.tier, 'major');
  assert.equal(city.observe(transfer('burn', 1_900), 104)?.tier, 'medium', '同场所的铸销分开统计');
  assert.equal(city.observe(transfer('mint', 4.99), 105), null);
  assert.equal(city.observe(transfer('mint', 5_000_000), 106)?.tier, 'major');
  assert.equal(city.observe(transfer('mint', 300), 1_201_000)?.tier, 'medium', '旧分布过期后恢复低门槛');
});

test('大档空缺到时才可提升近期同类峰值，并继续遵守同场所冷却', () => {
  const city = createAdaptiveSpectacles();
  const play = (kind, amount, now) => {
    city.observe(transfer(kind, amount), now);
    return city.take(now);
  };
  assert.equal(play('mint', 1_500, 0)?.entry.tier, 'medium');
  assert.equal(play('eurc.transfer', 20, 12_000)?.entry.tier, 'medium');
  assert.equal(play('whale', 150_000, 26_000)?.entry.tier, 'medium');
  assert.equal(play('bridge', 4_000, 49_000)?.entry.tier, 'medium');
  assert.notEqual(play('bridge', 800, 68_000)?.entry.tier, 'major', '低于短窗峰值不可提升');
  const promoted = play('mint', 480, 74_000);
  assert.equal(promoted?.entry.tier, 'major');
  assert.equal(promoted?.entry.payload.amount, 480);
  assert.equal(play('burn', 9_000, 98_000), null, '升级仍受同场所大档冷却约束');
});

test('场所轮换在冷启动便阻止同一热场所连续占用中档', () => {
  const city = createAdaptiveSpectacles();
  city.observe(transfer('usdc.transfer', 500), 0, { place: 'gold' });
  assert.equal(city.take(0)?.entry.place, 'gold');
  city.observe(transfer('usdc.transfer', 650), 18_000, { place: 'gold' });
  assert.equal(city.take(18_000), null);
  city.observe(transfer('usdc.transfer', 100), 20_000);
  assert.equal(city.take(20_000)?.entry.place, 'stadium');
});

test('漫游使用同一候选及分级，保留交易信息且使用追光自己的冷却', () => {
  const city = createAdaptiveSpectacles();
  const first = { ...transfer('mint', 5_000_000), hash: 'first', blockTime: 123, block: 42 };
  city.observe(first, 0);
  assert.equal(city.take(0, () => false, { roam: true }), null);
  const show = city.take(1, () => true, { roam: true });
  assert.equal(show?.entry.tier, 'major');
  assert.equal(show?.entry.hash, 'first');
  assert.equal(show?.entry.eventAt, 123);
  assert.equal(show?.entry.block, 42);
  assert.equal(show?.entry.amount, 5_000_000);
  assert.equal(city.update(1).length, 0, '漫游不同时播放总览演出');
  city.observe({ ...first, hash: 'second' }, 8001);
  assert.equal(city.take(8001, () => true, { roam: true })?.entry.hash, 'second');
  assert.equal(city.take(8001), null, '追光已消费同一候选');
});

test('抽样使用各场所自己的增量分布及一个真实事件的冷启动下限', () => {
  const city = createAdaptiveSpectacles();
  const sample = delta => ({ sampled: true, delta, arrivals: 0 });
  for (let i = 1; i <= 12; i++) city.sample('bazaar', sample(i), i, { warm: true });
  assert.equal(city.sample('bazaar', sample(3), 20), null);
  assert.equal(city.sample('dock', sample(1), 20)?.tier, 'medium');
  assert.equal(city.sample('bazaar', sample(13), 20)?.tier, 'medium');
  assert.equal(city.sample('apartments', sample(15), 20), null);
  assert.equal(city.sample('exchange', sample(15), 20), null);
});

test('模拟五分钟主网偏斜金额和采样节奏，大小档均出场且单一场所不超过四成', () => {
  const city = createAdaptiveSpectacles(), played = [];
  let state = 15937;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const skew = (floor, width) => Math.round(floor + width * random() ** 5);
  for (let sec = 0; sec < 300; sec++) {
    const now = sec * 1000;
    // 热度种子约 109 笔 USDC、4.3 笔 EURC、5.5 笔铸销和 1.6 笔鲸鱼 / 分钟。
    if (sec % 3 === 0) for (let i = 0; i < 5; i++) city.observe(transfer('usdc.transfer', skew(2, 12_000)), now);
    if (sec % 14 === 4) city.observe(transfer('eurc.transfer', skew(1, 850)), now);
    if (sec % 11 === 7) city.observe(transfer(sec % 2 ? 'mint' : 'burn', skew(10, 120_000)), now);
    if (sec % 38 === 17) city.observe(transfer('whale', skew(110_000, 1_100_000)), now);
    if (sec % 36 === 18) city.observe(transfer('x402', .0085), now);
    if (sec % 41 === 27) city.observe(transfer('usdc.transfer', skew(10, 1250)), now, { place: 'vault' });
    if (sec % 48 === 36) city.observe(transfer('bridge', skew(50, 90_000)), now);
    if (sec === 120 || sec === 240) city.sample(sec === 120 ? 'bazaar' : 'dock', { sampled: true, delta: 2 }, now);
    const show = city.take(now);
    if (show) played.push(show.entry);
  }
  const totals = new Map();
  for (const { place } of played) totals.set(place, (totals.get(place) ?? 0) + 1);
  const count = tier => played.filter(entry => entry.tier === tier).length;
  const summary = JSON.stringify({ major: count('major'), medium: count('medium'), places: [...totals] });
  assert.ok(count('major') >= 3 && count('medium') >= 15, summary);
  assert.ok([...totals.values()].every(seen => seen / played.length <= .4), summary);
});

test('低额稀疏波段仍能补位，零碎自动付款不上大档', t => {
  const city = createAdaptiveSpectacles(), played = [];
  const amounts = [1, 8, 45, 18, 72, 2, 220, 9, 54, 95, 7, 480, 63];
  for (let sec = 0; sec < 300; sec++) {
    const now = sec * 1000;
    // 依据第一次实测约 21 笔 USDC、4 笔 EURC、1.5 笔小额付款每分钟。
    if (sec % 3 === 0) city.observe(transfer('usdc.transfer', amounts[(sec / 3) % amounts.length]), now,
      { place: sec % 9 === 0 ? 'gold' : 'stadium' });
    if (sec % 16 === 7) city.observe(transfer('eurc.transfer', 2 + sec % 47), now);
    if (sec % 37 === 14) city.observe(transfer('x402', .0085), now);
    if ([60, 164, 237].includes(sec)) city.observe(transfer('mint', 120 + sec % 70), now);
    if (sec === 138 || sec === 249) city.observe(transfer('bridge', 100), now);
    if (sec === 120 || sec === 240) city.sample(sec === 120 ? 'bazaar' : 'keys', { sampled: true, delta: 1 }, now);
    const show = city.take(now);
    if (show) played.push(show.entry);
  }
  const major = played.filter(entry => entry.tier === 'major');
  const medium = played.filter(entry => entry.tier === 'medium');
  const shares = {};
  for (const { place } of played) shares[place] = (shares[place] ?? 0) + 1;
  t.diagnostic(JSON.stringify({ major: major.length, medium: medium.length, shares }));
  assert.ok(major.length >= 3);
  assert.ok(medium.length >= 15);
  assert.ok(Object.values(shares).every(count => count / played.length <= .4));
  assert.ok(major.every(entry => entry.place !== 'vending'));
});
