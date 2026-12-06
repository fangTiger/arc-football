import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NETS, USDC, USDC_NATIVE_LOG } from '../src/config.js';
import { buildL0Filter, REGISTRY } from '../src/city/registry.js';
import { RPC_RESPONSE_LIMIT } from '../src/chain/rpc.js';
import { createBackfill } from '../src/venue/backfill.js';
import { replay, runRules } from '../src/venue/rules.js';

const mintFixture = JSON.parse(readFileSync(new URL('./fixtures/city/mint.json', import.meta.url)));
const burnFixture = JSON.parse(readFileSync(new URL('./fixtures/city/burn.json', import.meta.url)));
const hash = n => '0x' + n.toString(16).padStart(64, '0');
const minter = '0x' + 'ab'.repeat(20);
const event = (idx, amount, kind = 'mint', symbol = 'USDC', address = minter) => ({
  hash: hash(1), idx, block: 1, kind,
  payload: { amount, amountRaw: BigInt(Math.round(amount * 1e6)), symbol, minter: address, to: minter, from: minter },
});
const input = (events, now = 60_000) => ({ events, now });

test('角色表冻结且只在主网有记录，所有角色地址均排除在 L0 外', async () => {
  const { ROLES } = await import('../src/city/registry.js');
  assert.deepEqual(Object.entries(ROLES.mainnet), [
    ['0x28b5a0e9c621a5badaa536219b3a228c8168cf5d', { role: 'cctp', name: 'TokenMessengerV2' }],
    ['0x81d40f21f12a8f0e3252bccb954d722d4c464b64', { role: 'cctp', name: 'MessageTransmitterV2' }],
    ['0x77777777dcc4d5a8b6e418fd04d8997ef11000ee', { role: 'gateway', name: 'GatewayWallet' }],
    ['0x2222222d7164433c4c09b0b0d809a9b52c04c205', { role: 'gateway', name: 'GatewayMinter' }],
  ]);
  assert.deepEqual(ROLES.testnet, {});
  for (const net of Object.values(NETS)) {
    assert.ok(Object.isFrozen(ROLES[net.key]));
    assert.ok(buildL0Filter(net).every(filter => filter.address.every(address => !Object.hasOwn(ROLES.mainnet, address))));
  }
  assert.ok(Object.isFrozen(ROLES) && Object.values(ROLES.mainnet).every(Object.isFrozen));
});

test('25 万铸造产生 12 枚硬币，销毁记录火焰公式，欧元币动作独立', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { reduce, initialState } = createMintRules();
  const { actions } = runRules(reduce, initialState, input([event(0, 250_000), event(1, 1000, 'burn', 'EURC')]));
  assert.equal(actions.length, 2);
  assert.equal(actions[0].type, 'press');
  assert.equal(actions[0].coins, 12);
  assert.match(actions[0].reason, /⌈log10 250000⌉ × 2 = 12/);
  assert.equal(actions[0].supplyReason, 'pending');
  assert.equal(actions[1].type, 'furnace');
  assert.equal(actions[1].symbol, 'EURC');
  assert.equal(actions[1].flame, 1.15 * 3);
  assert.match(actions[1].reason, /1\.15 × log10 1000/);
  assert.equal(runRules(reduce, undefined, input([event(2, 1e12)])).actions[0].coins, 20);
});

test('优先消费复合事件，且回填与实时重复日志只算一次', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { reduce } = createMintRules();
  const compound = { ...event(0, 250_000), backfilled: true };
  compound.payload.crossChecked = true;
  const raw = { ...event(0, 250_000, 'usdc.mint'), backfilled: true };
  const first = runRules(reduce, undefined, input([raw, compound]));
  const second = runRules(reduce, first.state, input([event(0, 250_000)]));
  assert.equal(first.actions.length, 1);
  assert.equal(first.actions[0].crossChecked, true);
  assert.equal(first.actions[0].animate, false);
  assert.deepEqual(second.actions, []);
  assert.equal(second.state.shift.totals.USDC.mintCount, 1);
});

test('真实 Mint/Burn 样本回放两次动作完全一致', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { adaptMintBackfill } = await import('../src/venue/mint/config.js');
  const { reduce } = createMintRules();
  const fixtures = [mintFixture, burnFixture].map(({ logs }) => ({
    events: adaptMintBackfill(logs, { net: NETS.mainnet }), now: Number(logs[0].blockTimestamp) * 1000,
  }));
  const actions = replay(reduce, fixtures);
  assert.deepEqual(actions, replay(reduce, fixtures));
  assert.deepEqual(actions.map(action => [action.type, action.ref.logIndex]), [['press', 3], ['furnace', 0x13], ['furnace', 0x2a]]);
  assert.ok(actions.every(action => action.crossChecked && !action.animate));
});

