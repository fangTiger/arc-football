import { test } from 'node:test';
import assert from 'node:assert/strict';
import { footprint } from '../src/city/footprint.js';
import { createAccumulator } from '../src/graph/accumulate.js';
import { REGISTRY } from '../src/city/registry.js';
import { V4_MANAGER } from '../src/venue/bazaar/filters.js';
import { GOLD_POOLS } from '../src/venue/gold/filters.js';
import { POST_CONTRACTS } from '../src/venue/post/filters.js';
import { NETS, USDC, ZERO } from '../src/config.js';

const center = '0x' + 'a'.repeat(40), other = '0x' + 'b'.repeat(40);
const fx = Object.keys(REGISTRY.mainnet.contracts).find(addr => REGISTRY.mainnet.contracts[addr].role === 'fx');
const bridge = Object.keys(REGISTRY.mainnet.bridge.contracts).filter(addr => REGISTRY.mainnet.bridge.contracts[addr].role === 'cctp');
const vault = Object.keys(REGISTRY.mainnet.bridge.contracts).filter(addr => REGISTRY.mainnet.bridge.contracts[addr].role === 'gateway');
const transfer = (from, to, block, amount) => ({ from, to, block, amount, id: block, idx: 0 });
const total = (count, amount) => ({ count, amount });

test('跨链铸造到账与汇兑支出各归其场所，零地址销毁计为转出', () => {
  const acc = createAccumulator(center);
  acc.add([transfer(ZERO, center, 20, 1000), transfer(center, fx, 30, 500)]);
  assert.deepEqual(footprint(acc.snapshot().counterparties, NETS.mainnet, center), [
    { id: 'fx', sent: total(1, 500), received: total(0, 0), lastBlock: 30, parties: [fx] },
    { id: 'mint', sent: total(0, 0), received: total(1, 1000), lastBlock: 20, parties: [ZERO] },
  ]);
  acc.add([transfer(center, ZERO, 10, 25)]);
  assert.deepEqual(footprint(acc.snapshot().counterparties, NETS.mainnet, center).find(place => place.id === 'mint'),
    { id: 'mint', sent: total(1, 25), received: total(1, 1000), lastBlock: 20, parties: [ZERO] });
});

test('各合约按场所汇总笔数和金额，按最近区块排序并把体育场放最后', () => {
  const groups = [['bridge', bridge], ['vault', vault], ['bazaar', [V4_MANAGER]], ['gold', GOLD_POOLS], ['post', Object.values(POST_CONTRACTS)]];
  const acc = createAccumulator(center);
  const events = groups.flatMap(([, parties], i) => parties.flatMap((addr, j) => [
    transfer(center, addr, 100 * (i + 1) + j, 0.1), transfer(addr, center, 100 * (i + 1) + 10 + j, 0.2),
  ]));
  acc.add([transfer(center, other, 900, 9), ...events]);
  const { counterparties } = acc.snapshot();
  assert.deepEqual(footprint(counterparties, NETS.mainnet, center), groups.map(([id, parties], i) => ({
    id, sent: total(parties.length, parties.length / 10), received: total(parties.length, parties.length / 5),
    lastBlock: 100 * (i + 1) + 9 + parties.length, parties,
  })).reverse().concat({ id: 'stadium', sent: total(1, 9), received: total(0, 0), lastBlock: 900, parties: [other] }));
});

test('中心地址的自转账不计入场所，即使中心本身是已登记合约', () => {
  const acc = createAccumulator(fx);
  acc.add([transfer(fx, fx, 20, 9), transfer(fx, other, 10, 3)]);
  assert.deepEqual(footprint(acc.snapshot().counterparties, NETS.mainnet, fx), [
    { id: 'stadium', sent: total(1, 3), received: total(0, 0), lastBlock: 10, parties: [other] },
  ]);
  assert.deepEqual(footprint([], NETS.mainnet), []);
});

test('测试网保留零地址口径，主网专用合约和没有场所角色的代币归体育场', () => {
  const parties = [...bridge, ...vault, fx, V4_MANAGER, ...GOLD_POOLS, ...Object.values(POST_CONTRACTS), USDC];
  const acc = createAccumulator(center);
  acc.add([transfer(ZERO, center, 50, 10), ...parties.map((addr, i) => transfer(center, addr, 51 + i, 1))]);
  assert.deepEqual(footprint(acc.snapshot().counterparties, NETS.testnet, center), [
    { id: 'mint', sent: total(0, 0), received: total(1, 10), lastBlock: 50, parties: [ZERO] },
    { id: 'stadium', sent: total(parties.length, parties.length), received: total(0, 0), lastBlock: 50 + parties.length, parties },
  ]);
});
