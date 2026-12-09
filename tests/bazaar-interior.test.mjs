import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInterior } from '../src/venue/bazaar/scene.js';
import { createBazaarRules } from '../src/venue/bazaar/rules.js';

function fixture(t) {
  const drawing = {
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  const context = new Proxy(drawing, { get: (target, key) => target[key] ?? (() => {}) });
  t.mock.method(Date, 'now', () => 10_000);
  const globals = {
    innerWidth: 1440, innerHeight: 900, matchMedia: () => ({ matches: false }),
    document: { createElement: () => ({ getContext: () => context }) },
  };
  for (const [key, value] of Object.entries(globals)) globalThis[key] = value;
  t.after(() => { for (const key of Object.keys(globals)) delete globalThis[key]; });
  const interior = createInterior({ runtime: {}, markTransaction() {}, refreshHud() {} });
  t.after(() => interior.dispose());
  return interior;
}

test('夜市背景在无交易时也有小吃摊蒸汽，且不增加成交和人潮统计', t => {
  const interior = fixture(t);
  interior.apply([], createBazaarRules().initialState, { active: true });
  interior.update(.016, performance.now());
  assert.ok(interior.scene.getObjectByName('bazaar-steam')?.isPoints);
  const { stalls, crowd, sparks, recent } = interior.stats();
  assert.deepEqual({ stalls, crowd, sparks, recent }, { stalls: 0, crowd: 0, sparks: 0, recent: [] });
});

test('夜市只为当前摊位或小摊群内的实时成交播放火花', t => {
  const interior = fixture(t);
  const current = 'current', overflow = 'overflow';
  const next = {
    stalls: [{ pool: current, brightness: 1, trades: [], crowd: 0 }],
    cluster: { pools: [overflow], brightness: 1, crowd: 0 },
    pools: new Map([[overflow, { trades: [] }]]),
    recent: [],
  };
  const trade = { type: 'spark', pool: current, ref: { tx: '0x1', logIndex: 1 }, color: 'warm' };
  interior.apply([trade], next, { active: false });
  interior.apply([
    { ...trade, animate: false },
    { ...trade, type: 'close' },
    { ...trade, pool: 'unmapped' },
  ], next, { active: true });
  assert.equal(interior.stats().sparks, 0);
  interior.apply([trade, { ...trade, pool: overflow }], next, { active: true });
  assert.equal(interior.stats().sparks, 2);
});
