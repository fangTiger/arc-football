import test from 'node:test';
import assert from 'node:assert/strict';
import { toEventSelector } from 'viem';
import * as kit from '../src/venue/backfill.js';

const post = path => import('../src/venue/post/' + path + '.js');
test('邮局事件签名和告示板的类型主题按 ABI 编码', async () => {
  const { POST_TOPICS, INTENT_FILTER, POST_FILTER, postMapSample } = await post('filters');
  for (const [key, signature] of Object.entries({
    out: 'OutgoingTransactionProcessed(bytes16,bytes16,bytes32,bytes3,address,uint256,address,address,uint256,uint256)',
    in: 'IncomingTransactionProcessed(bytes16,bytes16,bytes32,bytes3,address,uint256,address,address,uint256,uint256)',
    account: 'UserAccountCreated(bytes16,address)',
    intent: 'IntentOpened(bytes32,uint8,address,bytes)',
  })) assert.equal(POST_TOPICS[key], toEventSelector(signature));
  assert.equal(POST_TOPICS.account, '0x91bca8146e78e5a67063d09859bff05b012fe8ae8cddc90011193928005cb8ea');
  assert.equal(POST_TOPICS.intent, '0x33ad71bd98462662ffd794013926da846b36bc3333dc29ef5695c0c0452f9615');
  assert.deepEqual(INTENT_FILTER.topics, [[POST_TOPICS.intent], null, [1, 2, 3, 5, 6, 7, 9].map(n => '0x' + String(n).padStart(64, '0'))]);
  assert.equal(POST_FILTER.address.length, 2);
  assert.equal(POST_FILTER.topics[0].length, 3);
  assert.equal(postMapSample.blocks, 20);
  assert.equal(postMapSample.everyMs, 120_000);
});

test('回填达到请求上限即停止并标记截断', async () => {
  const caps = [];
  const fill = kit.createBackfill({ bucket: () => ({ acquire() {} }), async rpc(_url, _method, _params, _hint, bytes, cap) {
    caps.push(cap);
    bytes(20_000);
    return [];
  } });
  const result = await fill({ net: { key: 'mainnet' }, address: '0x' + '1'.repeat(40), head: 10_000,
    minutes: 10, strictMaxBytes: true, maxBytes: 120_000, maxRequests: 4, pageBlocks: 200 });
  assert.deepEqual(caps, [120_000, 100_000, 80_000, 60_000]);
  assert.deepEqual(result, { logs: [], bytes: 80_000, requests: 4, truncated: true });
});

const fixture = JSON.parse((await import('node:fs')).readFileSync(new URL('./fixtures/city/post.json', import.meta.url)));
function noAddresses(value) {
  if (typeof value === 'string') assert.doesNotMatch(value, /0x[\da-f]{40}(?![\da-f])/i);
  if (value && typeof value === 'object') for (const item of Object.values(value)) noAddresses(item);
}
const word = (value, char = '0') => value.padEnd(64, char);
const ascii = value => Buffer.from(value).toString('hex');
const patch = (log, index, value) => ({ ...log, data: log.data.slice(0, 2 + index * 64) +
  value + log.data.slice(2 + (index + 1) * 64) });

test('真实样本覆盖五类出账、三种币种、入账、开户、开单与收据', async () => {
  const { parsePost, parseIntent } = await post('rules');
  const sent = fixture.outgoing.map(log => parsePost(log));
  assert.ok(sent.length >= 20);
  for (const type of ['pos', 'epos', 'atm', 'bank', 'push']) assert.ok(sent.some(event => event.category === type));
  assert.ok(new Set(sent.map(event => event.currency)).size >= 3);
  assert.ok(fixture.incoming.filter(log => parsePost(log)?.kind === 'in').length >= 5);
  assert.ok(fixture.accounts.filter(log => parsePost(log)?.kind === 'account').length >= 2);
  assert.equal(fixture.receipts.length, 2);
  assert.ok(fixture.intents.filter(log => parseIntent(log) != null).length >= 5);
  for (const receipt of fixture.receipts) {
    assert.ok(receipt.logs.some(log => parsePost(log)?.ref.tx === receipt.transactionHash));
    assert.ok([...fixture.outgoing, ...fixture.incoming].some(log => log.transactionHash === receipt.transactionHash));
  }
});

