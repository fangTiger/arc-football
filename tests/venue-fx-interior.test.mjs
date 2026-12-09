import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classify } from '../src/city/classify.js';
import { assemble } from '../src/city/assemble.js';
import { REGISTRY } from '../src/city/registry.js';
import { createFxRules } from '../src/venue/fx/rules.js';

const { logs } = JSON.parse(readFileSync(new URL('./fixtures/city/fx-lifecycle.json', import.meta.url)));
const raw = logs.map(log => classify(log, REGISTRY.mainnet)).filter(Boolean);
const [settlement] = assemble(raw).events.filter(event => event.kind === 'fx.settle');

test('设备仅响应实时结算，即使状态日志已把交易送至第四柜台', async () => {
  const { settlementCounter } = await import('../src/venue/fx/settlement-props.js');
  const { reduce } = createFxRules();
  const now = settlement.blockTime;
  const status = raw.find(row => row.kind === 'fx.step5' && row.payload.newStatus === 2 &&
    row.payload.tradeId === settlement.payload.tradeIds[0]);
  const staged = reduce(undefined, { events: [status], now });
  assert.equal(staged.actions[0].counter, 4);
  assert.deepEqual(staged.actions.map(settlementCounter), [null]);

  const settled = reduce(staged.state, { events: [settlement], now });
  assert.deepEqual(settled.actions.map(settlementCounter), [3]);
  const replay = reduce(settled.state, { events: [], now: now + 180_000 });
  assert.deepEqual(replay.actions.map(settlementCounter), [null]);
  const historical = reduce(staged.state, { events: [{ ...settlement, backfilled: true }], now });
  assert.deepEqual(historical.actions.map(settlementCounter), [null]);
});

test('滚轮与凭条在一秒内完成，空闲时归位', async () => {
  const { counterEquipmentPose } = await import('../src/venue/fx/settlement-props.js');
  assert.deepEqual(counterEquipmentPose(-1), { angle: 0, feed: 0, drop: 0 });
  assert.equal(counterEquipmentPose(100).feed, 0);
  assert.ok(counterEquipmentPose(100).angle > 0);
  assert.ok(counterEquipmentPose(550).feed > 0);
  assert.equal(counterEquipmentPose(950).feed, 1);
  assert.ok(counterEquipmentPose(950).drop > 0);
  assert.deepEqual(counterEquipmentPose(1000), { angle: 0, feed: 0, drop: 0 });
});
