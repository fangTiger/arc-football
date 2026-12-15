import assert from 'node:assert/strict';
import test from 'node:test';
import { createSeasonStorage } from '../src/season/storage.js';
import { createParkLedger, createRinkEtching } from '../src/season/xmas/park-state.js';

const date = new Date(2026, 11, 17, 19), wall = +date;
const address = number => '0x' + number.toString(16).padStart(40, '0');
const transfer = (number, from = 1, to = 2, extras = {}) => ({
  id: 'transfer-' + number, block: 123 + number, kind: 'usdc.transfer',
  payload: { from: address(from), to: address(to), amount: 12 },
  ...extras,
});
const transfers = (count, offset = 0) => Array.from({ length: count }, (_, index) => transfer(offset + index));
function memory() {
  const data = new Map();
  return () => ({ getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) });
}

test('同地址归一化后只派一名滑冰者，单笔自转账只计一次', () => {
  const ledger = createParkLedger({ storage: createSeasonStorage({ storage: memory() }), net: 'mainnet' });
  ledger.ingest({ raw: [transfer(1, 10, 10), transfer(2, 10, 3, {
    payload: { from: address(10).toUpperCase().replace('0X', '0x'), to: address(3), amount: 12 },
  })] }, wall, date);
  assert.equal(ledger.skaters(wall).find(row => row.address === address(10))?.spinning, false);
  ledger.ingest({ raw: [transfer(3, 4, 10)] }, wall + 1, date);
  assert.equal(ledger.skaters(wall + 1).find(row => row.address === address(10))?.spinning, true);
  assert.equal(ledger.skaters(wall + 60_000).find(row => row.address === address(10))?.spinning, false);
  assert.equal(ledger.skaters(wall + 60_001).length, 0);
});

test('冰场封顶四十人，忽略过期的区块时间', () => {
  const ledger = createParkLedger({ storage: createSeasonStorage({ storage: memory() }) });
  const raw = Array.from({ length: 25 }, (_, index) => transfer(index, index + 1, index + 100));
  raw.push(transfer(500, 70, 71, { blockTime: wall - 60_000 }));
  ledger.ingest({ raw }, wall, date);
  assert.equal(ledger.skaters(wall).length, 40);
  assert.ok(ledger.skaters(wall).every(row => row.address !== address(70)));
});

test('每五百笔转账推进雪球，三个实际门槛后保存完成日期', () => {
  const browser = memory();
  const storage = createSeasonStorage({ storage: browser });
  const ledger = createParkLedger({ storage, net: 'mainnet' });
  ledger.ingest({ raw: transfers(499) }, wall, date);
  assert.equal(ledger.read(date).snowballs, 0);
  const next = transfer(499);
  ledger.ingest({ raw: [next, next, transfer(9999, 1, 2, { backfilled: true }),
    transfer(9998, 1, 2, { animate: false }), transfer(9997, 1, 2, { kind: 'eurc.transfer' })] }, wall, date);
  assert.equal(ledger.read(date).snowballs, 1);
  assert.equal(ledger.read(date).transfersSeen, 500);
  ledger.ingest({ raw: transfers(1000, 500) }, wall, date);
  const reloaded = createParkLedger({ storage: createSeasonStorage({ storage: browser }), net: 'mainnet' });
  const nextDay = new Date(2026, 11, 18, 19);
  assert.deepEqual(reloaded.read(nextDay), { transfersSeen: 1500, snowballs: 0, snowmen: [{ n: 1500, day: '2026-12-17' }] });
});

test('完成第二十五个雪人时只保留最近二十四个，继续同一季累计', () => {
  const storage = createSeasonStorage({ storage: memory() });
  const ledger = createParkLedger({ storage });
  storage.update(date, { transfersSeen: 37_499,
    snowmen: Array.from({ length: 24 }, (_, index) => ({ n: (index + 1) * 1500, day: '2026-12-16' })) });
  ledger.ingest({ raw: [transfer(1)] }, wall, date);
  const state = ledger.read(date);
  assert.equal(state.transfersSeen, 37_500);
  assert.equal(state.snowmen.length, 24);
  assert.equal(state.snowmen[0].n, 3000);
  assert.deepEqual(state.snowmen.at(-1), { n: 37_500, day: '2026-12-17' });
});

test('重载后的主轮询重叠区间不会再次累计，仍可显示近期地址', () => {
  const storage = createSeasonStorage({ storage: memory() });
  createParkLedger({ storage, net: 'mainnet' }).ingest({
    raw: [transfer(3)], ranges: { primary: { from: 120, to: 126 } },
  }, wall, date);
  const reloaded = createParkLedger({ storage, net: 'mainnet' });
  reloaded.ingest({ raw: [transfer(3), transfer(4)], ranges: { primary: { from: 123, to: 127 } } }, wall + 1, date);
  assert.equal(reloaded.read(date).transfersSeen, 2);
  assert.equal(reloaded.skaters(wall + 1).length, 2);
});

test('冰面十秒读取一次已知块高，保留前导零', () => {
  const etching = createRinkEtching();
  assert.equal(etching.update(0, 0), null);
  assert.equal(etching.update(1, 120_009), '0009');
  assert.equal(etching.update(9999, 123_045), '0009');
  assert.equal(etching.update(10_001, 123_045), '3045');
  assert.equal(etching.update(20_001, undefined), '3045');
});

test('公园随开关完整卸载并保存已完成雪球', async () => {
  const { bus } = await import('../src/bus.js');
  const { Scene } = await import('three');
  const { createXmasPark } = await import('../src/season/xmas/park.js');
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({
    getContext: () => ({ clearRect() {}, fillRect() {}, fillText() {} }),
  }) };
  const storage = createSeasonStorage({ storage: memory() });
  const scene = new Scene();
  const park = createXmasPark({ scene, storage, date, feed: () => ({ head: 120_009 }), world: { seasonSite: () => true } });
  try {
    park.ingest({ raw: transfers(500) }, wall);
    park.update(0, wall, date);
    assert.equal(park.snapshot().snowballs, 1);
    assert.equal(park.snapshot().blockDigits, '0009');
    assert.equal(park.snapshot().skaters, 2);
    assert.ok(scene.getObjectByName('xmas-park')?.getObjectByName('xmas-rink-ice'));
    park.dispose();
    bus.emit('city:events', { raw: [transfer(500)] });
    assert.equal(scene.children.length, 0);
    assert.equal(storage.get(date).transfersSeen, 500);
  } finally {
    park.dispose();
    globalThis.document = previous;
  }
});
