import assert from 'node:assert/strict';
import test from 'node:test';
import { NETS } from '../src/config.js';
import { createCouncilSource, parseHeader } from '../src/venue/council/source.js';
import { createCouncilState, proposerLabel } from '../src/venue/council/rules.js';
import { councilHud } from '../src/venue/council/hud.js';

const hex = value => '0x' + value.toString(16);
const address = n => '0x1234' + n.toString(16).padStart(36, '0');
const header = (n, proposer = n % 15, time = Math.floor(n / 2)) => ({
  miner: address(proposer), number: hex(n), timestamp: hex(time), gasUsed: '0x5208',
  transactions: ['0x' + 'a'.repeat(64)], name: '不可信机构',
});

test('入场补读、官方最新轮询、跳块与离场取消', async () => {
  let height = 100, poll, cleared = false;
  const events = [], calls = [];
  const source = createCouncilSource({
    net: NETS.mainnet,
    async rpc(url, method, params, _timeout, bytes, limit, signal, routing) {
      calls.push({ url, method, params, limit, signal, routing });
      bytes(1900);
      return header(params[0] === 'latest' ? height : Number(params[0]));
    },
    setTimeout(fn, interval) { assert.ok(interval > 1900 && interval <= 2000); poll = fn; return 1; },
    clearTimeout() { cleared = true; },
    onBlocks: (blocks, activity) => events.push({ blocks, activity }),
  });
  assert.equal(calls.length, 0);
  await source.start();
  assert.equal(calls.length, 41);
  assert.ok(calls.every(({ method, params }) => method === 'eth_getBlockByNumber' && params[1] === false));
  assert.ok(calls.slice(1).every(call => call.routing.immutable && call.routing.singleAttempt && call.routing.head === 100));
  assert.equal(calls[0].url, NETS.mainnet.rpc);
  assert.equal(calls[0].routing.immutable, undefined);
  assert.deepEqual(events[0].blocks.map(block => block.height), Array.from({ length: 41 }, (_, i) => i + 60));
  assert.equal(source.status().backfill.bytes, 76000);
  height += 4;
  await poll();
  assert.equal(calls.length, 42);
  assert.equal(events[1].blocks[0].height, 104);
  assert.equal(source.status().unobserved, 3);
  assert.equal(source.status().observed, 42);
  await poll();
  assert.equal(events.length, 2);
  source.stop();
  assert.ok(cleared && calls.every(call => call.signal.aborted));
  await poll();
  assert.equal(calls.length, 43);
});

test('回填耗尽额度后停止读取历史区块', async () => {
  let published, history = 0;
  const source = createCouncilSource({
    net: NETS.mainnet, setTimeout: () => 1, clearTimeout: () => {},
    async rpc(_, __, [block], _timeout, bytes, limit) {
      if (block === 'latest') { bytes(2000); return header(500); }
      history++;
      if (limit < 3000) throw Object.assign(new RangeError(), { code: 'RPC_RESPONSE_LIMIT' });
      bytes(3000);
      return header(Number(block));
    },
    onBlocks: blocks => { published = blocks; },
  });
  await source.start();
  assert.equal(history, 27);
  assert.equal(published.length, 27);
  assert.equal(source.status().backfill.bytes, 80_000);
  assert.equal(source.status().backfill.truncated, true);
  source.stop();
});

test('按首次出现分配最多 24 席，超额地址仍参与统计', () => {
  const state = createCouncilState();
  const blocks = Array.from({ length: 30 }, (_, i) => parseHeader(header(i, i)));
  state.add(blocks);
  assert.deepEqual([...state.seats.keys()], blocks.slice(0, 24).map(block => block.proposer));
  assert.equal(state.summary().proposers, 30);
});

test('出块占比、间隔、连续性与时段报告', () => {
  const state = createCouncilState();
  const blocks = [[100, 1, 11], [101, 1, 12], [103, 1, 13], [104, 2, 13]];
  state.add(blocks.map(args => parseHeader(header(...args))));
  state.add([parseHeader(header(...blocks.at(-1)))]);
  const result = state.summary();
  assert.equal(result.observed, 4);
  assert.equal(result.unobserved, 1);
  assert.equal(result.average, .5);
  assert.equal(result.longest, 2);
  assert.deepEqual(result.rows.map(({ count, share }) => [count, share]), [[3, .75], [1, .25]]);
  assert.deepEqual(result.most, [proposerLabel(address(1))]);
  assert.deepEqual(result.least, [proposerLabel(address(2))]);
  state.resetPeriod();
  assert.equal(state.summary().observed, 0);
  assert.equal(state.seats.size, 2);
});

test('议事厅换时段后把旧区块留在上一时段流水', () => {
  const state = createCouncilState();
  const current = { start: 3_600_000, end: 7_200_000 };
  const source = { backfill: { status: 'ready' } };
  state.add([parseHeader(header(100, 1, 3599))]);
  state.resetPeriod();
  state.add([parseHeader(header(101, 2, 3600))], current.start);
  const hud = councilHud(state, source, current);
  assert.deepEqual(hud.actions.map(row => row.block), [101]);
  assert.deepEqual(hud.previousActions.map(row => row.block), [100]);
  assert.equal(state.summary().observed, 1);
});

test('提议者只使用校验过的地址与缩写', () => {
  const block = parseHeader(header(1));
  assert.equal(block.name, undefined);
  assert.equal(proposerLabel(block.proposer), '0x1234…0001');
  assert.equal(parseHeader({ ...header(1), miner: '<img>' }), null);
});

test('离场后忽略旧请求的迟到响应，新一轮保留独立记账', async () => {
  let release;
  const published = [];
  const source = createCouncilSource({
    net: NETS.mainnet, setTimeout: () => 1, clearTimeout: () => {},
    async rpc(_, __, [tag], _timeout, bytes) {
      if (!release) await new Promise(resolve => { release = resolve; });
      bytes(1000);
      return header(tag === 'latest' ? 40 : Number(tag));
    },
    onBlocks: blocks => published.push(blocks),
  });
  const old = source.start();
  source.stop();
  await source.start();
  release();
  await old;
  assert.equal(published.length, 1);
  assert.equal(source.status().observed, 41);
  assert.equal(source.status().bytes, 41_000);
  source.stop();
});
