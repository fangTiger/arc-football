import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NETS, USDC, USDC_NATIVE_LOG } from '../src/config.js';
import { createRpcPool, MAINNET_RPC_URLS } from '../src/chain/rpc-pool.js';
import { lang, setLang } from '../src/i18n.js';
import { exampleVenueReducer } from './fixtures/city/venue-example.mjs';

const { logs, tx } = JSON.parse(readFileSync(new URL('./fixtures/city/mint.json', import.meta.url), 'utf8'));
const fixtures = [{ events: logs, now: Number(logs[0].blockTimestamp) * 1000 }];

test('规则回放使用真实样本、传递前一轮状态，且相同输入结果一致', async () => {
  const { replay } = await import('../src/venue/rules.js');
  const example = (state, round) => {
    const next = exampleVenueReducer(state, round);
    return { ...next, actions: next.actions.map(action => ({ ...action, count: next.state.count })) };
  };
  const input = [...fixtures, ...fixtures];
  const actions = replay(example, input);
  assert.deepEqual(actions, replay(example, input));
  assert.deepEqual(actions.map(action => [action.ref.tx, action.ref.logIndex, action.count]), [[tx, 3, 1], [tx, 3, 2]]);
});

test('规则校验拒绝缺失字段、无效哈希或日志序号，以及空映射原因', async () => {
  const { validateAction } = await import('../src/venue/rules.js');
  const action = exampleVenueReducer(undefined, fixtures[0]).actions[0];
  assert.equal(validateAction(action), action);
  for (const ref of [undefined, { tx: '0x1234', logIndex: 3 }, { tx }, { tx, logIndex: -1 }]) {
    assert.throws(() => validateAction({ ...action, ref }), /交易哈希或日志序号/);
  }
  for (const reason of [undefined, '  ', {}, [], null]) {
    assert.throws(() => validateAction({ ...action, reason }), /映射原因/);
  }
});

test('周期对齐真实 10 分钟边界，并在结束时隔离快照数据', async () => {
  const { createPeriod } = await import('../src/venue/period.js');
  const start = Date.UTC(2026, 11, 5, 21, 40);
  const lengthMs = 600_000, data = { count: 2 };
  const period = createPeriod({ lengthMs, now: () => start + lengthMs - 1000, snapshot: () => data });
  assert.equal(period.roll(start + lengthMs - 1), null);
  const closed = period.roll(start + lengthMs + 1000);
  data.count = 9;
  assert.deepEqual(closed, { start, end: start + lengthMs, empty: false, data: { count: 2 } });
  assert.deepEqual(period.current, { start: start + lengthMs, end: start + 2 * lengthMs });
});

test('空周期也有快照，长时间挂起只保留最新六份空快照', async () => {
  const { createPeriod } = await import('../src/venue/period.js');
  const period = createPeriod({ lengthMs: 1000, now: () => 1500 });
  assert.deepEqual(period.roll(2000), { start: 1000, end: 2000, empty: true, data: undefined });
  assert.deepEqual(period.roll(100_800), { start: 99_000, end: 100_000, empty: true, data: undefined });
  assert.deepEqual(period.history.map(item => item.start), [94_000, 95_000, 96_000, 97_000, 98_000, 99_000]);
  assert.equal(period.roll(9000), null);
});

test('报告主视觉、指标与声明区域采用互不重叠的 1200×675 版式', async () => {
  const { venueReportLayout } = await import('../src/venue/report-card.js');
  const { width, height, title, hero, metrics, footer } = venueReportLayout(6);
  assert.deepEqual([width, height], [1200, 675]);
  assert.ok(title.y + title.height <= hero.y);
  assert.ok(hero.y + hero.height <= metrics[0].y);
  assert.equal(metrics.length, 6);
  assert.ok(metrics.every(box => box.y + box.height <= footer.y && box.x + box.width <= width));
  assert.ok(footer.y + footer.height <= height);
});

