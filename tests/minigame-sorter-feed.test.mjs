import test from 'node:test';
import assert from 'node:assert/strict';
import { createLetterQueue, createSorterFeed, scheduleReplay } from '../src/minigames/sorter/feed.js';
import { sorterCopy } from '../src/minigames/sorter/copy.js';
import { getVenueSession, readVenueRecent } from '../src/venue/session.js';
import { NETS } from '../src/config.js';
import { POST_CONTRACTS, POST_TOPICS, POST_FILTER } from '../src/venue/post/filters.js';

const at = 1_800_000;
const net = { key: 'mainnet', rpc: 'mock' };
const word = n => BigInt(n).toString(16).padStart(64, '0');
const ascii = value => Buffer.from(value).toString('hex').padEnd(64, '0');
function log(block, currency = 'EUR', index = 0, time = at - 1000) {
  return {
    address: POST_CONTRACTS.funds, topics: [POST_TOPICS.out],
    data: '0x' + [word(12), word(34), ascii('Card-Debit-POS'), ascii(currency), word(56), word(123n * 10n ** 18n),
      word(78), word(90), word(0), word(time)].join(''),
    blockNumber: '0x' + block.toString(16), logIndex: '0x' + index.toString(16), transactionHash: '0x' + 'ab'.repeat(32),
  };
}

function harness(options = {}, network = net) {
  const controller = new AbortController();
  let time = at;
  const timers = new Map();
  const acquire = [];
  const feed = createSorterFeed({
    net: network, signal: controller.signal, budget: { async acquire(priority, signal) {
      signal.throwIfAborted();
      acquire.push(priority);
    } },
  }, {
    now: () => time, queryState: () => ({ head: 1000, blockSeconds: 1 }),
    readCache: () => undefined,
    setTimeout(fn, delay) {
      const key = Symbol();
      timers.set(key, { fn, time: time + delay });
      return key;
    },
    clearTimeout: key => timers.delete(key),
    ...options,
  });
  return { feed, controller, timers, acquire, async advance(ms) {
    time += ms;
    for (const [key, item] of timers) {
      if (item.time > time) continue;
      timers.delete(key);
      await item.fn();
    }
  } };
}

test('顺序循环真实信件，保留比例和类型，空样本没有回放', () => {
  const letters = ['EUR', 'USD', 'EUR', 'GBP'].map((bag, i) => ({ bag, category: 'pos', kind: 'out', at: at + i }));
  const { entries, summary } = scheduleReplay(letters);
  assert.equal(entries.length, 4);
  assert.deepEqual(entries.slice(0, 4).map(x => x.letter), letters);
  assert.deepEqual(entries.map(x => x.atMs).slice(0, 3), [0, 1400, 2800]);
  for (const bag of ['EUR', 'USD', 'GBP']) {
    assert.equal(entries.filter(x => x.letter.bag === bag).length, letters.filter(x => x.bag === bag).length);
  }
  assert.deepEqual(summary, { real: 4, sinceMs: at, untilMs: at + 3, looped: false });
  const empty = scheduleReplay([]);
  assert.deepEqual(empty, { entries: [], summary: { real: 0, sinceMs: null, untilMs: null, looped: false } });
  assert.equal(scheduleReplay(Array.from({ length: 30 }, (_, i) => ({ ...letters[0], at: at + i }))).summary.looped, false);
});

test('十分钟覆盖充分时使用缓存，裁剪精确金额和标识字段', async () => {
  const letters = [{ bag: 'GBP', category: 'atm', kind: 'in', at: at - 181_000, amount: 1n,
    ref: { tx: '0x' + 'cd'.repeat(32), logIndex: 1 }, wallet: '0x' + 'ef'.repeat(20) }];
  const { feed, acquire, controller } = harness({
    readCache: () => ({ sinceMs: at - 600_000, untilMs: at - 180_000, cursor: 910, letters }),
    rpc: () => assert.fail('缓存充分时不应发 RPC'),
  });
  const replay = await feed.load();
  assert.deepEqual(replay.entries[0].letter, { bag: 'GBP', category: 'atm', kind: 'in', at: at - 181_000, tier: 'small', live: false });
  assert.equal(replay.summary.real, 1);
  assert.deepEqual(acquire, []);
  controller.abort();
});

