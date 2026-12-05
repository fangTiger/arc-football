import test from 'node:test';
import assert from 'node:assert/strict';
import { ZERO } from '../src/config.js';
import { BRIDGE, LAYOUT } from '../src/world/catalog.js';
import { createLighthouseRules } from '../src/venue/lighthouse/rules.js';
import { buildWatchReport, createLighthousePeriod } from '../src/venue/lighthouse/report.js';

const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40);
const messenger = '0x28b5a0e9c621a5badaa536219b3a228c8168cf5d';
const minter = '0x2222222d7164433c4c09b0b0d809a9b52c04c205';
const gateway = '0x77777777dcc4d5a8b6e418fd04d8997ef11000ee';
const escrow = '0xe2e5f173576b513d994073ccbdacbe027d43dfe6';
const HOUR = 3_600_000;
const start = Date.parse('2026-12-05T18:00:00Z');

function whale(block, at, payload = {}) {
  return {
    kind: 'whale', block, blockTime: at, idx: 0, hash: '0x' + block.toString(16).padStart(64, '0'),
    payload: { from: A, to: B, tier: 'blue', amount: 200_000, amountUsd: 200_000, symbol: 'USDC', estimated: false, ...payload },
  };
}

test('150 万 USDC 转给 TokenMessengerV2，白色光束落到跨链桥', () => {
  const { reduce, initialState } = createLighthouseRules();
  const event = whale(1, start, { to: messenger.toUpperCase(), amount: 1_500_000, amountUsd: 1_500_000, tier: 'white' });
  const { actions: [action] } = reduce(initialState, { events: [event], now: start });
  assert.equal(action.type, 'beam');
  assert.equal(action.tier, 'white');
  assert.equal(action.landing.place, 'bridge');
  assert.deepEqual(action.landing.position, [BRIDGE.pos[0], BRIDGE.y, BRIDGE.pos[1]]);
  assert.match(action.reason, /白档.*收款方为跨链合约 TokenMessengerV2/);
  assert.deepEqual(action.ref, { tx: event.hash, logIndex: event.idx });
});

test('收款方先于付款方，GatewayWallet 落金库，EURC 沿用总线金额和档位', () => {
  const { reduce, initialState } = createLighthouseRules();
  const eurc = { symbol: 'EURC', amount: 95_000, amountUsd: 104_500, estimated: true };
  const events = [
    whale(1, start, { from: messenger, to: escrow, ...eurc }),
    whale(2, start, { from: ZERO, to: gateway }),
    whale(3, start, { from: minter }),
    whale(4, start, { from: ZERO }),
  ];
  const { actions } = reduce(initialState, { events, now: start });
  assert.deepEqual(actions.map(action => action.landing.place), ['fx', 'vault', 'bridge', 'mint']);
  for (const [key, value] of Object.entries(eurc)) assert.equal(actions[0][key], value);
  assert.equal(actions[0].tier, 'blue');
  assert.match(actions[0].reason, /FxEscrow/);
  assert.match(actions[1].reason, /GatewayWallet/);
});

test('普通地址的蓝色光束扫向灯塔朝海一侧 600–1200 米，重复回放落点相同', () => {
  const { reduce, initialState } = createLighthouseRules();
  const event = whale(2, start);
  const input = { events: [event], now: start };
  const { actions: [action] } = reduce(initialState, input);
  assert.deepEqual(reduce(initialState, input).actions[0].landing, action.landing);
  assert.equal(action.tier, 'blue');
  assert.equal(action.landing.place, 'sea');
  const [x, y, z] = action.landing.position;
  const [originX, originZ] = LAYOUT.find(({ id }) => id === 'lighthouse').pos;
  const distance = Math.hypot(x - originX, z - originZ);
  assert.ok(distance >= 600 && distance <= 1200 && z < originZ);
  assert.equal(y, 0);
  assert.notDeepEqual(reduce(initialState, { events: [whale(3, start)], now: start }).actions[0].landing, action.landing);
});

test('地址第二次出现时获得编号，双向计次、花纹稳定且相同 ref 只计一次', () => {
  const { reduce, initialState } = createLighthouseRules();
  const first = whale(1, start);
  let result = reduce(initialState, { events: [first, first], now: start });
  assert.equal(result.state.whales.size, 0);
  const snapshot = structuredClone(result.state);
  const previous = result.state;
  result = reduce(previous, { events: [whale(2, start + 1000, { from: B, to: A })], now: start + 1000 });
  assert.deepEqual(previous, snapshot);
  const { number, seed } = result.state.whales.get(A);
  assert.ok(number > 0);
  assert.equal(result.state.whales.get(B).count, 2);
  const third = whale(3, start + 2000, { to: messenger });
  result = reduce(result.state, { events: [first, third], now: start + 2000 });
  assert.equal(result.actions.length, 1);
  assert.deepEqual(result.state.whales.get(A), { address: A, number, seed, count: 3, amountUsd: 600_000, destinations: { sea: 2, bridge: 1 } });
  const reordered = reduce(initialState, { events: [whale(1, start, { from: B, to: A }), first, third], now: start + 2000 });
  assert.equal(reordered.state.whales.get(A).seed, seed);
});