test('空报告仍绘制双语空态与零指标，按 fitText 截断长文案', async () => {
  const { drawVenueReport } = await import('../src/venue/report-card.js');
  const calls = [];
  const context = {
    fillRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    measureText: value => ({ width: value.length * 20 }),
    fillText: (value, x, y) => calls.push({ value, x, y }),
  };
  const canvas = { getContext: () => context };
  drawVenueReport(canvas, {
    title: '长'.repeat(100), period: { empty: true }, metrics: [{ label: '事件', value: 42 }], footer: { url: 'https://example.test/' },
    hero() { assert.fail('空周期不调用场所绘制器'); },
  }, { language: 'zh' });
  assert.deepEqual([canvas.width, canvas.height], [1200, 675]);
  assert.ok(calls.some(({ value }) => value === '本时段没有记录'));
  assert.ok(calls.some(({ value }) => value === '0'));
  assert.ok(calls.some(({ value }) => value.endsWith('…')));
  assert.ok(calls.some(({ value }) => value.startsWith('https://example.test')));
});

test('详情卡中的恶意字段、原因和证据只作为文本，跳转只使用有效地址与哈希', async () => {
  const { describeDetailCard } = await import('../src/venue/hud/detail-card.js');
  const payload = '<img src=x onerror=alert(1)>';
  const addr = '0x' + 'a'.repeat(40);
  const previous = lang();
  setLang('zh');
  try {
    const tree = describeDetailCard({
      fields: [{ label: payload, value: payload }, { label: 'From', value: addr }],
      ref: { tx, logIndex: 3 }, reason: { text: payload }, evidence: [payload],
    }, { net: NETS.testnet, search: '?place=mint&net=testnet&lang=zh' });
    const nodes = [tree];
    for (const node of nodes) nodes.push(...(node.children ?? []));
    assert.ok(nodes.every(node => node.tag !== 'img'));
    assert.equal(nodes.filter(node => node.text === payload).length, 4);
    assert.ok(nodes.some(node => node.href === NETS.testnet.tx + tx));
    assert.ok(nodes.some(node => node.label === '查地址' && node.text === undefined && node.href === '?net=testnet&lang=zh&addr=' + addr));
    const invalid = describeDetailCard({ ref: { tx: 'javascript:alert(1)' } }, { net: NETS.testnet });
    assert.ok(!JSON.stringify(invalid).includes('javascript:'));
  } finally {
    setLang(previous);
  }
});

test('详情字段中的交易哈希链接到当前网络的浏览器并保留复制', async () => {
  const { describeDetailCard } = await import('../src/venue/hud/detail-card.js');
  const hash = '0x' + 'aB'.repeat(32);
  const fields = [{ label: '交易哈希', value: hash }];
  const row = net => describeDetailCard({ fields }, { net }).children[0].children[1].children[1];
  const chip = net => row(net).children.find(node => node.className === 'hex-chip');
  const [link, copy] = chip(NETS.testnet).children;
  assert.equal(link.tag, 'a');
  assert.equal(link.text, '0xaBaBaB…aBaB');
  assert.equal(link.href, NETS.testnet.tx + hash);
  assert.equal(link.title, hash);
  assert.equal(link.external, true);
  assert.equal(copy.tag, 'button');
  assert.equal(copy.text, undefined);
  assert.equal(chip({}).children[0].text, link.text);
  assert.equal(chip({}).children[0].href, undefined);
  fields[0].transaction = false;
  assert.equal(chip(NETS.testnet).children[0].href, undefined);

});

test('回填经令牌桶逐页串行读取，每段最多 2000 块，响应超限即停', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const calls = [];
  let active = false, acquires = 0;
  const backfill = createBackfill({
    bucket: () => ({ acquire: async p => { assert.equal(p, 'backfill'); acquires++; } }),
    rpc: async (url, method, [filter], _timeout, onBytes, _limit, _signal, routing) => {
      assert.equal(active, false);
      active = true;
      assert.equal(url, NETS.testnet.rpc);
      assert.equal(method, 'eth_getLogs');
      assert.equal(acquires, calls.length + 1);
      assert.deepEqual(routing, Number(filter.toBlock) <= 9980 ? { immutable: true, head: 10_000 } : undefined);
      calls.push([Number(filter.fromBlock), Number(filter.toBlock)]);
      assert.deepEqual(filter.address, [USDC]);
      await Promise.resolve();
      onBytes([20_000, 20_000, 22_000][calls.length - 1]);
      active = false;
      return [{ address: USDC, blockNumber: filter.toBlock }];
    },
  });
  const result = await backfill({
    id: 'mint', net: NETS.testnet, address: [USDC_NATIVE_LOG.toUpperCase(), USDC], topics: [],
    head: 10_000, blockSeconds: .5, minutes: 80, maxBytes: 60_000,
  });
  assert.deepEqual(calls, [[8001, 10_000], [6001, 8000], [4001, 6000]]);
  assert.deepEqual(result.logs.map(log => Number(log.blockNumber)), [6000, 8000, 10_000]);
  assert.equal(result.bytes, 62_000);
  assert.equal(result.truncated, true);
});