test('净发行 +722,200 USDC，EURC 不混算，换班后累计保持', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { reduce } = createMintRules();
  const first = runRules(reduce, undefined, input([
    event(0, 1_862_400), event(1, 1_140_200, 'burn'), event(2, 4, 'mint', 'EURC'),
  ])).state;
  assert.equal(first.shift.totals.USDC.net, 722_200);
  assert.equal(first.totals.USDC.net, 722_200);
  assert.equal(first.totals.EURC.net, 4);
  const { state } = runRules(reduce, first, input([], 600_000));
  assert.equal(state.shift.totals.USDC.net, 0);
  assert.deepEqual(state.totals, first.totals);
  assert.equal(first.shift.totals.USDC.net, 722_200);
});

test('相同 minter 编号跨班次稳定，官方地址使用角色名称且不占编号', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { ROLES } = await import('../src/city/registry.js');
  const { reduce } = createMintRules();
  const known = Object.keys(ROLES.mainnet)[0];
  const actions = replay(reduce, [
    input([event(0, 100, 'mint', 'USDC', known), event(1, 100)]),
    input([event(2, 100, 'mint', 'USDC', minter.toUpperCase())], 600_000),
    input([event(3, 100)], 1_200_000),
  ]);
  assert.deepEqual(actions.map(action => action.minterLabel), [
    'TokenMessengerV2', '未知铸造方 #1', '未知铸造方 #1', '未知铸造方 #1',
  ]);
  const testnet = createMintRules({ net: NETS.testnet });
  assert.equal(runRules(testnet.reduce, undefined, input([event(0, 100, 'mint', 'USDC', known)])).actions[0].minterLabel,
    '未知铸造方 #1');
});

test('曲线、最近动作和去重窗口有界，保留最新累计值', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { reduce } = createMintRules({ dedupeSize: 2_050 });
  const events = Array.from({ length: 2_051 }, (_, i) => event(i, 1));
  const { state } = runRules(reduce, undefined, input([...events, events[0]]));
  assert.equal(state.seenRefs.length, 2_050);
  assert.equal(state.recentActions.length, 50);
  assert.equal(state.curve.length, 2_000);
  assert.equal(state.curve.at(-1).USDC, 2_051);
});

test('进场只回填一次，按观测出块间隔请求两种代币，日志进入同一规则', async () => {
  const { createMintBackfill } = await import('../src/venue/mint/config.js');
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const net = NETS.mainnet;
  const first = Number(mintFixture.logs[0].blockTimestamp) * 1000;
  const now = Number(burnFixture.logs[0].blockTimestamp) * 1000;
  const calls = [];
  const read = createBackfill({
    bucket: () => ({ acquire: async priority => assert.equal(priority, 'backfill') }),
    rpc: async (_url, method, [filter]) => {
      assert.equal(method, 'eth_getLogs');
      calls.push(filter);
      return [...burnFixture.logs, ...mintFixture.logs].filter(log =>
        filter.address.includes(log.address) && (!filter.topics || filter.topics[0].includes(log.topics[0])) &&
        Number(log.blockNumber) >= Number(filter.fromBlock) && Number(log.blockNumber) <= Number(filter.toBlock));
    },
  });
  const fill = createMintBackfill({ read, now: () => now });
  const head = Number(burnFixture.logs[0].blockNumber);
  const promise = fill({ net, head, blockSeconds: 0.5 });
  assert.equal(fill({ net, head, blockSeconds: 1 }), promise);
  const { events, requests } = await promise;
  // 有跨链证据查询时按 600 块分页：2 页 × 2 个过滤条件。
  assert.equal(requests, 4);
  assert.equal(calls.length, 4);
  assert.equal(Number(calls.at(-1).fromBlock), head - 1_199);
  assert.equal(calls[1].address.length, 4);
  // 证据查询只取判定原因用的 5 个事件。
  assert.equal(calls[1].topics[0].length, 5);
  assert.equal(calls[0].address.length, 2);
  assert.ok(calls[0].address.includes(USDC));
  assert.ok(!calls[0].address.includes(USDC_NATIVE_LOG));
  assert.deepEqual(calls[0].topics[0].map(topic => REGISTRY.mainnet.events[topic]).sort(), ['Burn', 'Mint']);
  assert.equal(events[0].blockTime, first);
  assert.equal(events[0].payload.reason, 'cctp-in');
  assert.equal(events[1].blockTime, now);
  const { reduce } = createMintRules();
  const { actions, state } = runRules(reduce, undefined, input(events, now));
  assert.deepEqual(actions.map(action => [action.type, action.animate]), [['press', false], ['furnace', false], ['furnace', false]]);
  assert.ok(state.totals.USDC.minted > 0);
  assert.ok(state.totals.USDC.burned > 0);
  assert.equal(state.recentActions.length, 3);
  assert.equal(state.curve.length, 3);
});

