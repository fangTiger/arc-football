import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keccak256, toBytes } from 'viem';
import * as registry from '../src/city/registry.js';
import { createCityCore } from '../src/city/bus.js';
import { NETS } from '../src/config.js';

const { logs } = JSON.parse(readFileSync(new URL('./fixtures/city/bridge.json', import.meta.url), 'utf8'));
const signatures = [
  'DepositForBurn(address,uint256,address,bytes32,uint32,bytes32,bytes32,uint256,uint32,bytes)',
  'MintAndWithdraw(address,uint256,address,uint256)',
  'MessageReceived(address,uint32,bytes32,bytes32,uint32,bytes)',
  'MessageSent(bytes)',
  'GatewayBurned(address,address,bytes32,uint32,bytes32,address,uint256,uint256,uint256,uint256)',
  'Deposited(address,address,address,uint256)',
  'BatchProcessed(bytes32,address,address)',
  'AttestationUsed(address,address,bytes32,uint32,bytes32,bytes32,uint256)',
];
const topics = Object.fromEntries(signatures.map(signature => [signature.split('(')[0], keccak256(toBytes(signature))]));
const word = n => BigInt(n).toString(16).padStart(64, '0');
const source = name => logs.find(log => log.topics[0] === topics[name]);
function replaceWord(data, i, value) {
  const start = 2 + i * 64;
  return data.slice(0, start) + word(value) + data.slice(start + 64);
}
function replay(input) {
  const core = createCityCore(NETS.mainnet);
  return { ...core.ingest(input, 0).cityEvents, status: core.state };
}

test('八个完整 topic0 可由签名重新计算，跨链地址独立于首批查询', () => {
  const { BRIDGE, CCTP_DOMAINS, buildBridgeFilter, buildL0Filter } = registry;
  assert.equal(Object.keys(BRIDGE.events).length, 8);
  for (const [name, hash] of Object.entries(topics)) assert.equal(BRIDGE.events[hash].name, name);
  assert.equal(Object.keys(CCTP_DOMAINS).length, 32);
  assert.equal(CCTP_DOMAINS[4], 'Noble');
  assert.equal(CCTP_DOMAINS[6], 'Base');
  const bridge = buildBridgeFilter(NETS.mainnet);
  assert.deepEqual(Object.keys(bridge), ['address']);
  assert.deepEqual(new Set(bridge.address), new Set(Object.keys(registry.ROLES.mainnet)));
  assert.equal(buildBridgeFilter(NETS.testnet), null);
  assert.ok(buildL0Filter(NETS.mainnet)[0].address.every(address => !bridge.address.includes(address)));
});

test('真实样本无无效日志，四种跨链来源均生成车辆并保留时间和方向', () => {
  assert.equal(logs.length, 89);
  const { raw, compound, status } = replay(logs);
  assert.equal(status.dropped.invalid, 0);
  assert.equal(status.counts['bridge.Deposited'], 4);
  assert.ok(status.counts['bridge.BatchProcessed'] > 0);
  assert.ok(status.counts['bridge.MessageSent'] > 0);
  const names = ['DepositForBurn', 'MintAndWithdraw', 'GatewayBurned', 'AttestationUsed'];
  for (const name of names) {
    const records = raw.filter(event => event.kind === 'bridge.' + name);
    assert.ok(records.length);
    for (const record of records) {
      const vehicle = compound.find(event => event.kind === 'bridge' && event.idx === record.idx && event.hash === record.hash);
      assert.ok(vehicle?.payload.amount > 0, name);
      assert.ok(Number.isInteger(vehicle.payload.domain), name);
      assert.ok(['in', 'out'].includes(vehicle.payload.direction), name);
      assert.equal(typeof vehicle.blockTime, 'number');
    }
  }
  for (const [name, direction] of [['MintAndWithdraw', 'in'], ['DepositForBurn', 'out']]) {
    const rawEvent = raw.find(event => event.kind === 'bridge.' + name);
    const supply = compound.find(event => event.hash === rawEvent.hash && event.kind === (direction === 'in' ? 'mint' : 'burn'));
    assert.equal(supply.payload.reason, 'cctp-' + direction);
    const vehicle = compound.find(event => event.hash === rawEvent.hash && event.kind === 'bridge');
    assert.deepEqual(vehicle.payload.supplyRef, { tx: supply.hash, logIndex: supply.idx });
    assert.equal(supply.payload.evidence[0].logIndex, rawEvent.idx);
  }
});