test('字节字段严格解码，法币精确计数，邮班去重与对齐', async () => {
  const { parsePost, reducePost, postInitial, postSummary, SHIFT_MS } = await post('rules');
  const payment = patch(patch(patch(fixture.outgoing[0], 2, word(ascii('Card-Debit-POS'))), 3, word(ascii('EUR'))),
    5, (10n ** 19n).toString(16).padStart(64, '0'));
  const event = parsePost(payment);
  assert.deepEqual([event.amount, event.currency, event.bag, event.category], [10n ** 19n, 'EUR', 'EUR', 'pos']);
  assert.equal(event.at, Number(BigInt('0x' + payment.data.slice(-64))));
  assert.equal(parsePost(patch(payment, 3, word(ascii('SGD')))).bag, 'SGD');
  assert.equal(parsePost(patch(payment, 3, word(ascii('EuR')))).bag, 'other');
  assert.equal(parsePost(patch(payment, 3, word(ascii('EuR')))).currency, '?');
  assert.equal(parsePost({ ...payment, data: payment.data + '00' }), null);
  const original = reducePost(postInitial, { events: [event, event], now: event.at });
  assert.equal(original.actions.length, 1);
  assert.ok(original.actions[0].reason);
  assert.equal(original.state.shift.start, Math.floor(event.at / SHIFT_MS) * SHIFT_MS);
  assert.equal(postSummary(original.state).currencies.EUR.out, 10n ** 19n);
  assert.equal(postSummary(reducePost(original.state, { events: [event], now: original.state.shift.start + SHIFT_MS }).state).out, 0);
});

test('从出账、入账和开户的 ABI 位置读取钱包，并使用各自的详情标签', async () => {
  const { parsePost, postInitial } = await post('rules');
  const { postHud } = await post('hud');
  const wallet = '0x' + 'aB'.repeat(20);
  const hud = postHud({ state: postInitial }, {});
  for (const [group, index, label] of [
    ['outgoing', 6, 'Wallet'], ['incoming', 6, 'Wallet'], ['accounts', 1, 'Account owner'],
  ]) {
    const event = parsePost(patch(fixture[group][0], index, wallet.slice(2).padStart(64, '0')));
    assert.equal(event.wallet, wallet.toLowerCase());
    const detail = hud.describeAction(event);
    assert.equal(detail.fields.find(field => field.label === label)?.value, event.wallet);
    assert.ok(detail.fields.some(field => field.value === event.ref.tx));
    assert.ok(detail.sections.every(section => section.fields.every(field => field.value !== event.ref.tx)));
  }
});

test('邮局流水、跑马灯和报告没有完整钱包地址，异常类型保留在技术细节', async () => {
  const { parsePost, reducePost, postInitial, postSummary } = await post('rules');
  const { postHud, postReport, fiat } = await post('hud');
  const log = patch(fixture.outgoing[0], 2, word(ascii('<img onerror=alert(1)>')));
  const event = parsePost(patch(log, 7, '0'.repeat(24) + 'f'.repeat(40)));
  const { state } = reducePost(postInitial, { events: [event], now: event.at });
  const hud = postHud({ state }, {});
  assert.equal(hud.actions[0].fields[0].value, 'Other');
  assert.doesNotMatch(hud.ticker[0], /img/);
  assert.equal(hud.actions[0].sections[0].fields.find(({ label }) => label === 'Original transaction type').value,
    '<img onerror=alert(1)>');
  assert.equal(fiat(10n ** 19n, 'EUR'), 'EUR 10.00');
  assert.equal(fiat(12_345_678_901_234_567_890_005_000_000_000_000_000n, 'EUR'), 'EUR 12,345,678,901,234,567,890.01');
  noAddresses(hud.actions.map(({ label, columns }) => ({ label, columns })));
  noAddresses(hud.ticker);
  const report = postReport({ data: postSummary(state), start: event.at, end: event.at + 1 }, { key: 'mainnet' });
  noAddresses(report);
  const painted = [];
  report.hero({
    textAlign: 'right', fillRect() {}, measureText: value => ({ width: value.length * 10 }),
    fillText(value) { assert.equal(this.textAlign, 'left'); painted.push(value); },
  }, { x: 0, y: 0, width: 1120, height: 352 });
  assert.ok(painted.some(row => row.includes(event.currency)));
  noAddresses(painted);
});