test('空回填记录零条的原因，计入区块头与日志请求', async () => {
  const { createMintBackfill } = await import('../src/venue/mint/config.js');
  const read = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async (_url, method, _params, _timeout, onBytes) => {
      onBytes(method === 'eth_blockNumber' ? 48 : 36);
      return method === 'eth_blockNumber' ? '0x100' : [];
    },
  });
  const result = await createMintBackfill({ read })({ net: NETS.mainnet });
  assert.deepEqual(result, {
    events: [], requests: 3, bytes: 120, truncated: false, emptyReason: 'no-logs',
  });
});

test('后到的回填按时间插入曲线并保留实时动作，旧班次事件计入本页', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { reduce } = createMintRules();
  const live = { ...event(1, 20), blockTime: 610_000 };
  const older = { ...event(0, 50), blockTime: 590_000, backfilled: true };
  const first = runRules(reduce, undefined, input([live], 615_000));
  const { state } = runRules(reduce, first.state, input([older], 620_000));
  assert.deepEqual(state.curve.map(point => [point.at, point.USDC]), [[590_000, 50], [610_000, 70]]);
  assert.deepEqual(state.recentActions.map(action => action.at), [590_000, 610_000]);
  assert.equal(state.shift.totals.USDC.net, 20);
  assert.equal(state.totals.USDC.net, 70);
});

test('造币厂回填超过 60 KB 时在解析前截断响应，且不续读', async t => {
  const { createMintBackfill } = await import('../src/venue/mint/config.js');
  let cancelled = false, requests = 0;
  const header = new TextEncoder().encode('{"jsonrpc":"2.0","result":["');
  const oversized = new Uint8Array(60_000).fill(97);
  t.mock.method(globalThis, 'fetch', async () => {
    requests++;
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(header); controller.enqueue(oversized); controller.enqueue(header); controller.close(); },
      cancel() { cancelled = true; },
    }));
  });
  const fill = createMintBackfill({
    read: createBackfill({ bucket: () => ({ acquire: async () => {} }) }), now: () => 0,
  });
  const response = await fill({ net: NETS.mainnet, head: 10_000, blockSeconds: 0.2 });
  assert.deepEqual(response, { bytes: 60_000, requests: 1, truncated: true, events: [], emptyReason: 'byte-limit' });
  assert.equal(requests, 1);
  assert.equal(cancelled, true);
});

test('不足 1 个代币的铸造和销毁仍然看得见：至少 1 枚硬币、火焰至少 0.3 米', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { reduce, initialState } = createMintRules();
  const { actions } = reduce(initialState, input([event(1, 0.25), event(2, 0.05, 'burn')]));
  const press = actions.find(a => a.type === 'press');
  const furnace = actions.find(a => a.type === 'furnace');
  assert.equal(press.coins, 1);
  assert.match(press.reason, /^max\(1, /);
  assert.equal(furnace.flame, 0.3);
  assert.match(furnace.reason, /^max\(0\.3, /);
});

test('补发原因更新流水与当前班次详情，保留证据且不重复入账或播放', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { reasonForAction } = await import('../src/venue/mint/reasons.js');
  const { reduce } = createMintRules();
  const initial = runRules(reduce, undefined, input([event(1, 100)]));
  const [action] = initial.actions;
  const evidence = [{ role: 'cctp', address: '0x28b5a0e9c621a5badaa536219b3a228c8168cf5d', logIndex: 14 }];
  const next = runRules(reduce, initial.state, input([
    { kind: 'supply.reason', ref: action.ref, reason: 'cctp-in', evidence },
  ]));
  assert.equal(next.actions.length, 0);
  assert.equal(initial.state.recentActions[0].supplyReason, 'pending');
  assert.equal(next.state.recentActions[0].supplyReason, 'cctp-in');
  assert.equal(next.state.shift.actions[0].supplyReason, 'cctp-in');
  assert.deepEqual(reasonForAction(action, next.state), { reason: 'cctp-in', evidence });
  assert.equal(next.state.totals.USDC.mintCount, 1);
});

