import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { bus } from '../src/bus.js';
import { NETS, USDC } from '../src/config.js';
import { getBazaarPairs } from '../src/venue/bazaar/pairs.js';
import { TOKENS } from '../src/venue/venue-tokens.js';
import { coastZ } from '../src/world/world.js';
import { createXmasHarbor } from '../src/season/xmas/harbor.js';

const logs = JSON.parse(readFileSync(new URL('./fixtures/dock/logs.json', import.meta.url)));
const sample = { sampled: true, at: Date.now() };

function harbor(cargoMasts = []) {
  const scene = new Scene();
  const world = { info: { ships: { cargoMasts } } };
  const parade = createXmasHarbor({ scene, world, net: NETS.mainnet });
  const publish = (logs, id = 'dock', data = sample) => bus.emit('season:map-sample', {
    id, sample: data, logs, matched: logs ?? [],
  });
  return { scene, ...parade, publish };
}

test('首采、零变动、撤销和非码头样本没有船只', () => {
  const parade = harbor();
  try {
    parade.publish([logs[2]], 'bazaar');
    parade.publish(undefined);
    parade.publish([logs[2]], 'dock', { sampled: false });
    parade.publish([logs[3], logs[4], { ...logs[2], removed: true }]);
    assert.equal(parade.snapshot().boats.length, 0);
    assert.equal(parade.snapshot().departing.length, 0);
  } finally { parade.dispose(); }
});

test('原始增量按链上顺序入队，采用缓存中的已识别币对且日志去重', () => {
  const cache = getBazaarPairs(NETS.mainnet);
  const eurc = Object.keys(TOKENS).find(token => TOKENS[token].symbol === 'EURC');
  cache.addVerifiedV3(logs[2].address, { token0: USDC, token1: eurc });
  cache.addV4(logs[1].topics[1], { token0: eurc, token1: '0x1000000000000000000000000000000000000000' });
  const parade = harbor();
  try {
    parade.publish([logs[1], logs[2], logs[1]]);
    const boats = parade.snapshot().boats;
    assert.deepEqual(boats.map(boat => boat.ref.tx), [logs[2].transactionHash, logs[1].transactionHash]);
    assert.deepEqual(boats.map(boat => boat.color), ['blue', 'gold']);
    const time = performance.now();
    for (let elapsed = 0; elapsed < 180_000; elapsed += 5500) {
      parade.update(time + elapsed);
      parade.snapshot().boats.forEach(({ position: [x, y, z] }) => {
        assert.ok(y >= -.35 && y <= .35);
        assert.ok(z < coastZ(x) - 26);
      });
    }
  } finally { parade.dispose(); }
});

test('撤出操作优先选同一池的小船，沿外海方向离开并回收实例', () => {
  const parade = harbor();
  try {
    const removeV3 = { ...logs[4], blockNumber: '0x219e3e0' };
    parade.publish([logs[1], logs[2], removeV3]);
    assert.deepEqual(parade.snapshot().boats.map(boat => boat.ref.tx), [logs[1].transactionHash]);
    assert.deepEqual(parade.snapshot().departing.map(boat => boat.ref.tx), [logs[2].transactionHash]);
    const time = performance.now();
    parade.update(time);
    const before = parade.snapshot().departing[0].position;
    parade.update(time + 5000);
    const after = parade.snapshot().departing[0].position;
    assert.ok(after[2] < before[2] - 10);
    parade.update(time + 25_000);
    assert.equal(parade.snapshot().departing.length, 0);
  } finally { parade.dispose(); }
});

test('船队与驶离实例合计上限三十，关闭立即移除场景与监听', () => {
  const parade = harbor([[new Vector3(775, 50, -1025), new Vector3(988, 26, -1025)]]);
  try {
    const additions = Array.from({ length: 33 }, (_, index) => ({ ...logs[2], logIndex: '0x' + (30 + index).toString(16) }));
    parade.publish(additions);
    assert.equal(parade.snapshot().boats.length, 30);
    assert.equal(parade.snapshot().boats.at(-1).ref.logIndex, 62);
    assert.equal(parade.snapshot().mastStrings, 1);
    parade.publish([{ ...logs[4], blockNumber: '0x219e3e0' }]);
    assert.equal(parade.snapshot().boats.length + parade.snapshot().departing.length, 30);
    parade.publish([logs[1]]);
    assert.equal(parade.snapshot().boats.length + parade.snapshot().departing.length, 30);
    parade.dispose();
    assert.equal(parade.scene.children.length, 0);
    parade.publish([logs[2]]);
    assert.equal(parade.snapshot().boats.length, 0);
  } finally { parade.dispose(); }
});
