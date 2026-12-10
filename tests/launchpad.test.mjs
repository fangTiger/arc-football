import test from 'node:test';
import assert from 'node:assert/strict';
import { setCityQueryState } from '../src/city/query-state.js';
import { TRANSFER_TOPIC } from '../src/config.js';

const load = path => import('../src/venue/launchpad/' + path + '.js');
const zero = '0x' + '0'.repeat(64);
const holder = '0x' + '0'.repeat(24) + '11'.repeat(20);
const buyer = '0x' + '0'.repeat(24) + '22'.repeat(20);
const token = '0x' + 'ab'.repeat(20);
const tx = '0x' + '56'.repeat(32);
const log = (topics, overrides) => ({ address: token, topics, data: '0x' + '0'.repeat(63) + '1',
  blockNumber: '0x98', logIndex: '0x2', transactionHash: tx, ...overrides });

test('发射按三个 ERC-20 topic 验证，不限地址，也排除原生代币和 NFT', async () => {
  const { LAUNCH_FILTER, parseLaunch, parseHandoff } = await load('filters');
  assert.equal(LAUNCH_FILTER.address, undefined);
  assert.equal(LAUNCH_FILTER.topics[0], TRANSFER_TOPIC);
  assert.equal(LAUNCH_FILTER.topics[1], zero);
  const at = 5000;
  assert.deepEqual(parseLaunch(log(LAUNCH_FILTER.topics), { now: at }).ref, { tx, logIndex: 2 });
  assert.equal(parseLaunch(log([TRANSFER_TOPIC, holder, LAUNCH_FILTER.topics[2]]), { now: at }), null);
  assert.equal(parseLaunch(log([...LAUNCH_FILTER.topics, buyer]), { now: at }), null);
  assert.equal(parseLaunch(log(LAUNCH_FILTER.topics, { address: '0x' + 'f'.repeat(39) + 'e' }), { now: at }), null);
  assert.equal(parseHandoff(log(LAUNCH_FILTER.topics), { now: at }), null);
  assert.equal(parseHandoff(log([TRANSFER_TOPIC, holder, holder]), { now: at }), null);
  assert.equal(parseHandoff(log([TRANSFER_TOPIC, holder, buyer]), { now: at }).kind, 'handoff');
});

test('名称去掉控制字符和方向控制符，按字符截断并保留普通文本', async () => {
  const { cleanName, decodeName, decodeDecimals } = await load('names');
  assert.equal(cleanName('  <img>\u202E\n\u200B\u0007  '), '<img>');
  assert.equal(cleanName('🚀'.repeat(25)), '🚀'.repeat(24) + '…');
  assert.equal(decodeName('0x' + Buffer.from('Signal').toString('hex').padEnd(64, '0')), 'Signal');
  assert.equal(decodeDecimals('0x' + '12'.padStart(64, '0')), 18);
  assert.equal(decodeDecimals('0x' + '100'.padStart(64, '0')), undefined);
  assert.equal(decodeName('0x' + 'f'.repeat(192)), undefined);
});

test('当天与滚动一小时独立，事件去重，转手到期后火箭熄灭', async () => {
  const { reduceLaunchpad, launchpadSummary } = await load('rules');
  const now = new Date(2026, 11, 9, 0, 30).getTime();
  const row = (kind, at, logIndex, address = token, hash = tx) => ({ kind, at, address, block: logIndex, ref: { tx: hash, logIndex } });
  const launch = row('launch', now - 10_000, 3);
  const handoff = row('handoff', now - 5_000, 4, token, '0x' + '7c'.repeat(32));
  const previousDay = row('launch', now - 2_000_000, 1, holder);
  const input = { now, events: [launch, previousDay, handoff, handoff, row('handoff', now, 5)] };
  const reduction = reduceLaunchpad(undefined, input);
  assert.deepEqual(reduction, reduceLaunchpad(undefined, input));
  assert.equal(reduction.actions.length, 2);
  assert.ok(reduction.actions.every(action => action.reason && action.ref.tx === tx));
  const score = launchpadSummary(reduction.state, now);
  assert.equal(score.today, 1);
  assert.equal(score.hour, 2);
  assert.equal(score.active, 1);
  assert.equal(score.rate, 1);
  assert.equal(score.top.address, token);
  assert.equal(score.top.handoffs, 1);
  assert.equal(reduceLaunchpad(reduction.state, input).actions.length, 0);
  const later = now + 3_600_000;
  assert.equal(launchpadSummary(reduceLaunchpad(reduction.state, { now: later, events: [] }).state, later).active, 0);
});