test('场所会话只读快照报告连续覆盖，并隔离 reducer 的对象', () => {
  const cycle = getVenueSession('mock', 'post').enter(0, () => ({
    recent: [{ kind: 'out', ref: { logIndex: 0 } }],
  }));
  cycle.cover({ from: 10, to: 19, since: 100, until: 200 });
  cycle.cover({ from: 25, to: 30, since: 250, until: 300 });
  const recent = readVenueRecent('mock', 'post');
  assert.equal(recent.sinceMs, 250);
  assert.equal(recent.untilMs, 300);
  assert.equal(recent.cursor, 30);
  recent.letters[0].ref.logIndex = 20;
  assert.equal(cycle.state.recent[0].ref.logIndex, 0);
  cycle.skip(40, 400);
  assert.equal(readVenueRecent('mock', 'post').sinceMs, undefined);
});

test('缓存不足时按邮局过滤器和字节预算回填，过滤窗口外信件', async () => {
  const limits = [];
  const { feed, acquire, controller } = harness({
    readCache: () => ({ sinceMs: at - 60_000, untilMs: at, letters: [] }),
    rpc: async (_, method, params, _timeout, bytes, limit, signal) => {
      signal.throwIfAborted();
      assert.equal(method, 'eth_getLogs');
      assert.deepEqual(params[0].topics, POST_FILTER.topics);
      limits.push(limit);
      bytes(60_000);
      return limits.length === 1 ? [log(999), log(998, 'USD', 0, at - 600_001)] : [];
    },
  });
  const replay = await feed.load();
  assert.deepEqual(acquire, ['backfill', 'backfill']);
  assert.deepEqual(limits, [120_000, 60_000]);
  assert.equal(replay.summary.real, 1);
  assert.deepEqual(feed.stats(), { requests: 2, bytes: 120_000 });
  controller.abort();
});

test('实时轮询至少间隔 12 秒，新信通过优先队列变成金色', async () => {
  let head = 1000;
  const limits = [];
  const received = [];
  const queue = createLetterQueue(scheduleReplay([{ bag: 'EUR', at }]).entries);
  const { feed, advance, timers, acquire, controller } = harness({
    queryState: () => ({ head }),
    readCache: () => ({ sinceMs: at - 600_000, untilMs: at, cursor: 1000, letters: [] }),
    rpc: async (_, method, params, _timeout, bytes, limit) => {
      assert.equal(method, 'eth_getLogs');
      assert.deepEqual(params[0].topics, POST_FILTER.topics);
      limits.push(limit);
      bytes(1250);
      return [log(head, 'SGD', 0, at + 1000)];
    },
  });
  await feed.load();
  feed.start(batch => { received.push(...batch); queue.addLive(batch); });
  head++;
  await advance(11_999);
  assert.equal(received.length, 0);
  await advance(1);
  assert.deepEqual(received, [{ bag: 'SGD', category: 'pos', kind: 'out', tier: 'medium', at: at + 1000, live: true }]);
  assert.equal(queue.take().bag, 'SGD');
  assert.equal(queue.take().bag, 'EUR');
  assert.equal(queue.summary().real, 2);
  head++;
  await advance(11_999);
  assert.equal(limits.length, 1);
  await advance(1);
  assert.deepEqual(limits, [36_000, 36_000]);
  assert.deepEqual(acquire, ['venue', 'venue']);
  controller.abort();
  assert.equal(timers.size, 0);
  await advance(30_000);
  assert.equal(limits.length, 2);
});

