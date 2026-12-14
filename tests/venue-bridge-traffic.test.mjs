import assert from 'node:assert/strict';
import test from 'node:test';
import { createBridgeTraffic, bridgeLane } from '../src/venue/bridge/traffic.js';
import { placeSummary, pulseValues } from '../src/world/readouts.js';
import '../src/world/i18n-city-common.js';

test('链名对应独立车道，双向共用车道编号，本链走独立通道', () => {
  const lanes = [0, 6, 5, 3, 7];
  assert.deepEqual([...lanes, 'other', 26, 99].map(lane => bridgeLane(lane, lanes)), [0, 1, 2, 3, 4, 5, 6, 5]);
  assert.equal(bridgeLane(6, [5, 6]), 1);
  assert.equal(bridgeLane(6, [6, 5]), 0);
});

test('排队保留超出上限的车次，跳过回放并保持顺序', () => {
  const traffic = createBridgeTraffic(40);
  const actions = Array.from({ length: 42 }, (_, id) => ({ id, animate: id !== 0 }));
  traffic.add(actions);
  for (let i = 0; i < 40; i++) traffic.next();
  assert.equal(traffic.active.length, 40);
  assert.equal(traffic.queued, 1);
  assert.equal(traffic.next(), undefined);
  traffic.active.shift();
  assert.equal(traffic.next().action.id, 41);
  traffic.clear();
  assert.equal(traffic.active.length, 0);
  assert.equal(traffic.queued, 0);
});

test('桥的悬停卡和底栏来自同一实测速率', () => {
  const data = { heat: { bridge: { rate: 2.34 } } };
  assert.match(placeSummary({ id: 'bridge' }, data), /2\.3/);
  assert.deepEqual(pulseValues(data).at(-1), { value: '2.3', unit: '/min' });
});