test('鲸鱼图鉴最多 500 头，已编号的地址继续累计', () => {
  const { reduce, initialState } = createLighthouseRules();
  const events = Array.from({ length: 502 }, (_, idx) => {
    const from = '0x' + (idx + 1).toString(16).padStart(40, '0');
    return [whale(idx * 2 + 1, start, { from }), whale(idx * 2 + 2, start, { from })];
  }).flat();
  const { state } = reduce(initialState, { events, now: start });
  assert.equal(state.whales.size, 500);
  assert.equal(state.whales.get(B).count, events.length);
});

test('相同有向地址对在 90 秒内连续三笔，前两笔各扫一次，第三笔只产生一个较长的鲸群动作', () => {
  const { reduce, initialState } = createLighthouseRules();
  const events = [whale(1, start), whale(2, start + 45_000), whale(3, start + 90_000)];
  const first = reduce(initialState, { events: events.slice(0, 2), now: start + 45_000 });
  assert.deepEqual(first.actions.map(a => a.type), ['beam', 'beam']);
  const next = reduce(first.state, { events: events.slice(2), now: start + 90_000 });
  assert.deepEqual(next.actions.map(a => a.type), ['pod']);
  const [pod] = next.actions;
  assert.deepEqual(pod.members.map(a => a.ref.tx), events.map(e => e.hash));
  assert.deepEqual(pod.ref, pod.members[2].ref);
  assert.deepEqual(next.state.recentActions.at(-1), pod);
  assert.ok(pod.durationMs > first.actions[0].durationMs);
  assert.match(pod.reason, /120 秒内连续 3 笔/);
  assert.deepEqual(reduce(next.state, { events, now: start + 90_000 }).actions, []);
});

test('鲸群使用 120 秒滑窗，方向相反的转账各自计次', () => {
  const { reduce, initialState } = createLighthouseRules();
  const events = [
    whale(1, start), whale(2, start + 10_000), whale(3, start + 100_000, { from: B, to: A }),
    whale(4, start + 125_000), whale(5, start + 130_000),
  ];
  const { actions } = reduce(initialState, { events, now: start + 130_000 });
  assert.deepEqual(actions.map(a => a.type), ['beam', 'beam', 'beam', 'beam', 'pod']);
  assert.deepEqual(actions.at(-1).members.map(a => a.block), [2, 4, 5]);
});

test('整点封存本班日志并清零，空班也生成报表数据', () => {
  const { reduce, initialState } = createLighthouseRules();
  let state = initialState;
  const cycle = createLighthousePeriod({ now: () => start + 1000, readState: () => state });
  const events = [
    whale(1, start, { to: messenger }), whale(2, start + 10_000),
    whale(3, start + 20_000, { tier: 'gold', amountUsd: 10_000_000 }),
    whale(4, start + 30_000, { tier: 'white', amountUsd: 1_000_000 }),
  ];
  state = reduce(state, { events, now: start + 30_000 }).state;
  assert.deepEqual(cycle.current, { start, end: start + HOUR });
  const completed = cycle.roll(start + HOUR);
  state = reduce(state, { events: [], now: start + HOUR }).state;
  assert.deepEqual(state.totals, { blue: 0, white: 0, gold: 0, amountUsd: 0 });
  const report = buildWatchReport(completed, { net: 'mainnet', url: 'https://example.test/' });
  assert.deepEqual(report.data.timeline.map(a => a.tier), ['blue', 'blue', 'gold', 'white']);
  assert.deepEqual(report.data.topThree.map(a => a.block), [3, 4, 1]);
  assert.deepEqual(report.data.newWhales.map(a => a.address), [A, B]);
  assert.deepEqual(report.data.destinations, { bridge: 1, sea: 3 });
  assert.deepEqual([report.firstBlock, report.lastBlock], [1, 4]);
  assert.equal(report.net, 'mainnet');
  assert.match(report.footer.disclaimer, /非官方/);
  assert.equal(report.footer.url, 'https://example.test/');
  assert.deepEqual(cycle.history, [completed]);
  const empty = buildWatchReport(cycle.roll(start + 2 * HOUR));
  assert.equal(empty.period.empty, true);
  assert.deepEqual(empty.data.timeline, []);
  assert.deepEqual(empty.data.topThree, []);
});