test('中止同时取消正在读取的 RPC，并清空后续轮询', async () => {
  let head = 1000, requested;
  const reading = new Promise(resolve => { requested = resolve; });
  const { feed, advance, timers, controller } = harness({
    queryState: () => ({ head }),
    readCache: () => ({ sinceMs: at - 600_000, untilMs: at, cursor: head, letters: [] }),
    rpc: (_, _method, _params, _timeout, _bytes, _limit, signal) => new Promise((resolve, reject) => {
      requested(signal);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  });
  await feed.load();
  feed.start(() => assert.fail('中止后不应提交信件'));
  head++;
  const polling = advance(12_000);
  const signal = await reading;
  controller.abort();
  await polling;
  assert.ok(signal.aborted);
  assert.equal(timers.size, 0);
});

test('测试网跳过缓存及网络，返回零封', async () => {
  const controller = new AbortController();
  const fail = () => assert.fail('测试网不得读取');
  const feed = createSorterFeed({ net: { key: 'testnet' }, signal: controller.signal }, { readCache: fail, backfill: fail, liveQuery: fail });
  assert.equal((await feed.load()).summary.real, 0);
  feed.start(fail);
  assert.deepEqual(feed.stats(), { requests: 0, bytes: 0 });
  controller.abort();
});

test('缓存覆盖窗口时，开局立即接续缓存区块游标', async () => {
  const { feed, controller } = harness({
    queryState: () => ({ head: 1002 }),
    readCache: () => ({ sinceMs: at - 605_000, untilMs: at - 90_000, cursor: 1000, letters: [] }),
    rpc: async (_, method, params, _timeout, bytes) => {
      assert.equal(method, 'eth_getLogs');
      assert.equal(Number(params[0].fromBlock), 1001);
      bytes(22);
      return [log(1001, 'GBP')];
    },
  });
  await feed.load();
  const received = [];
  await feed.start(batch => received.push(...batch));
  assert.deepEqual(received.map(letter => letter.bag), ['GBP']);
  controller.abort();
});

test('回填查链头也占用四次请求预算', async () => {
  const methods = [];
  const { feed, acquire, controller } = harness({
    queryState: () => undefined,
    rpc: async (_, method, _params, _timeout, bytes) => {
      methods.push(method);
      bytes(24);
      return method === 'eth_blockNumber' ? '0x1000' : [];
    },
  }, NETS.mainnet);
  await feed.load();
  assert.deepEqual(methods, ['eth_blockNumber', 'eth_getLogs', 'eth_getLogs', 'eth_getLogs']);
  assert.deepEqual(acquire, Array(4).fill('backfill'));
  assert.equal(feed.stats().requests, 4);
  controller.abort();
});

test('足量或稀疏回放都循环完整轮次，仅在实际重复后显示说明', () => {
  for (const count of [4, 45]) {
    const sample = Array.from({ length: count }, (_, i) => ({ bag: i % 2 ? 'EUR' : 'GBP', at: at + i }));
    const { entries, summary } = scheduleReplay(sample);
    const queue = createLetterQueue(entries);
    assert.deepEqual(Array.from({ length: count }, () => queue.take()), sample);
    assert.equal(queue.summary().looped, false);
    assert.equal(sorterCopy('zh').data({ ...summary, looped: queue.summary().looped }, at).length, 2);
    assert.equal(queue.peek(), sample[0]);
    assert.equal(queue.take(), sample[0]);
    assert.equal(queue.summary().looped, true);
    assert.match(sorterCopy('zh').data({ ...summary, looped: queue.summary().looped }, at).at(-1),
      count < 30 ? /不足 30 封/ : /已全部用完/);
    assert.match(sorterCopy('en').data({ ...summary, looped: queue.summary().looped }, at).at(-1),
      count < 30 ? /fewer than 30/ : /All real letters/);
  }
});

test('连续覆盖充足但超过三分钟的缓存需要回填', async () => {
  let backfills = 0;
  const { feed, controller } = harness({
    readCache: () => ({ sinceMs: at - 600_000, untilMs: at - 180_001, cursor: 1000, letters: [] }),
    backfill: async () => { backfills++; return { logs: [] }; },
  });
  await feed.load();
  assert.equal(backfills, 1);
  controller.abort();
});

test('长空档每轮只追一页，超量时从同一游标缩小窗口重试', async () => {
  const ranges = [];
  const { feed, advance, controller } = harness({
    readCache: () => ({ sinceMs: at - 600_000, untilMs: at - 90_000, cursor: 900, letters: [] }),
    async rpc(_, method, [query], _timeout, count, limit) {
      assert.equal(method, 'eth_getLogs');
      assert.equal(limit, 36_000);
      ranges.push([Number(query.fromBlock), Number(query.toBlock)]);
      if (ranges.length === 1) throw Object.assign(new Error('字节超限'), { code: 'RPC_RESPONSE_LIMIT' });
      count(24);
      return [];
    },
  });
  await feed.load();
  await feed.start(() => {});
  assert.deepEqual(ranges, [[901, 930]]);
  await advance(11_999);
  assert.equal(ranges.length, 1);
  await advance(1);
  await advance(12_000);
  assert.deepEqual(ranges, [[901, 930], [901, 915], [916, 930]]);
  controller.abort();
});


test('结算只统计已上带的独立真实信件和它们的时间范围', () => {
  const sample = [{ bag: 'EUR', at }, { bag: 'USD', at: at + 10 }];
  const queue = createLetterQueue(scheduleReplay(sample).entries);
  queue.addLive([{ bag: 'SGD', at: at + 20, live: true }]);
  queue.take();
  queue.take();
  assert.deepEqual(queue.summary(), { real: 2, sinceMs: at, untilMs: at + 20, looped: false, replayCount: 2 });
});

test('下班停止轮询，再来只从上次游标按十二秒间隔读新信', async () => {
  let head = 1000;
  const ranges = [];
  const { feed, advance, controller } = harness({
    queryState: () => ({ head }),
    readCache: () => ({ sinceMs: at - 600_000, untilMs: at, cursor: head, letters: [] }),
    rpc: async (_, method, [filter]) => {
      assert.equal(method, 'eth_getLogs');
      ranges.push([Number(filter.fromBlock), Number(filter.toBlock)]);
      return [];
    },
  });
  await feed.load();
  feed.start(() => {});
  head++;
  await advance(12_000);
  feed.stop();
  head++;
  await advance(12_000);
  feed.start(() => {});
  await advance(11_999);
  assert.deepEqual(ranges, [[1001, 1001]]);
  await advance(1);
  assert.deepEqual(ranges, [[1001, 1001], [1002, 1002]]);
  controller.abort();
});

test('独立游戏页没有城市链头时，分两个轮询时隙读链头和金色来信', async () => {
  const reads = [], received = [];
  const { feed, advance, controller } = harness({
    queryState: () => undefined,
    backfill: async () => ({ endBlock: 1000, logs: [log(1000)] }),
    rpc: async (_, method, params, _timeout, bytes, limit) => {
      assert.equal(limit, 36_000);
      reads.push(method);
      if (method === 'eth_blockNumber') return '0x3ea';
      assert.equal(Number(params[0].fromBlock), 1001);
      assert.equal(Number(params[0].toBlock), 1002);
      bytes(400);
      return [log(1002, 'USD', 1, at + 6000)];
    },
  });
  await feed.load();
  feed.start(batch => received.push(...batch));
  await advance(12_000);
  assert.deepEqual(reads, ['eth_blockNumber']);
  await advance(11_999);
  assert.equal(received.length, 0);
  await advance(1);
  assert.deepEqual(reads, ['eth_blockNumber', 'eth_getLogs']);
  assert.ok(received.length === 1 && received[0].live && received[0].bag === 'USD');
  controller.abort();
});