test('主网回填链头查询和链头页先领令牌，历史页走备用节点时直接发出', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const pool = createRpcPool(() => 0);
  const [official, , blockdaemon] = MAINNET_RPC_URLS;
  const seen = [];
  const signal = new AbortController().signal;
  const backfill = createBackfill({
    bucket: () => ({ async acquire(priority, requestSignal) {
      assert.equal(priority, 'backfill');
      assert.equal(requestSignal, signal);
      seen.push('令牌');
    } }),
    rpc: (url, method, params, _timeout, _onBytes, _limit, requestSignal, routing) =>
      pool.request(url, method, params, endpoint => {
        seen.push([endpoint, method, params[0]?.toBlock]);
        return method === 'eth_blockNumber' ? '0x64' : [];
      }, { ...routing, signal: requestSignal }),
  });
  const result = await backfill({
    net: NETS.mainnet, address: USDC, minutes: 1, blockSeconds: 1, pageBlocks: 20,
    maxBytes: 1000, maxRequests: 3, strictMaxRequests: true, signal,
  });
  assert.deepEqual(seen, [
    '令牌', [official, 'eth_blockNumber', undefined],
    '令牌', [official, 'eth_getLogs', '0x64'],
    [blockdaemon, 'eth_getLogs', '0x50'],
  ]);
  assert.equal(result.requests, 3);
});

test('同一场所跨并发调用及重新进场只回填一次，从同一 Promise 取结果', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const methods = [];
  const backfill = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async (_url, method) => {
      methods.push(method);
      return method === 'eth_blockNumber' ? '0xc8' : [];
    },
  });
  const options = { id: 'fx', net: NETS.testnet, address: USDC, minutes: 1, maxBytes: 60_000 };
  const first = backfill(options);
  assert.equal(backfill(options), first);
  await first;
  assert.equal(backfill({ ...options, minutes: 10 }), first);
  assert.deepEqual(methods, ['eth_blockNumber', 'eth_getLogs']);
});

test('排除地址是唯一过滤项时完全不发起 RPC', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const backfill = createBackfill({ rpc: () => assert.fail('排除地址不能提交 RPC') });
  const result = await backfill({ id: 'test', net: NETS.testnet, address: USDC_NATIVE_LOG, minutes: 1, maxBytes: 2000 });
  assert.deepEqual(result, { logs: [], bytes: 0, requests: 0, truncated: false });
});

test('记分牌、跑马灯和流水列表保留场所提供的纯文本与选择动作', async () => {
  const { describeScoreboard } = await import('../src/venue/hud/scoreboard.js');
  const { describeTicker } = await import('../src/venue/hud/ticker.js');
  const { describeFeedList } = await import('../src/venue/hud/feed-list.js');
  const payload = '<img src=x onerror=alert(1)>';
  const action = { label: payload };
  const scoreboard = describeScoreboard('造币厂', [{ label: '链上数据', value: payload }]);
  assert.deepEqual(scoreboard.children[1].children[1], { tag: 'dd', text: payload });
  const ticker = describeTicker([payload]);
  assert.equal(ticker.children[1].children[0].text, payload);
  assert.equal(ticker.live, 'polite');
  const feed = describeFeedList([action], selected => assert.equal(selected, action));
  const row = feed.children[1].children[0].children[0];
  assert.equal(row.tag, 'button');
  assert.equal(row.text, payload);
  row.onClick();
});

