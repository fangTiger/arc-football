import assert from 'node:assert/strict';
import test from 'node:test';
import { SWAP_V3 } from '../src/venue/bazaar/filters.js';
import { parseSwap } from '../src/venue/bazaar/swap.js';
import { bus } from '../src/bus.js';
import { createMarketReadings, marketSpillCount, pyramidSpeed } from '../src/season/xmas/market-state.js';
import { createMarketCarols } from '../src/season/xmas/audio/market.js';
import { startSeasonDressing } from '../src/venue/season-dressing.js';

const word = value => BigInt.asUintN(256, BigInt(value)).toString(16).padStart(64, '0');
const trader = '0x' + '01'.padStart(64, '0');
const swap = (pool, index, sec) => ({
  address: '0x' + pool.toString(16).padStart(40, '0'), topics: [SWAP_V3, trader, trader],
  data: '0x' + [5, -5, 1n << 96n, 1, 0].map(word).join(''),
  blockNumber: '0x123', logIndex: '0x' + index.toString(16),
  transactionHash: '0x' + '1'.repeat(64), blockTimestamp: '0x' + sec.toString(16),
});

test('市集复用夜市池排序、合并快照与抽样且成交只计一次', () => {
  const market = createMarketReadings();
  const at = 1_800_000;
  const logs = Array.from({ length: 18 }, (_, i) => swap(i + 1, i, at / 1000));
  market.ingest({ logs, at });
  market.snapshot(logs.map(log => parseSwap(log, { now: at })), at + 1);
  let snapshot = market.read(at + 1000);
  assert.equal(snapshot.stalls.length, 16);
  assert.equal(snapshot.count, 18);
  assert.equal(snapshot.stalls[0].crowd, 1);
  assert.ok(pyramidSpeed(snapshot.count) > pyramidSpeed(1));
  snapshot = market.read(at + 60_000);
  assert.equal(snapshot.count, 0);
  assert.equal(pyramidSpeed(snapshot.count), 0);
  assert.deepEqual([0, 1, 2, 3, 4].map(marketSpillCount), [6, 6, 7, 7, 8]);
});

test('场所仅在节日启用时加载陈设，关闭时同步清理并忽略未完成加载', async () => {
  const signal = new AbortController();
  const pending = [];
  const interior = {};
  let mounted = 0, disposed = 0;
  startSeasonDressing({
    signal: signal.signal, active: () => ({ enabled: false }), interior,
    load: () => new Promise(resolve => pending.push(resolve)),
  });
  assert.equal(pending.length, 0);
  const mount = ({ interior: received }) => {
    assert.ok(received === interior);
    mounted++;
    return () => { disposed++; };
  };
  bus.emit('season:state', { enabled: true });
  assert.equal(pending.length, 1);
  bus.emit('season:state', { enabled: false });
  pending.shift()(mount);
  await Promise.resolve();
  assert.equal(mounted, 0);
  bus.emit('season:state', { enabled: true });
  pending.shift()(mount);
  await Promise.resolve();
  assert.equal(mounted, 1);
  bus.emit('season:state', { enabled: false });
  assert.equal(disposed, 1);
  signal.abort();
  bus.emit('season:state', { enabled: true });
  assert.equal(pending.length, 0);
});

test('近场配乐按距离衰减，重叠时选取较近声源', () => {
  const played = [];
  const spatial = createMarketCarols(note => played.push(note));
  spatial.setDistances(1000, 1000);
  assert.equal(spatial.advance(0), 1);
  assert.equal(played.length, 0);
  spatial.setDistances(30, 1000);
  assert.ok(spatial.advance(1) < 1);
  assert.equal(played.length, 4);
  assert.ok(played.every(note => note.instrument === 'brass'));
  spatial.setDistances(1000, 30);
  spatial.advance(2);
  assert.equal(played.at(-1).instrument, 'celesta');
  spatial.reset();
  assert.equal(spatial.advance(3), 1);
});

test('留在室内跨过季末时也会清除节日陈设', async context => {
  context.mock.timers.enable({ apis: ['setInterval'] });
  const visit = new AbortController();
  let enabled = true, disposed = 0;
  startSeasonDressing({ signal: visit.signal, active: () => ({ enabled }),
    load: async () => () => () => { disposed++; },
  });
  await Promise.resolve();
  enabled = false;
  context.mock.timers.tick(1000);
  assert.equal(disposed, 1);
  visit.abort();
});
