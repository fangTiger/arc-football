import test from 'node:test';
import assert from 'node:assert/strict';
import { drawVenueReport } from '../src/venue/report-card.js';
import { runRules } from '../src/venue/rules.js';

const end = Date.UTC(2026, 11, 5, 21, 50);
const mint = (idx, amount, symbol = 'USDC', kind = 'mint') => ({
  hash: '0x' + 'a'.repeat(64), idx, block: 10, kind,
  payload: { symbol, amount, amountRaw: BigInt(amount) * 1_000_000n, minter: '0x' + idx.toString(16).padStart(40, '0') },
});

function canvasCalls() {
  const text = [], rectangles = [];
  const ctx = {
    fillRect: (...args) => rectangles.push(args),
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    measureText: value => ({ width: value.length * 8 }),
    fillText: value => text.push(value),
  };
  return { canvas: { getContext: () => ctx }, text, rectangles };
}

test('21:49:59 → 21:50:00 换班，上一班保留且本班归零', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { createMintPeriod } = await import('../src/venue/mint/report.js');
  const { reduce } = createMintRules();
  let now = end - 1_000, state;
  const period = createMintPeriod({ now: () => now, readState: () => state });
  state = runRules(reduce, state, { now, events: [mint(0, 20)] }).state;
  assert.equal(period.roll(), null);
  now = end;
  const closed = period.roll();
  state = runRules(reduce, state, { now, events: [] }).state;
  assert.deepEqual(period.current, { start: end, end: end + 600_000 });
  assert.equal(closed.start, end - 600_000);
  assert.equal(closed.end, end);
  assert.equal(closed.data.totals.USDC.net, 20);
  assert.equal(state.shift.totals.USDC.net, 0);
  assert.equal(state.totals.USDC.net, 20);
  assert.deepEqual(period.history[0], closed);
});

test('班次快照含金额、笔数、最大一炉、原因分布、minter 前五和 EURC 小计', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { createMintPeriod, buildShiftReport } = await import('../src/venue/mint/report.js');
  const now = end - 1_000;
  const events = [1, 2, 3, 4, 5, 6].map((amount, idx) => mint(idx, amount));
  events.push(mint(6, 2, 'USDC', 'burn'), mint(7, 3, 'EURC', 'burn'));
  const { reduce } = createMintRules();
  const { state } = runRules(reduce, undefined, { now, events });
  const period = createMintPeriod({ now: () => now, readState: () => state,
    reasonFor: action => action.ref.logIndex === 0 ? 'cctp-in' : undefined });
  const snapshot = period.roll(end);
  assert.equal(snapshot.data.timeline.length, 8);
  assert.deepEqual(snapshot.data.reasons, { cctp: 1, gateway: 0, other: 0, pending: 7 });
  assert.deepEqual(snapshot.data.topMinters.USDC.map(row => row.amount), [6, 5, 4, 3, 2]);
  assert.equal(snapshot.data.maxBatch.USDC.amount, 6);
  assert.equal(snapshot.data.maxBatch.EURC.amount, 3);
  assert.deepEqual(snapshot.data.totals.USDC, {
    mintCount: 6, burnCount: 1, mintedRaw: 21_000_000n, burnedRaw: 2_000_000n, netRaw: 19_000_000n, minted: 21, burned: 2, net: 19,
  });
  assert.equal(snapshot.data.totals.EURC.net, -3);
  const { canvas, text, rectangles } = canvasCalls();
  drawVenueReport(canvas, buildShiftReport(snapshot, { lang: 'zh', url: 'https://example.test/' }), { language: 'zh' });
  assert.deepEqual([canvas.width, canvas.height], [1200, 675]);
  assert.ok(text.includes('净发行') && text.includes('冲压') && text.includes('熔炉'));
  assert.ok(text.includes('https://example.test/'));
  assert.ok(rectangles.length > 12, '应绘制净发行条和时间轴刻度');
});

test('空班次也能通过 VenueKit 画出报告', async () => {
  const { createMintPeriod, buildShiftReport } = await import('../src/venue/mint/report.js');
  const period = createMintPeriod({ now: () => end - 1_000 });
  const snapshot = period.roll(end);
  assert.equal(snapshot.empty, true);
  const { canvas, text } = canvasCalls();
  drawVenueReport(canvas, buildShiftReport(snapshot, { lang: 'zh' }), { language: 'zh' });
  assert.deepEqual([canvas.width, canvas.height], [1200, 675]);
  assert.ok(text.includes('本时段没有记录'));
  assert.ok(text.includes('0'));
});

test('造币厂设施卡只统计本期，传送带使用最新识别结果并链接最近交易', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { mintHud } = await import('../src/venue/mint/hud.js');
  const { reasonForAction } = await import('../src/venue/mint/reasons.js');
  const { reduce } = createMintRules();
  const period = { start: end - 600_000, end }, now = end - 1_000;
  const earlier = { ...mint(0, 100), blockTime: period.start - 1 };
  const a = { ...mint(1, 20), blockTime: now - 100 };
  const b = mint(2, 4, 'EURC', 'burn');
  b.payload.reason = 'cctp-out';
  const { state } = runRules(reduce, undefined, { now, events: [earlier, b, a, {
    kind: 'supply.reason', ref: { tx: a.hash, logIndex: a.idx }, reason: 'cctp-in',
  }] });
  const hud = mintHud({ state, period }, { reasonFor: row => reasonForAction(row, state), roles: {}, merged: () => undefined });
  const press = hud.describeAction({ facility: 'press' });
  assert.match(press.detailTitle ?? '', /press/i);
  assert.deepEqual(press.fields.map(({ value }) => value), ['1 · 20.00 USDC', '1 · 4.00 EURC']);
  const furnace = hud.describeAction({ facility: 'furnace' });
  assert.deepEqual(furnace.fields.map(({ value }) => value), ['1 · 4.00 EURC']);
  const bridge = hud.describeAction({ facility: 'bridge' });
  assert.deepEqual(bridge.fields.map(({ value }) => value), ['1 · 20.00 USDC', '1 · 4.00 EURC']);
  assert.equal(bridge.related().entries[0].action.ref.logIndex, b.idx);
  const vault = hud.describeAction({ facility: 'vault' });
  assert.deepEqual(vault.fields, []);
  assert.match(vault.note ?? '', /no records/i);
});