test('离场和重进保留同一周期的统计与空区块游标，翻转时清零', async () => {
  const { createVenueSession } = await import('../src/venue/session.js');
  const session = createVenueSession();
  const cycle = session.enter(0, () => ({ count: 0, seen: new Set() }));
  cycle.state = { count: 46, seen: new Set(['letter:0']) };
  cycle.cover({ from: 10, to: 20, since: 720_000 });
  const restored = session.enter(0, () => ({ count: 0 }));
  assert.equal(restored.state.count, 46);
  assert.ok(restored.state.seen.has('letter:0'));
  assert.equal(restored.cursor, 20);
  restored.cover({ from: 21, to: 25, since: 725_000 });
  assert.equal(restored.cursor, 25);
  assert.equal(restored.partialSince, 720_000);
  assert.equal(session.enter(1_800_000, () => ({ count: 0 })).state.count, 0);
});

test('补读空档超出预算时保留实际起点并标出部分统计', async () => {
  const { createVenueSession } = await import('../src/venue/session.js');
  const cycle = createVenueSession().enter(0, () => ({ count: 46 }));
  cycle.cover({ from: 10, to: 20, since: 0 });
  assert.equal(cycle.partialSince, undefined);
  cycle.cover({ from: 23, to: 30, since: 800_000 });
  assert.equal(cycle.partialSince, 0);
  cycle.cover({ from: 21, to: 22, since: 790_000 });
  assert.equal(cycle.partialSince, undefined);
  assert.equal(cycle.state.count, 46);
});

test('取消历史回填会中止 RPC，重进可以从指定区块重试', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  let start;
  const calls = [];
  const backfill = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async (_, method, [range], _timeout, _bytes, _limit, signal) => {
      assert.equal(method, 'eth_getLogs');
      calls.push(range);
      if (calls.length > 1) return [];
      return new Promise((resolve, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
        start();
      });
    },
  });
  const controller = new AbortController();
  const started = new Promise(resolve => { start = resolve; });
  const options = { id: 'cancel-test', net: NETS.testnet, address: USDC, head: 30, fromBlock: 21, minutes: 1, maxBytes: 2000 };
  const pending = backfill({ ...options, signal: controller.signal });
  await started;
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  const result = await backfill({ ...options, signal: new AbortController().signal });
  assert.equal(result.coveredFromBlock, 21);
  assert.equal(calls[1].fromBlock, '0x15');
});

test('没有显式请求上限时，重进沿用首次回填的分页预算', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const read = createBackfill({
    bucket: () => ({ acquire: async () => {} }),
    rpc: async () => [],
  });
  const result = await read({ net: NETS.testnet, address: USDC, head: 300, fromBlock: 101,
    minutes: 1, blockSeconds: 1, pageBlocks: 30, maxBytes: 2000, signal: new AbortController().signal });
  assert.equal(result.requests, 2);
  assert.equal(result.coveredFromBlock, 241);
  assert.equal(result.truncated, true);
});

test('查地址普通左键在页面内切换，修饰键和中键保留链接行为', async () => {
  const { describeDetailCard } = await import('../src/venue/hud/detail-card.js');
  const { renderNode } = await import('../src/venue/hud/nodes.js');
  const { find, installDom } = await import('./helpers/dom.mjs');
  installDom();
  const addr = '0x' + 'a'.repeat(40);
  const opened = [];
  const root = renderNode(document, describeDetailCard({ fields: [{ label: '账户', value: addr }] }, {
    search: '?place=vault&lang=zh&net=testnet', openLookup: address => opened.push(address),
  }));
  const link = find(root, node => node.href?.includes('addr='));
  assert.equal(link.href, '?net=testnet&lang=zh&addr=' + addr);
  assert.equal(link.type, undefined);
  let prevented = 0;
  for (const props of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    link.fire('click', { button: 0, preventDefault: () => prevented++, ...props });
  }
  assert.equal(prevented, 0);
  assert.deepEqual(opened, []);
  link.fire('click', { button: 0, preventDefault: () => prevented++ });
  assert.equal(prevented, 1);
  assert.deepEqual(opened, [addr]);
});
