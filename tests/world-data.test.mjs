import test from 'node:test';
import assert from 'node:assert/strict';
import { placeForKind, districtHeat, occupancy, signLevel, admitPoint, enqueueHalo, takeHalo, hoverNumbers, fogLevel } from '../src/world/data.js';

test('事件映射及城区按场所平均', () => {
  assert.deepEqual(['usdc.transfer','fx.settle','eurc.transfer','mint','burn','x402','whale','unknown'].map(placeForKind),
    ['stadium','fx','fx','mint','mint','vending','lighthouse',null]);
  const { districts, places } = districtHeat({ mint: { ratio: 2 }, burn: { ratio: 4 }, 'fx.settle': { ratio: 1 } });
  assert.equal(places.mint, 3);
  assert.equal(districts.finance, 2);
  assert.equal(districts.harbor, 1);
});
test('入住率、招牌与雾的边界', () => {
  assert.deepEqual([0,.5,1.25,2,5].map(occupancy), [.3,.3,.44999999999999996,.6,.6]);
  assert.deepEqual([0,.5,1,1.5,2].map(signLevel), [0,1,2,3,4]);
  assert.deepEqual([.49,.5,.8,.81].map(x => fogLevel(Array(10).fill(x))), [0,1,1,2]);
  assert.equal(fogLevel([.8]), null);
});
test('光点按地点节流并保证全屏上限', () => {
  assert.equal(admitPoint('mint', 299, { mint: 0 }, 0), false);
  assert.equal(admitPoint('mint', 300, { mint: 0 }, 119), true);
  assert.equal(admitPoint('fx', 300, {}, 120), false);
});
test('光环先到先播，剩余事件按重要度排队', () => {
  let queue = enqueueHalo([], { kind: 'fx.settle' });
  assert.equal(takeHalo(queue, 0, -Infinity).event.kind, 'fx.settle');
  queue = enqueueHalo([], { kind: 'whale', payload: { amount: 999999 } });
  assert.equal(queue.length, 0);
  queue = enqueueHalo(queue, { kind: 'whale', payload: { amount: 1000000 } });
  assert.equal(takeHalo(queue, 9999, 0).event, null);
  assert.equal(takeHalo(queue, 6000, 0, true).event.kind, 'whale');
  assert.equal(takeHalo(queue, 10000, 0).event.kind, 'whale');
});
test('悬停数字使用实测速率、成交和区块', () => {
  assert.deepEqual(hoverNumbers('mint', { heat: { mint: { rate: 2.34 }, burn: { rate: 0 } } }), { mint: 2.34, burn: 0 });
  assert.deepEqual(hoverNumbers('fx', { settle: { rate: 1.08 }, settleAt: 0 }, 240000), { rate: 1.08, minutes: 4 });
  assert.deepEqual(hoverNumbers('clock', { feed: { head: 42 } }), { head: 42 });
  assert.equal(hoverNumbers('bridge', {}), null);
});

test('夜市和钥匙铺可以进入室内', async () => {
  const { LAYOUT } = await import('../src/world/catalog.js');
  assert.deepEqual(LAYOUT.filter(place => ['bazaar', 'keys'].includes(place.id)).map(place => place.status), ['live', 'live']);
});