test('邮局前台每 12 秒读一组，超限跳块，告示板 120 秒且只扫 200 块', async () => {
  const { configurePost } = await post('config');
  const { createLiveQuery } = await import('../src/venue/live-query.js');
  const { RPC_RESPONSE_LIMIT } = await import('../src/chain/rpc.js');
  const net = { key: 'mainnet' };
  const config = configurePost(net);
  assert.deepEqual(config.backfillBudget, { minutes: 10, maxBytes: 120_000, maxRequests: 4, strictMaxBytes: true, pageBlocks: 300 });
  const run = async (query, fail) => {
    const requests = [], delays = [], skipped = [];
    const reader = createLiveQuery({ net, query, head: () => 15_000, level: () => 0,
      apply() {}, onSkip: blocks => skipped.push(blocks), bucket: { acquire() {} },
      setTimeout: (callback, ms) => delays.push(ms), clearTimeout() {},
      async rpc(_url, method, [filter], _hint, bytes, cap) {
        requests.push({ method, filter, cap });
        if (fail) throw Object.assign(new Error(), { code: RPC_RESPONSE_LIMIT });
        bytes(20);
        return [];
      },
    });
    await reader.start();
    reader.stop();
    return { requests, delays, skipped, status: reader.status() };
  };
  const live = await run(config.liveQuery, true);
  assert.deepEqual(live.delays, [12_000]);
  assert.deepEqual(live.skipped, [24]);
  assert.equal(live.status.cursor, 15_000);
  assert.equal(live.requests.length, 1);
  assert.equal(live.requests[0].cap, 36_000);
  const board = await run(config.boardQuery);
  assert.deepEqual(board.delays, [120_000]);
  assert.equal(board.requests.length, 1);
  const { fromBlock, toBlock, topics } = board.requests[0].filter;
  assert.equal(Number(toBlock) - Number(fromBlock) + 1, 200);
  assert.equal(topics[1], null);
  assert.equal(board.requests[0].cap, 36_000);
});

test('告示板只计类型并排除返现，地图只数收发', async () => {
  const { parseIntent, tallyIntents } = await post('rules');
  const { intentTopic, postMapSample } = await post('filters');
  const log = fixture.intents[0];
  const refill = { ...log, topics: [log.topics[0], log.topics[1], intentTopic(2), log.topics[3]] };
  const cashback = { ...log, topics: [log.topics[0], log.topics[1], intentTopic(4), log.topics[3]] };
  assert.deepEqual(tallyIntents([refill, cashback].map(parseIntent).filter(type => type != null)), { 2: 1 });
  assert.ok(postMapSample.matches(fixture.incoming[0]));
  assert.ok(postMapSample.matches(fixture.outgoing[0]));
  assert.ok(!postMapSample.matches(fixture.accounts[0]));
});

test('回填累计字节上限包含区块头，超限页丢弃并保留之前的结果', async () => {
  const { RPC_RESPONSE_LIMIT } = await import('../src/chain/rpc.js');
  const { configurePost } = await post('config');
  const caps = [];
  const fill = kit.createBackfill({ bucket: () => ({ acquire() {} }), async rpc(_url, method, _params, _hint, bytes, cap) {
    caps.push(cap);
    if (method === 'eth_blockNumber') {
      bytes(100);
      return '0x2710';
    }
    if (caps.length === 2) {
      bytes(90_000);
      return [fixture.outgoing[0]];
    }
    throw Object.assign(new Error(), { code: RPC_RESPONSE_LIMIT });
  } });
  const net = { key: 'mainnet' };
  const result = await fill({ net, ...configurePost(net).backfillBudget, address: fixture.outgoing[0].address });
  assert.deepEqual(caps, [120_000, 119_900, 29_900]);
  assert.equal(result.logs.length, 1);
  assert.equal(result.bytes, 120_000);
  assert.equal(result.requests, 3);
  assert.equal(result.truncated, true);
});

test('邮局技术细节的结算代币数量按常用精度格式化', async () => {
  const { parsePost, reducePost, postInitial } = await post('rules');
  const { postHud } = await post('hud');
  const event = parsePost(fixture.outgoing[0]);
  for (const [settlementAmount, expected] of [
    [15_316_712_345_678_900_000n, 'AUSD 15.32'],
    [52_332_442_881_802_664n, 'AUSD 0.05'],
  ]) {
    const { state } = reducePost(postInitial, { now: event.at, events: [{ ...event, settlement: 'AUSD', settlementAmount }] });
    assert.equal(postHud({ state }, {}).actions[0].sections[0].fields.find(({ label }) => label === 'Settlement token and amount').value, expected);
  }
});

test('同一张信纸连绘 EUR、USD、GBP 时，每次从空白和单位变换开始', async () => {
  const { Scene } = await import('three');
  const { makeLetter } = await import('../src/venue/post/letter.js');
  const original = globalThis.document;
  let transform = 0, stamped = [], clears = 0;
  const stack = [];
  const context = new Proxy({
    setTransform(a, b, c, d, e, f) {
      assert.deepEqual([a, b, c, d, e, f], [1, 0, 0, 1, 0, 0]);
      transform = 0;
    },
    clearRect() { assert.equal(transform, 0); stamped = []; clears++; },
    save() { stack.push(transform); },
    restore() { transform = stack.pop(); },
    translate() { transform++; },
    rotate() { transform++; },
    fillText(text) { stamped.push(text); },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    const { paint } = makeLetter(new Scene());
    for (const currency of ['EUR', 'USD', 'GBP']) {
      paint({ category: 'pos', currency }, true);
      assert.equal(transform, 0);
      assert.deepEqual(stamped, [currency]);
    }
    assert.equal(clears, 3);
  } finally { globalThis.document = original; }
});
