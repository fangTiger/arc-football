import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseGate, createRandom, difficulty, gateOptions, runScore, transferDensity, whaleTier } from '../src/minigames/bridge-hold/rules.js';

test('守桥人：种子节奏、升压和喘息可重复', () => {
  const first = createRandom(42), second = createRandom(42);
  assert.deepEqual(Array.from({ length: 20 }, first), Array.from({ length: 20 }, second));
  assert.ok(difficulty(940, 102).health > difficulty(40, 10).health);
  assert.ok(difficulty(940, 102).rate < difficulty(940, 93).rate);
  assert.deepEqual(gateOptions(500, 4, 5), gateOptions(500, 4, 5));
  assert.ok(gateOptions(800, 0, 3)[0].value > gateOptions(0, 0, 3)[0].value);
});

test('守桥人：通过哪一侧只取该侧门，计分叠加距离和击杀', () => {
  const pair = gateOptions(0, 0, 3);
  assert.deepEqual(chooseGate(pair, -1), { kind: 'coins', value: 3 });
  assert.equal(chooseGate(pair, 0), pair[1]);
  assert.equal(runScore(100.9, 12 + 250), 362);
});

test('守桥人：转账速率有上下限，离线使用固定曲线，鲸鱼沿用主网阈值', () => {
  assert.equal(transferDensity(100000, 9, 20), 1.4);
  assert.equal(transferDensity(.001, 9, 20), .75);
  assert.equal(transferDensity(undefined, 9, 20), transferDensity(undefined, 9, 20));
  assert.equal(whaleTier(99_999), null);
  assert.equal(whaleTier(250_000), 'blue');
  assert.equal(whaleTier(1_000_000), 'white');
  assert.equal(whaleTier(10_000_000), 'gold');
});

test('守桥人：桥上车流标签使用中英文玩家文案', async () => {
  const { BRIDGE_COPY } = await import('../src/minigames/bridge-hold/copy.js');
  assert.equal(BRIDGE_COPY.zh.trafficCalm, '桥上车流：平稳');
  assert.equal(BRIDGE_COPY.zh.trafficBusy, '桥上车流：繁忙');
  for (const copy of Object.values(BRIDGE_COPY)) {
    assert.doesNotMatch(JSON.stringify(copy), /离线|主网|offline|mainnet/i);
  }
});