test('回填预算限制请求数、逐次响应的字节上限，并在取消后停止', async () => {
  const { createBudgetReader, LAUNCH_BUDGET, TRANSFER_BUDGET, PAGE_BLOCKS } = await load('source');
  assert.deepEqual(LAUNCH_BUDGET, { maxRequests: 20, maxBytes: 200_000 });
  assert.equal(TRANSFER_BUDGET.maxBytes, 300_000);
  assert.equal(PAGE_BLOCKS, 9000);
  const controller = new AbortController();
  const limits = [];
  const reader = createBudgetReader({ net: {}, signal: controller.signal, limits: { maxRequests: 2, maxBytes: 10 },
    bucket: { async acquire() {} }, gapMs: 0,
    rpc: async (_url, _method, _params, _timeout, onBytes, limit) => { limits.push(limit); onBytes(4); return []; } });
  await reader.read('eth_getLogs', []);
  await reader.read('eth_getLogs', []);
  await assert.rejects(reader.read('eth_getLogs', []), /预算/);
  assert.deepEqual(limits, [10, 6]);
  assert.deepEqual(reader.usage, { requests: 2, bytes: 8 });
  controller.abort();
  await assert.rejects(reader.read('eth_getLogs', []), { name: 'AbortError' });
});

test('转手查链临时失败后，重新进入补读未覆盖的区块', async () => {
  const { createTransferReader } = await load('source');
  const now = Date.now(), net = { key: 'launchpad-fixture' };
  const blocks = [], observed = [];
  setCityQueryState(net.key, { head: 160, blockSeconds: .5 });
  const first = new AbortController(), second = new AbortController();
  const reader = createTransferReader(net, rows => observed.push(...rows), () => {}, {
    gapMs: 0, bucket: { async acquire() {} },
    rpc: async (_url, method, [arg]) => {
      if (method === 'eth_getBlockByNumber') return { timestamp: '0x' + Math.floor(now / 1000).toString(16) };
      blocks.push(Number(arg.fromBlock));
      if (blocks.length === 1) throw new Error('临时节点错误');
      return [log([TRANSFER_TOPIC, holder, buyer], { blockTimestamp: '0x' + Math.floor(now / 1000).toString(16) })];
    },
  });
  const launches = new Map([[token, { address: token, block: 149, at: now }]]);
  try {
    reader.start(first.signal);
    await reader.update(launches, []);
    first.abort();
    reader.start(second.signal);
    await reader.update(launches, []);
    assert.deepEqual(blocks, [149, 149]);
    assert.equal(observed.length, 1);
    assert.equal(reader.stats().partial, false);
  } finally {
    first.abort();
    second.abort();
  }
});

test('直接进入时城市总线尚无链头，转手回填在自身预算内读取链头', async () => {
  const { createTransferReader } = await load('source');
  const now = Date.now();
  const methods = [];
  const controller = new AbortController();
  const reader = createTransferReader({ key: 'launchpad-direct' }, () => {}, () => {}, {
    gapMs: 0, bucket: { async acquire() {} },
    rpc: async (_url, method, _params, _timeout, onBytes) => {
      onBytes(50);
      methods.push(method);
      if (method === 'eth_blockNumber') return '0xa0';
      return [];
    },
  });
  try {
    reader.start(controller.signal);
    await reader.update(new Map([[token, { address: token, block: 149, at: now }]]), []);
    assert.deepEqual(methods, ['eth_blockNumber', 'eth_getLogs']);
    assert.equal(reader.stats().tracked, 1);
    assert.equal(reader.stats().bytes, 100);
  } finally { controller.abort(); }
});