test('造币厂回填在同一时间页读取跨链地址，证据缺页时标记未识别', async () => {
  const { createMintBackfill } = await import('../src/venue/mint/config.js');
  const [mint] = mintFixture.logs.filter(log => REGISTRY.mainnet.events[log.topics[0]] === 'Mint');
  const { address, blockNumber, blockTimestamp, transactionHash } = mint;
  const calls = [];
  const read = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async (_url, method, [filter], _timeout, onBytes, remaining) => {
      calls.push([filter, remaining]);
      if (filter.address.length === 4) {
        const error = new Error('超过字节上限');
        error.code = RPC_RESPONSE_LIMIT;
        throw error;
      }
      onBytes(500);
      return Number(filter.toBlock) === Number(blockNumber) ? [{ ...mint, address, blockTimestamp, transactionHash }] : [];
    },
  });
  const fill = createMintBackfill({ read, now: () => Number(blockTimestamp) * 1000 });
  const result = await fill({ net: NETS.mainnet, head: Number(blockNumber) });
  assert.equal(result.events[0].payload.reason, 'backfill');
  assert.equal(result.bytes, 60_000);
  assert.equal(calls[1][0].address.length, 4);
  assert.equal(calls[1][0].topics[0].length, 5);
  assert.equal(calls[1][0].fromBlock, calls[0][0].fromBlock);
  assert.equal(calls[1][0].toBlock, calls[0][0].toBlock);
  assert.equal(calls[1][1], 59_500);
});

test('同批总线结果可升级已入账的回填记录，同时保留可靠证据', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { reduce } = createMintRules();
  const incoming = event(7, 150_000);
  const first = runRules(reduce, undefined, input([{ ...incoming, backfilled: true,
    payload: { ...incoming.payload, reason: 'backfill' } }]));
  const evidence = [{ address: minter, role: 'cctp', logIndex: 8 }];
  const next = runRules(reduce, first.state, input([{ ...incoming,
    payload: { ...incoming.payload, reason: 'cctp-in', evidence } }]));
  const [refreshed] = next.state.recentActions;
  assert.equal(refreshed.supplyReason, 'cctp-in');
  assert.deepEqual(refreshed.supplyEvidence, evidence);
  assert.equal(next.actions.length, 0);
  assert.equal(next.state.totals.USDC.mintCount, 1);
  const later = runRules(reduce, next.state, input([
    { kind: 'supply.reason', ref: refreshed.ref, reason: 'other', evidence: [] },
  ]));
  assert.equal(later.state.recentActions[0].supplyReason, 'cctp-in');
});

test('跨链回填请求失败时保留已读代币记录及字节计数', async () => {
  const { createMintBackfill } = await import('../src/venue/mint/config.js');
  const [mint] = mintFixture.logs.filter(log => REGISTRY.mainnet.events[log.topics[0]] === 'Mint');
  const read = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async (_url, _method, [filter], _timeout, onBytes) => {
      const evidence = filter.address.length === 4;
      onBytes(evidence ? 40 : 500);
      if (!evidence) return [mint];
      throw Object.assign(new Error('跨链日志不可用'), { code: -32005 });
    },
  });
  const now = Number(mint.blockTimestamp) * 1000;
  const result = await createMintBackfill({ read, now: () => now })({
    net: NETS.mainnet, head: Number(mint.blockNumber),
  });
  assert.equal(result.events[0].payload.reason, 'backfill');
  assert.equal(result.companionFailed, true);
  assert.equal(result.truncated, true);
  assert.equal(result.requests, 2);
  assert.equal(result.bytes, 540);
});

test('零金额不生成流水，最小正额仍可在摘要读出', async () => {
  const { createMintRules } = await import('../src/venue/mint/rules.js');
  const { mintHud } = await import('../src/venue/mint/hud.js');
  const { reduce } = createMintRules();
  const { state } = reduce(undefined, input([event(0, 0), event(1, .000001)]));
  const { actions } = mintHud({ state, period: { start: 0, end: 600_000 } }, {
    reasonFor: () => ({ reason: 'other', evidence: [] }), merged() {}, roles: {},
  });
  assert.equal(actions.length, 1);
  assert.match(actions[0].label, /\+0\.000001 USDC/);
});