test('快速转出按六位小数解码，转出交易为同额销毁匹配原因', () => {
  const deposit = source('DepositForBurn');
  const amountRaw = 5_000_000_000n;
  const data = replaceWord(replaceWord(deposit.data, 0, amountRaw), 2, 6);
  const burn = logs.find(log => log.transactionHash === deposit.transactionHash && registry.REGISTRY.mainnet.events[log.topics[0]] === 'Burn');
  const { compound } = replay([{ ...deposit, data, topics: [...deposit.topics.slice(0, 3), '0x' + word(1000)] },
    { ...burn, data: '0x' + word(amountRaw) }]);
  const { direction, protocol, vehicle, chain, amount } = compound.find(e => e.kind === 'bridge').payload;
  assert.deepEqual({ direction, protocol, vehicle, chain, amount }, {
    direction: 'out', protocol: 'cctp', vehicle: 'sports', chain: 'Base', amount: 5000,
  });
  assert.equal(compound.find(e => e.kind === 'burn').payload.reason, 'cctp-out');
});

test('非 EVM 地址保留完整 bytes32 并标记，未知域及未定义档位可安全展示', () => {
  const deposit = source('DepositForBurn');
  const recipient = '0x' + 'f1'.repeat(32);
  const data = replaceWord(replaceWord(deposit.data, 1, recipient), 2, 5);
  const [solana] = replay([{ ...deposit, data }]).compound;
  assert.deepEqual(solana.payload.recipient, { address: recipient, nonEvm: true });
  assert.equal(solana.payload.chain, 'Solana');
  const [unknown] = replay([{ ...deposit, data: replaceWord(data, 2, 99),
    topics: [...deposit.topics.slice(0, 3), '0x' + word(1500)] }]).compound;
  assert.equal(unknown.payload.chain, '域 99');
  assert.equal(unknown.payload.vehicle, 'truck');
  assert.equal(unknown.payload.undefinedFinality, true);
});

test('孤立消息、缺消息的铸造和非 USDC 各自走独立路径', () => {
  const mint = source('MintAndWithdraw'), message = source('MessageReceived');
  const single = replay([mint]);
  assert.equal(single.compound[0].payload.partial, true);
  assert.equal(single.compound[0].payload.vehicle, 'truck');
  assert.equal(single.compound[0].payload.chain, '未知');
  const orphan = replay([message]);
  assert.equal(orphan.compound.length, 0);
  assert.equal(orphan.status.dropped.messagesOnly, 1);
  const foreign = replay([{ ...mint, topics: [...mint.topics.slice(0, 2), '0x' + word(17)] },
    { ...message, transactionHash: mint.transactionHash, blockNumber: mint.blockNumber }]);
  assert.equal(foreign.compound.length, 0);
  assert.equal(foreign.status.dropped.nonUsdc, 1);
  assert.equal(foreign.status.dropped.messagesOnly, 0);
});

test('跨链 ABI 截断记为无效，而测试网忽略未收录的跨链地址', () => {
  const deposit = source('DepositForBurn');
  assert.equal(replay([{ ...deposit, data: deposit.data.slice(0, -64) }]).status.dropped.invalid, 1);
  const testnet = createCityCore(NETS.testnet);
  assert.deepEqual(testnet.ingest([deposit], 0).cityEvents, { raw: [], compound: [] });
  assert.equal(testnet.state.dropped.unknown, 1);
});

test('快速入城保留接收方实铸金额，另列手续费且不引用手续费铸造', () => {
  const { raw, compound } = replay(logs);
  const incoming = compound.find(event => event.kind === 'bridge' && event.payload.direction === 'in' &&
    event.payload.protocol === 'cctp' && event.payload.feeRaw > 0n);
  const { amountRaw, feeRaw, fee, supplyRef, vehicle, finality } = incoming.payload;
  const primary = raw.find(event => event.kind === 'usdc.mint' && event.hash === supplyRef.tx &&
    event.idx === supplyRef.logIndex);
  const feeMint = raw.find(event => event.kind === 'usdc.mint' && event.hash === incoming.hash &&
    event.payload.amountRaw === feeRaw);
  assert.ok(feeMint);
  assert.notEqual(feeMint.idx, supplyRef.logIndex);
  assert.equal(amountRaw, primary.payload.amountRaw);
  assert.equal(fee, Number(feeRaw) / 1e6);
  assert.equal(vehicle, finality <= 1000 ? 'sports' : 'truck');
});

test('待补原因按区块保留最近 500 条，已结案记录不会被重复补发', () => {
  const sourceMint = logs.find(log => registry.REGISTRY.mainnet.events[log.topics[0]] === 'Mint');
  const core = createCityCore(NETS.mainnet);
  const shuffled = Array.from({ length: 501 }, (_, i) => ({
    ...sourceMint, blockNumber: '0x' + (501 - i).toString(16), transactionHash: '0x' + word(501 - i),
  }));
  core.ingest(shuffled, 0, 0);
  const { compound } = core.ingest([], 12_000, 501).cityEvents;
  assert.equal(compound.length, 500);
  assert.deepEqual(compound[0].ref.tx, '0x' + word(2));
  assert.deepEqual(compound.at(-1).ref.tx, '0x' + word(501));
  assert.ok(compound.every(event => event.kind === 'supply.reason' && event.reason === 'other'));
  assert.deepEqual(core.ingest([], 24_000, 502).cityEvents.compound, []);
});