test('转手读取预算用尽时说明从几点起统计，没有起点时退回不完整提示', async () => {
  await load('copy');
  const { launchpadHud } = await load('hud');
  const { reduceLaunchpad } = await load('rules');
  const { state } = reduceLaunchpad(undefined, { events: [], now: Date.now() });
  for (const stats of [undefined, { partial: true }, { partial: true, coverSince: Date.now() - 240_000 }]) {
    const hud = launchpadHud({ state, backfill: { stage: 'partial' } }, { transferStats: () => stats });
    assert.equal(hud.feedNotice, undefined);
    assert.equal(hud.coverage, undefined);
  }
});

test('繁忙代币从链头向后分小窗回填，预算耗尽仍保留已读范围', async () => {
  const { createTransferReader } = await load('source');
  const now = Date.now(), head = 10_000, net = { key: 'launchpad-dense-test' };
  const ranges = [], controller = new AbortController();
  setCityQueryState(net.key, { head, blockSeconds: .5 });
  const reader = createTransferReader(net, () => {}, () => {}, {
    gapMs: 0, bucket: { async acquire() {} },
    rpc: async (_url, _method, [arg], _timeout, onBytes) => {
      const from = Number(arg.fromBlock), to = Number(arg.toBlock);
      ranges.push([from, to]);
      onBytes(100_000);
      return [];
    },
  });
  try {
    reader.start(controller.signal);
    await reader.update(new Map([[token, { address: token, block: head - 1000, at: now }]]), []);
    assert.deepEqual(ranges, [[9841, 10000], [9681, 9840], [9521, 9680]]);
    assert.equal(reader.stats().partial, true);
    assert.ok(reader.stats().coverSince <= now - 239_000);
  } finally { controller.abort(); }
});

test('发射流水的未知代币用缩写地址和破折号展示，转手指标遵循覆盖起点', async () => {
  await load('copy');
  const { launchpadHud } = await load('hud');
  const { parseLaunch, LAUNCH_FILTER } = await load('filters');
  const { reduceLaunchpad } = await load('rules');
  const now = Date.now();
  const launch = parseLaunch(log(LAUNCH_FILTER.topics), { now });
  const { state } = reduceLaunchpad(undefined, { events: [launch], now });
  const data = { state, backfill: { stage: 'complete' } };
  const runtime = { names: new Map(), senders: new Map(), senderLoading: () => false,
    transferStats: () => ({ pending: true }) };
  const pending = launchpadHud(data, runtime);
  assert.match(pending.metrics[2].value, /统计中|Calculating/);
  assert.deepEqual(pending.actions[0].columns.slice(1).map(column => column.value), ['0xabab…abab', '—']);
  runtime.names.set(token, { symbol: 'ONLY' });
  assert.equal(launchpadHud(data, runtime).actions[0].columns[2].value, '—');
  const partial = launchpadHud(data, { ...runtime, transferStats: () => ({ partial: true, coverSince: now - 240_000 }) });
  assert.equal(partial.metrics[2].label, pending.metrics[2].label);
});

test('名称牌上行只放名称、下行只放一次地址', async () => {
  const { plateLabel } = await import('../src/venue/launchpad/names.js');
  const a = '0x659ba0000000000000000000000000000000777' + '7';
  const text = { loading: '读取名称中', unnamed: '未命名' };
  assert.deepEqual(plateLabel(new Map(), a, text), { title: '读取名称中', address: '0x659b…7777' });
  assert.deepEqual(plateLabel(new Map([[a, {}]]), a, text), { title: '未命名', address: '0x659b…7777' });
  assert.deepEqual(plateLabel(new Map([[a, { name: 'dog', symbol: 'dog' }]]), a, text), { title: 'dog', address: '0x659b…7777' });
  assert.deepEqual(plateLabel(new Map([[a, { symbol: 'TWO' }]]), a, text), { title: 'TWO', address: '0x659b…7777' });
});
