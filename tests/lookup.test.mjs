import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIndexSource } from '../src/chain/index-source.js';
import { createScanner } from '../src/chain/scan.js';
import { createLookup } from '../src/ui/lookup.js';
import { createAccumulator } from '../src/graph/accumulate.js';
import { installDom, find } from './helpers/dom.mjs';
import { NETS, TRANSFER_TOPIC, USDC_NATIVE_LOG, ZERO } from '../src/config.js';
import { setLang } from '../src/i18n.js';
import { bus } from '../src/bus.js';
const a = '0x' + 'a'.repeat(40), b = '0x' + 'b'.repeat(40), c = '0x' + 'c'.repeat(40);
const transfer = (from = a, to = b, block = 20000) => ({ from, to, block, idx: 0, amount: 3, hash: '0x' + block.toString(16).padStart(64, '0'), blockTime: 1700000000000 + block });
function setup(options = {}) {
  const dom = installDom(), entries = new Map(), calls = [];
  const scanner = { start(addr, { onProgress, resume = true }) {
    calls.push(addr);
    let e = entries.get(addr);
    if (!e) {
      const acc = createAccumulator(addr);
      const s = { status: 'first', head: 20000, frontier: null, bound: null, segments: 0, requests: 0, bytes: 0, transfers: 0, fromTime: 1600000000000, toTime: 1800000000000, etaMs: null, estimatedBytes: null };
      e = { s, acc, phase: 'first' }; entries.set(addr, e);
      e.emit = changes => { Object.assign(s, changes); e.cb?.({ ...s }); };
      e.handle = { state: () => ({ ...s }), snapshot: () => acc.snapshot(), ledger: q => acc.ledger(q), ledgerStats: () => acc.ledgerStats(), orderedRows: () => acc.orderedRows(),
        pause() { e.phase = s.status; e.emit({ status: 'paused' }); }, resume() { e.emit({ status: e.phase }); },
        append(events) { acc.add(events); e.emit({ transfers: acc.stats().count }); return events; },
        fillGap(from, to) { calls.push({ gap: [from, to] }); return Promise.resolve(); },
        stop() { e.emit({ status: 'stopped' }); }, confirm() { e.emit({ status: 'scanning' }); }, toGenesis() { e.emit({ status: 'scanning', bound: 0 }); } };
    }
    e.cb = onProgress; onProgress({ ...e.s }); return e.handle;
  } };
  const lookup = createLookup({ net: NETS.mainnet, scanner, history: { fetchSegment: async (...args) => { calls.push(args); return { transfers: [transfer(b, c, 19999)] }; } }, ...options });
  const ready = (addr = a) => { const e = entries.get(addr); e.acc.add([transfer(addr, addr === a ? b : a)]); e.emit({ status: 'confirm', segments: 1, requests: 28, transfers: 1, bytes: 1000000, frontier: 10001, bound: 0, etaMs: 300000, estimatedBytes: 98000000 }); };
  const action = name => find(dom.get('lookup'), e => e.attrs['data-action'] === name);
  return { lookup, dom, entries, calls, ready, action };
}
test('场所查地址保留网址，只显示图谱，并可带当前地址前往球场', async () => {
  let destination;
  const test = setup({ context: 'venue', onOpenStadium: addr => { destination = addr; },
    getRegistry: () => assert.fail('场所不需要上场记录') });
  location.href = 'https://example.test/?place=launchpad&addr=' + b + '&view=full&at=20000';
  const url = location.href;
  globalThis.history.replaceState = () => assert.fail('场所不应写入网址');
  const root = test.dom.get('lookup');
  await test.lookup.open(a);
  test.ready();
  assert.equal(test.lookup.state().expanded, true);
  assert.equal(location.href, url);
  assert.equal(find(root, node => node.className?.includes('lookup-seat')), undefined);
  assert.equal(find(root, node => node.getAttribute('data-layout') === 'pitch')?.hidden ?? true, true);
  assert.equal(test.lookup.collapse(), false);
  test.action('open-stadium').fire('click');
  assert.equal(destination, a);
  assert.equal(test.lookup.state().open, false);
  assert.equal(location.href, url);
});
test('查地址缓存合约检测，扫描结束无转账时在图谱内显示说明', async () => {
  let calls = 0;
  const test = setup({ getCode: async address => {
    calls++;
    if (address === b) throw new Error('测试 RPC 不可用');
    return '0x6001';
  } });
  const root = test.dom.get('lookup');
  try {
    await test.lookup.open(a);
    test.entries.get(a).emit({ status: 'done', segments: 2, transfers: 0 });
    assert.match(find(root, node => node.className === 'lookup-graph').textContent,
      /This is a contract address with no USDC transfers/);
    test.lookup.close();
    await test.lookup.open(b);
    test.entries.get(b).emit({ status: 'scanning', segments: 2, transfers: 0 });
    assert.ok(find(root, node => node.className === 'mono lookup-range'));
    test.entries.get(b).emit({ status: 'done' });
    assert.match(find(root, node => node.className === 'lookup-scan-status').textContent, /This address has no USDC transfers/);
    assert.equal(find(root, node => node.className === 'lookup-scan-numbers mono'), undefined);
    assert.equal(find(root, node => node.className === 'mono lookup-range'), undefined);
    test.lookup.close();
    await test.lookup.open(a.toUpperCase());
    assert.equal(calls, 2);
    assert.match(root.textContent, /This is a contract address with no USDC transfers/);
  } finally { test.lookup.close(); }
});
test('场所 Escape 先关闭转账详情，再关闭查地址面板', async () => {
  const test = setup({ context: 'venue' });
  const root = test.dom.get('lookup');
  await test.lookup.open(a);
  test.ready();
  find(root, node => node.getAttribute('data-ledger-row')).fire('click');
  const detail = find(root, node => node.className === 'lookup-tx');
  assert.equal(detail.hidden, false);
  assert.equal(test.lookup.escape(), true);
  assert.equal(detail.hidden, true);
  assert.equal(test.lookup.state().open, true);
  assert.equal(test.lookup.escape(), true);
  assert.equal(test.lookup.state().open, false);
  assert.equal(test.lookup.escape(), false);
});
test('关闭场所面板取消在途索引请求，重开保留已读数据', async () => {
  let startRead;
  const inFlight = new Promise(resolve => { startRead = resolve; });
  let hold = true;
  const scanner = createIndexSource({ net: NETS.mainnet, getHead: () => 20000, sleep: async () => {},
    fetchPage: ({ dir }, signal) => {
      if (dir === 'in' && hold) return new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        startRead(signal);
      });
      return { items: dir === 'out' ? [{ ...transfer(), id: 'fixture:0' }] : [], cursor: null };
    },
  });
  const { lookup } = setup({ context: 'venue', scanner });
  try {
    await lookup.open(a);
    const signal = await inFlight;
    lookup.close();
    assert.equal(signal.aborted, true);
    assert.equal(lookup.state().scan.transfers, 1);
    hold = false;
    await lookup.open(a);
    for (let n = 0; n < 100 && lookup.state().scan.status !== 'done'; n++) await Promise.resolve();
    assert.equal(lookup.state().scan.status, 'done');
    assert.equal(lookup.state().scan.transfers, 1);
  } finally { lookup.close(); }
});
test('非法和零地址零请求；第一段立即出图，真实日期和累计汇总，调试扫描字段', async () => {
  const t = setup(); setLang('zh');
  await t.lookup.open('0x123'); assert.equal(t.lookup.state().status, 'invalid');
  await t.lookup.open(ZERO); assert.equal(t.calls.length, 0);
  await t.lookup.open(a); assert.equal(t.lookup.state().scan.status, 'first');
  assert.equal(find(t.dom.get('lookup'), e => e.className === 'lookup-scan-status').textContent, '正在读取更早的记录…');
  t.ready(); const s = t.lookup.state(); assert.equal(s.nodes, 2); assert.equal(s.segments, 1); assert.equal(s.scan.requests, 28);
  assert.doesNotMatch(t.dom.get('lookup').textContent, /已停在最近|已扫描到/);
  assert.equal(t.action('confirm').textContent, '加载更早');
  assert.match(find(t.dom.get('lookup'), e => e.className?.includes('lookup-range')).textContent, /2023-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
  assert.equal(t.action('extend'), undefined); assert.equal(new URL(location.href).searchParams.get('addr'), a);
  t.action('confirm').fire('click'); assert.equal(t.lookup.state().scan.status, 'scanning'); t.lookup.close(); setLang('en');
});
test('关闭、隐藏、TV 自动暂停恢复；用户手动暂停不自动恢复，同地址保留断点', async () => {
  const t = setup(); await t.lookup.open(a); t.ready(); t.action('confirm').fire('click');
  t.lookup.close(); assert.equal(t.lookup.state().scan.status, 'paused');
  await t.lookup.open(a); assert.equal(t.lookup.state().scan.status, 'scanning'); assert.equal(t.lookup.state().segments, 1);
  document.hidden = true; document.fire('visibilitychange'); assert.equal(t.lookup.state().scan.status, 'paused');
  bus.emit('tv', true); document.hidden = false; document.fire('visibilitychange'); assert.equal(t.lookup.state().scan.status, 'paused');
  bus.emit('tv', false); assert.equal(t.lookup.state().scan.status, 'scanning');
  t.action('pause').fire('click'); t.lookup.close(); await t.lookup.open(a); bus.emit('tv', true); bus.emit('tv', false);
  assert.equal(t.lookup.state().scan.status, 'paused'); t.action('resume').fire('click'); assert.equal(t.lookup.state().scan.status, 'scanning');
  t.lookup.close();
});
test('从场所详情再次查同一地址时立即显示缓存，只补扫新区块', async () => {
  const { describeDetailCard } = await import('../src/venue/hud/detail-card.js');
  const { renderNode } = await import('../src/venue/hud/nodes.js');
  const net = NETS.testnet, ranges = [];
  const topic = address => '0x' + address.slice(2).padStart(64, '0');
  const log = {
    address: USDC_NATIVE_LOG, topics: [TRANSFER_TOPIC, topic(a), topic(b)],
    transactionHash: transfer().hash, blockNumber: '0x4e20', logIndex: '0x0',
    data: '0xde0b6b3a7640000', blockTimestamp: '0x6553f100',
  };
  let head = 20000;
  const getHead = () => head, sleep = async () => {};
  const fallback = createScanner({ net, getHead, sleep, rpc: async (_url, method, [filter]) => {
    if (method !== 'eth_getLogs') return '0x0';
    const range = [Number(filter.fromBlock), Number(filter.toBlock)];
    ranges.push(range);
    return range[0] <= 20000 && range[1] >= 20000 && filter.topics[1] === topic(a) ? [log] : [];
  } });
  const scanner = createIndexSource({ net, getHead, sleep, fallback });
  const { lookup } = setup({ net, scanner });
  let pending;
  const detail = renderNode(document, describeDetailCard({ fields: [{ label: '账户', value: a }] }, {
    search: '?place=vault&net=testnet', openLookup: addr => { pending = lookup.open(addr); },
  }));
  const link = find(detail, node => node.href?.includes('addr='));
  const settle = async () => {
    await pending;
    for (let n = 0; n < 1000 && lookup.state().scan?.status !== 'done'; n++) await Promise.resolve();
    assert.equal(lookup.state().scan?.status, 'done');
  };
  try {
    link.fire('click', { button: 0 });
    await settle();
    assert.equal(lookup.state().scan.transfers, 1);
    lookup.close();
    head += 10;
    const previous = ranges.length;
    link.fire('click', { button: 0 });
    assert.equal(lookup.state().scan.transfers, 1);
    await settle();
    assert.deepEqual(ranges.slice(previous), [[20001, 20010], [20001, 20010]]);
  } finally {
    lookup.close();
  }
});
test('展开读取近期段，渐进重绘保留展开；语言不请求、布局保留；居中暂停原扫描', async () => {
  const t = setup(); await t.lookup.open(a); t.ready();
  find(t.dom.get('lookup'), e => e.attrs['data-node'] === b).fire('click');
  await t.action('expand').listeners.click[0](); assert.equal(t.lookup.state().nodes, 3);
  assert.deepEqual(t.calls[1], [b, 10001, 20000]);
  const e = t.entries.get(a); e.acc.add([transfer(a, b, 10000)]); e.emit({ segments: 2, status: 'paused' });
  assert.equal(t.lookup.state().nodes, 3);
  find(t.dom.get('lookup'), e => e.attrs['data-layout'] === 'pitch').fire('click');
  const count = t.calls.length; setLang('zh'); assert.equal(t.calls.length, count); assert.equal(t.lookup.state().layout, 'pitch');
  find(t.dom.get('lookup'), e => e.attrs['data-node'] === b).fire('click'); t.action('center').fire('click');
  assert.equal(t.lookup.state().addr, b); assert.equal(e.s.status, 'paused');
  e.emit({ segments: 99 }); assert.equal(t.lookup.state().segments, 0); t.lookup.close(); setLang('en');
});
test('RPC 繁忙可继续，完成可扫创世，停止保留数据；本页记录不发请求', async () => {
  const ev = { ...transfer(), kind: 'steal' }; let selected;
  const t = setup({ getRegistry: () => new Map([['played', ev]]), onOpenTx: e => { selected = e; } });
  await t.lookup.open(a); t.ready(); const e = t.entries.get(a);
  e.phase = 'scanning'; e.emit({ status: 'error' }); assert.ok(t.action('resume')); t.action('resume').fire('click');
  e.emit({ status: 'done', bound: 10000 }); assert.ok(t.action('genesis')); t.action('genesis').fire('click'); assert.equal(e.s.bound, 0);
  t.action('stop').fire('click'); assert.equal(t.lookup.state().scan.status, 'stopped'); assert.equal(t.lookup.state().nodes, 2);
  find(t.dom.get('lookup'), e => e.className === 'lookup-record').fire('click'); assert.equal(selected, ev); t.lookup.close();
});

test('每 1.5 秒重绘累计图、汇总与最近列表，重复状态不重写文本', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const t = setup(); await t.lookup.open(a); t.ready();
  const e = t.entries.get(a), root = t.dom.get('lookup');
  const summary = find(root, n => n.className === 'lookup-summary');
  const summaryNode = summary.children[0];
  const footprint = find(root, n => n.className === 'lookup-footprint');
  assert.equal(summary.parentNode.children[summary.parentNode.children.indexOf(summary) + 1], footprint);
  const place = find(footprint, n => n.textContent === 'Central Stadium');
  assert.equal(place.tagName, 'span');
  assert.match(footprint.textContent, /Sent 1 transfer/);
  const scanStatus = find(root, n => n.className === 'lookup-scan-status');
  let writes = 0;
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(scanStatus), 'textContent');
  Object.defineProperty(scanStatus, 'textContent', { get() { return descriptor.get.call(this); }, set(v) { writes++; descriptor.set.call(this, v); } });
  e.emit({ status: 'confirm' }); assert.equal(writes, 0); assert.equal(summary.children[0], summaryNode);
  assert.equal(find(footprint, n => n.textContent === 'Central Stadium'), place);
  e.acc.add([transfer(a, c, 10000)]); e.emit({ status: 'scanning', segments: 2, transfers: 2 });
  assert.equal(t.lookup.state().nodes, 2);
  context.mock.timers.tick(1500); assert.equal(t.lookup.state().nodes, 3);
  assert.notEqual(summary.children[0], summaryNode);
  assert.match(footprint.textContent, /Sent 2 transfers · 6 USDC/);
  const recent = find(root, n => n.className === 'lookup-recent');
  assert.equal(find(recent, n => n.className === 'ledger-rows').children.length, 2); t.lookup.close();
});

test('城市足迹复用双语场所名和区块时间，点击先关闭面板再聚焦且不增发请求', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const visits = [];
  const t = setup({ goToPlace: id => visits.push([id, t.dom.get('lookup').hidden, t.lookup.state().scan.status]) });
  setLang('zh');
  try {
    await t.lookup.open(a);
    const e = t.entries.get(a), root = t.dom.get('lookup');
    e.acc.add([{ ...transfer(ZERO, a), blockTime: undefined }]);
    e.emit({ status: 'scanning', segments: 1, transfers: 1, toTime: null });
    const footprint = find(root, n => n.className === 'lookup-footprint');
    assert.match(footprint.textContent, /城市足迹.*转入 1 笔 · 3 USDC.*转出 0 笔 · 0 USDC.*只按 USDC 转账对手方识别/);
    assert.equal(find(footprint, n => n.className === 'lookup-footprint-time mono'), undefined);
    find(footprint, n => n.tagName === 'button' && n.textContent === '造币厂').focus();
    e.emit({ toTime: 1700000000000 }); context.mock.timers.tick(1500);
    assert.match(find(footprint, n => n.className === 'lookup-footprint-time mono').textContent, /2023-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
    assert.equal(document.activeElement === find(footprint, n => n.tagName === 'button' && n.textContent === '造币厂'), true);
    setLang('en');
    assert.ok(find(footprint, n => n.tagName === 'button' && n.textContent === 'The Mint'));
    setLang('zh');
    const mint = find(footprint, n => n.tagName === 'button' && n.textContent === '造币厂');
    mint.fire('click');
    assert.deepEqual(visits, [['mint', true, 'paused']]);
    assert.deepEqual(t.calls, [a]);
  } finally { t.lookup.close(); setLang('en'); }
});

test('停在首批确认处时只留“加载更早”，不显示暂停、停止和剩余时间', async () => {
  const t = setup(); await t.lookup.open(a); t.ready();
  assert.equal(t.action('pause'), undefined); assert.equal(t.action('stop'), undefined); assert.ok(t.action('confirm'));
  assert.doesNotMatch(t.dom.get('lookup').textContent, /剩余约/);
  const bar = find(t.dom.get('lookup'), e => e.className === 'lookup-progress-bar');
  assert.equal(bar.attrs['data-indeterminate'], 'false'); assert.equal(bar.attrs['aria-valuenow'], '100');
  t.action('confirm').fire('click'); assert.ok(t.action('pause'));
  t.lookup.close();
});

test('首段在途时关闭，旧地址回调不会污染新地址；错误和手动暂停跨地址保留', async () => {
  const t = setup(); await t.lookup.open(a); const first = t.entries.get(a);
  t.lookup.close(); t.ready(); assert.equal(t.lookup.state().nodes, 0);
  await t.lookup.open(b); t.ready(b); first.emit({ segments: 90 }); assert.equal(t.lookup.state().segments, 1);
  // 停在首批确认处没有暂停按钮，先加载更早再手动暂停。
  t.action('confirm').fire('click'); t.action('pause').fire('click'); await t.lookup.open(a); await t.lookup.open(b);
  assert.equal(t.lookup.state().scan.status, 'paused');
  t.entries.get(b).emit({ status: 'error' }); t.lookup.close(); await t.lookup.open(b);
  assert.equal(t.lookup.state().scan.status, 'error'); t.lookup.close();
});

test('自动暂停后在途请求报错，重开只展示错误，不自动重试', async () => {
  const t = setup(); await t.lookup.open(a); t.ready(); t.action('confirm').fire('click');
  t.lookup.close(); t.entries.get(a).emit({ status: 'error' });
  await t.lookup.open(a); assert.equal(t.lookup.state().scan.status, 'error'); assert.ok(t.action('resume')); t.lookup.close();
});

test('索引来源、额度、确认与完成文案和估算日期，调试字段完整', async () => {
  const t = setup(); setLang('zh'); await t.lookup.open(a); t.ready();
  const e = t.entries.get(a); e.emit({ source: 'index', quota: 72, pages: 5, timeEstimated: true });
  const root = t.dom.get('lookup');
  assert.match(root.textContent, /数据源：索引/); assert.doesNotMatch(root.textContent, /今日共享额度/);
  assert.equal(find(root, n => n.className === 'lookup-scan-status').textContent, '');
  e.emit({ status: 'scanning', requests: 12, bytes: 2_000_000 });
  assert.equal(find(root, n => n.className === 'lookup-scan-status').textContent, '正在读取更早的记录…');
  assert.doesNotMatch(root.textContent, /已扫描到|已读 \d+ 笔|请求 12|已下载|剩余约/);
  assert.match(root.textContent, /约/);
  assert.equal(t.lookup.state().scan.source, 'index'); assert.equal(t.lookup.state().scan.quota, 72); assert.equal(t.lookup.state().scan.pages, 5);
  e.emit({ status: 'done' }); assert.match(root.textContent, /已读到最早一笔/); assert.equal(t.action('genesis'), undefined);
  e.emit({ source: 'rpc', fallbackReason: 'unavailable' }); assert.match(root.textContent, /改用公共 RPC 扫描/);
  assert.match(root.textContent, /已读到最早一笔/); assert.equal(t.lookup.state().scan.fallbackReason, 'unavailable');
  t.lookup.close(); setLang('en');
});
test('双语索引和 RPC 共用加载更早与上限状态，达到上限时隐藏创世按钮', async () => {
  const t = setup(); setLang('en'); await t.lookup.open(a); t.ready();
  const e = t.entries.get(a), root = t.dom.get('lookup');
  for (const source of ['index', 'rpc']) {
    e.emit({ source, status: 'confirm', limited: false });
    assert.doesNotMatch(root.textContent, /Stopped at the latest/);
    assert.equal(t.action('confirm').textContent, 'Load earlier');
    e.emit({ status: 'done', bound: 10000 });
    assert.equal(Boolean(t.action('genesis')), source === 'rpc');
    e.emit({ limited: true });
    assert.doesNotMatch(root.textContent, /Only the latest 50,000 transfers are counted|Read the earliest transfer/);
    assert.equal(t.action('genesis'), undefined);
    setLang('zh');
    assert.doesNotMatch(root.textContent, /只统计最近|已读到最早一笔/);
    setLang('en');
  }
  t.lookup.close();
});
test('实时追加按 1.5 秒更新汇总和列表，高亮 3 秒，关闭后不追加', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const t = setup(); await t.lookup.open(a); t.ready();
  const e = t.entries.get(a); e.emit({ highestBlock: 20000 });
  const count = t.calls.length; t.lookup.append([transfer(a, c, 20001)]);
  assert.equal(t.calls.length, count); assert.equal(t.lookup.state().nodes, 2);
  context.mock.timers.tick(1500); assert.equal(t.lookup.state().nodes, 3);
  const root = t.dom.get('lookup'); assert.ok(find(root, n => n.className === 'lookup-new'));
  context.mock.timers.tick(3000); assert.equal(find(root, n => n.className === 'lookup-new'), undefined);
  t.lookup.close(); t.lookup.append([transfer(a, c, 20002)]); assert.equal(e.acc.stats().count, 2);
});
test('轮询区块空档超过 30 时补齐一次，同批子集不会再次补齐', async () => {
  const t = setup(); await t.lookup.open(a); t.ready();
  t.entries.get(a).emit({ highestBlock: 20000 });
  t.lookup.append([transfer(b, c, 20040)]); t.lookup.append([transfer(a, c, 20040)]);
  await Promise.resolve();
  assert.deepEqual(t.calls.filter(c => c.gap), [{ gap: [20001, 20040] }]);
  t.lookup.close();
});

test('真实索引句柄接入面板：两页出图、跨来源去重、done 后追加与高亮', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const first = { ...transfer(), id: 'index:one', amountRaw: '3000000' };
  const source = createIndexSource({ getHead: () => 20000, sleep: async () => {}, fetchPage: async q => ({ items: q.dir === 'out' ? [first] : [], cursor: null, remaining: 90 }) });
  const t = setup({ scanner: source }); await t.lookup.open(a);
  for (let n = 0; n < 1000 && t.lookup.state().scan.status !== 'done'; n++) await Promise.resolve();
  assert.equal(t.lookup.state().scan.status, 'done'); assert.equal(t.lookup.state().nodes, 2); assert.equal(t.lookup.state().scan.source, 'index');
  t.lookup.append([{ ...first, id: 'rpc:other' }]); assert.equal(t.lookup.state().scan.transfers, 1);
  const live = { ...transfer(a, c, 20001), id: 'poll:new' };
  t.lookup.append([live]); t.lookup.append([{ ...live, id: 'picked:new' }]);
  assert.equal(t.lookup.state().scan.transfers, 2);
  context.mock.timers.tick(1500); assert.equal(t.lookup.state().nodes, 3);
  assert.ok(find(t.dom.get('lookup'), n => n.className === 'lookup-new'));
  t.lookup.close();
});

test('明细与边逐笔打开时传查地址来源，图筛选纯本地，展开网址与收起', async () => {
  let opened; const t = setup({ onOpenTx: (ev, options) => { opened = { ev, options }; } });
  globalThis.innerWidth = 1440;
  await t.lookup.open(a); t.ready(); const root = t.dom.get('lookup');
  const before = t.calls.length;
  find(root, e => e.attrs['data-ledger-row'] != null).fire('click');
  assert.deepEqual(opened.options, { source: 'lookup', center: a });
  find(root, e => e.attrs['data-node'] === b).fire('click'); t.action('filter-party').fire('click');
  assert.equal(t.lookup.state().ledger.party, b); assert.equal(t.calls.length, before);
  t.action('clear-party').fire('click'); assert.equal(t.lookup.state().ledger.party, null);
  assert.equal(t.lookup.state().expanded, true);
  assert.equal(new URL(location.href).searchParams.get('view'), 'full');
  assert.equal(new URL(location.href).searchParams.get('net'), 'testnet');
  assert.equal(t.lookup.collapse(), true); assert.equal(t.lookup.state().expanded, false);
  assert.equal(new URL(location.href).searchParams.has('view'), false);
  find(root, e => e.attrs.class === 'pass-edge').fire('click');
  assert.equal(t.lookup.state().ledger.party, b);
  find(root, e => e.className === 'lookup-transfer').fire('click'); assert.equal(opened.options.source, 'lookup');
  t.lookup.close(); assert.equal(new URL(location.href).searchParams.has('addr'), false);
});
test('桌面默认展开，手动收起跨查询保留，再展开或刷新恢复默认', async () => {
  const t = setup(); globalThis.innerWidth = 1440;
  await t.lookup.open();
  assert.equal(t.lookup.state().expanded, true);
  await t.lookup.open(a);
  assert.equal(new URL(location.href).searchParams.get('view'), 'full');
  t.action('full-view').fire('click');
  t.lookup.close();
  await t.lookup.open(b);
  assert.equal(t.lookup.state().expanded, false);
  assert.equal(new URL(location.href).searchParams.has('view'), false);
  t.action('full-view').fire('click');
  t.lookup.close();
  await t.lookup.open(c);
  assert.equal(t.lookup.state().expanded, true);
  t.action('full-view').fire('click');
  t.lookup.close();
  const reloaded = setup();
  await reloaded.lookup.open(a);
  assert.equal(reloaded.lookup.state().expanded, true);
  reloaded.lookup.close();
});

test('展开深链桌面恢复，手机拒绝展开并清理 view，新地址重置筛选', async () => {
  const t = setup(); globalThis.innerWidth = 1440;
  location.href = 'https://example.test/?addr=' + a + '&view=full&lang=zh#match';
  await t.lookup.open(a); t.ready(); assert.equal(t.lookup.state().expanded, true);
  t.action('full-view').fire('click'); await t.lookup.open(b); assert.equal(t.lookup.state().ledger.party, null);
  t.lookup.close(); globalThis.innerWidth = 390;
  location.href = 'https://example.test/?addr=' + a + '&view=full'; await t.lookup.open(a);
  assert.equal(t.lookup.state().expanded, false); assert.equal(t.action('full-view').hidden, true);
  assert.equal(new URL(location.href).searchParams.has('view'), false); t.lookup.close(); globalThis.innerWidth = 1440;
});

test('新增数据节流期间保留明细节点，刷新保留当前页和滚动位置', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const t = setup(); await t.lookup.open(a);
  const e = t.entries.get(a);
  e.acc.add(Array.from({ length: 110 }, (_, i) => transfer(a, b, 20000 - i)));
  e.emit({ status: 'confirm', segments: 1, transfers: 110 });
  t.action('next-page').fire('click');
  const root = t.dom.get('lookup'), host = find(root, n => n.className === 'lookup-recent'), details = find(root, n => n.className === 'lookup-details');
  root.scrollTop = 312; details.scrollTop = 222; host.scrollTop = 60;
  const before = find(root, n => n.attrs['data-ledger-row'] != null);
  t.lookup.append([transfer(a, b, 20001)]);
  assert.equal(find(root, n => n.attrs['data-ledger-row'] != null), before);
  context.mock.timers.tick(1500);
  assert.equal(t.lookup.state().ledger.page, 2);
  assert.notEqual(find(root, n => n.attrs['data-ledger-row'] != null), before);
  assert.equal(root.scrollTop, 312); assert.equal(details.scrollTop, 222); assert.equal(host.scrollTop, 60);
  t.lookup.close();
});

test('关闭面板后调整窗口不会恢复已清理的地址参数', async () => {
  let resize; const previous = globalThis.addEventListener;
  globalThis.addEventListener = (key, fn) => { if (key === 'resize') resize = fn; };
  const t = setup();
  try {
    await t.lookup.open(a); t.lookup.close(); resize();
    assert.equal(new URL(location.href).searchParams.has('addr'), false);
  } finally { t.lookup.close(); globalThis.addEventListener = previous; }
});

test('邻居之间的扩展边使用两端筛选，逐笔方向以发送端为参照', async () => {
  let opened; const t = setup({ onOpenTx: (ev, options) => { opened = { ev, options }; } });
  await t.lookup.open(a); t.ready(); find(t.dom.get('lookup'), e => e.attrs['data-node'] === b).fire('click');
  await t.action('expand').listeners.click[0]();
  const edge = find(t.dom.get('lookup'), e => e.attrs.class === 'pass-edge' && /M/.test(e.attrs.d) && e.parentNode.children.indexOf(e) === 1);
  edge.fire('click');
  assert.deepEqual(t.lookup.state().ledger.pair, [b, c]);
  const row = find(t.dom.get('lookup'), e => e.attrs['data-ledger-row'] != null);
  assert.ok(row); row.fire('click'); assert.equal(opened.options.center, b);
  t.action('clear-party').fire('click'); assert.equal(t.lookup.state().ledger.pair, null); t.lookup.close();
});

test('中心地址的转入边仍以查询地址作为详情方向参照', async () => {
  let options; const t = setup({ onOpenTx: (_, value) => { options = value; } });
  await t.lookup.open(a); t.ready();
  const e = t.entries.get(a); e.acc.add([transfer(b, a, 19999)]); e.emit({ status: 'paused', transfers: 2 });
  const root = t.dom.get('lookup');
  find(root, node => node.attrs.class === 'pass-edge' && node.parentNode.children.indexOf(node) === 1).fire('click');
  const row = find(root, node => node.className === 'lookup-transfer');
  const link = find(row.parentNode, node => node.tagName === 'a');
  assert.ok(link?.href.startsWith(NETS.mainnet.tx));
  assert.ok(link.parentNode.parentNode === row.parentNode, '交易链接应与详情按钮位于同一行');
  assert.equal(link.rel, 'noopener noreferrer');
  row.fire('click');
  assert.equal(options.center, a); t.lookup.close();
});

test('导出当前筛选全部页，带 BOM 的中文 CSV，日期与短地址文件名', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const t = setup(); setLang('zh'); await t.lookup.open(a);
  const e = t.entries.get(a);
  e.acc.add(Array.from({ length: 110 }, (_, i) => transfer(i < 70 ? b : a, i < 70 ? a : b, 20000 - i)));
  e.emit({ status: 'confirm', segments: 1, transfers: 110 });
  find(t.dom.get('lookup'), node => node.attrs['data-dir'] === 'in').fire('click'); t.action('next-page').fire('click');
  const previousCreate = URL.createObjectURL, previousRevoke = URL.revokeObjectURL, createElement = document.createElement;
  let blob, filename, clicked = false;
  URL.createObjectURL = value => { blob = value; return 'blob:test'; }; URL.revokeObjectURL = () => {};
  document.createElement = tag => {
    const node = createElement(tag);
    if (tag === 'a') { node.click = () => { clicked = true; filename = node.getAttribute('download'); }; node.remove = () => {}; }
    return node;
  };
  try {
    t.action('export').fire('click'); assert.ok(clicked);
    const bytes = new Uint8Array(await blob.arrayBuffer()), text = Buffer.from(bytes).toString('utf8');
    assert.deepEqual([...bytes.slice(0, 3)], [239, 187, 191]);
    assert.equal(text.trimEnd().split('\r\n').length - 1, 70); assert.match(text, /时间,方向/);
    assert.match(filename, new RegExp('^arc-address-' + a.slice(0, 6) + a.slice(-4) + '-\\d{8}\\.csv$'));
    assert.equal(t.lookup.state().ledger.page, 2);
  } finally { URL.createObjectURL = previousCreate; URL.revokeObjectURL = previousRevoke; document.createElement = createElement; t.lookup.close(); setLang('en'); }
});

test('空闲后追加仍高亮，旧高亮到期不提前刷新下一批数据', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const t = setup(); await t.lookup.open(a); t.ready();
  const root = t.dom.get('lookup'), list = () => find(root, node => node.className === 'ledger-rows');
  context.mock.timers.tick(100); t.lookup.append([transfer(a, b, 20001)]);
  context.mock.timers.tick(1400); assert.equal(list().children.length, 2);
  context.mock.timers.tick(1500); t.lookup.append([transfer(a, b, 20002)]);
  assert.equal(list().children.length, 3); assert.equal(list().children[0].className, 'lookup-new');
  context.mock.timers.tick(50); t.lookup.append([transfer(a, b, 20003)]);
  context.mock.timers.tick(50); assert.equal(list().children.length, 3);
  context.mock.timers.tick(1400); assert.equal(list().children.length, 4); t.lookup.close();
});

test('时间轴中间截止联动、change 写 at、取消跟随、切地址重置与空数据隐藏', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const t = setup(); setLang('zh'); await t.lookup.open(a);
  const e = t.entries.get(a), root = t.dom.get('lookup');
  e.acc.add([transfer(a, b, 100), transfer(a, c, 200)]); e.emit({ status: 'done', segments: 1, transfers: 2 });
  const slider = find(root, n => n.type === 'range'), calls = t.calls.length;
  assert.ok(slider); assert.equal(slider.value, '200');
  slider.value = '150'; slider.fire('input'); assert.equal(new URL(location.href).searchParams.has('at'), false);
  assert.equal(t.lookup.state().ledger.maxBlock, 150); assert.match(root.textContent, /跟随时间轴/);
  assert.match(find(root, n => n.className === 'timeline-readout mono').textContent, /截至 约 \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
  assert.match(find(root, n => n.className === 'ledger-time').textContent, /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
  assert.equal(find(root, n => n.className === 'ledger-rows').children.length, 1);
  slider.fire('change'); assert.equal(new URL(location.href).searchParams.get('at'), '150');
  assert.equal(new URL(location.href).searchParams.get('net'), 'testnet');
  t.action('unfollow').fire('click'); assert.equal(t.lookup.state().ledger.maxBlock, null);
  assert.equal(find(root, n => n.className === 'ledger-rows').children.length, 2);
  t.action('timeline-latest').fire('click'); assert.equal(new URL(location.href).searchParams.has('at'), false);
  assert.equal(t.calls.length, calls);
  await t.lookup.open(b); assert.equal(find(root, n => n.className === 'lookup-timeline').hidden, true);
  t.lookup.close(); setLang('en');
});

test('at 深链等待覆盖后定位，早于保留范围仅完成后提示；重建严格按数据变化和1.5秒节流', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const t = setup(); setLang('zh'); location.href = `https://example.test/?addr=${a}&at=150&lang=zh#match`;
  await t.lookup.open(a); const e = t.entries.get(a), root = t.dom.get('lookup');
  e.acc.add([transfer(a, b, 200)]); e.emit({ status: 'scanning', segments: 1, transfers: 1 });
  assert.equal(new URL(location.href).searchParams.get('at'), '150');
  e.acc.add([transfer(a, c, 100)]); e.emit({ status: 'done', segments: 2, transfers: 2 });
  assert.equal(t.lookup.state().timeline.minBlock, 200);
  context.mock.timers.tick(1500);
  assert.equal(t.lookup.state().timeline.block, 150); assert.equal(t.lookup.state().ledger.maxBlock, 150);
  const bars = find(root, n => n.attrs.class === 'timeline-bars'), first = bars.children[0];
  context.mock.timers.tick(3000); assert.equal(bars.children[0], first);
  t.lookup.close(); location.href = `https://example.test/?addr=${b}&at=1&lang=zh`;
  await t.lookup.open(b); t.ready(b); t.entries.get(b).emit({ status: 'done' });
  assert.match(root.textContent, /早于已读最旧区块/); assert.equal(t.lookup.state().timeline.block, 20000);
  t.lookup.close(); setLang('en');
});

test('播放不写URL，暂停/TV/关闭写截止；导出CSV遵守跟随和取消状态', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  let frame; globalThis.requestAnimationFrame = fn => { frame = fn; return 1; }; globalThis.cancelAnimationFrame = () => {};
  const t = setup(); await t.lookup.open(a); const e = t.entries.get(a), root = t.dom.get('lookup');
  e.acc.add([transfer(a, b, 100), transfer(a, c, 200)]); e.emit({ status: 'done', segments: 1, transfers: 2 });
  let writes = 0; const replace = history.replaceState;
  history.replaceState = (...args) => { writes++; replace(...args); };
  t.action('timeline-play').fire('click'); frame(0); frame(10000);
  assert.equal(writes, 0); assert.equal(t.lookup.state().timeline.block, 150);
  t.action('timeline-play').fire('click'); assert.equal(new URL(location.href).searchParams.get('at'), '150');
  const previousCreate = URL.createObjectURL, createElement = document.createElement; let blob;
  URL.createObjectURL = value => { blob = value; return 'blob:test'; };
  document.createElement = tag => { const n = createElement(tag); if (tag === 'a') { n.click = () => {}; n.remove = () => {}; } return n; };
  try {
    t.action('export').fire('click'); assert.equal((await blob.text()).trimEnd().split('\r\n').length - 1, 1);
    t.action('unfollow').fire('click'); t.action('export').fire('click'); assert.equal((await blob.text()).trimEnd().split('\r\n').length - 1, 2);
  } finally { URL.createObjectURL = previousCreate; document.createElement = createElement; }
  t.action('timeline-play').fire('click'); frame(0); frame(1000); bus.emit('tv', true);
  assert.equal(t.lookup.state().timeline.playing, false); assert.equal(new URL(location.href).searchParams.get('at'), '155');
  bus.emit('tv', false); assert.equal(t.lookup.state().timeline.playing, false);
  t.action('timeline-play').fire('click'); frame(0); frame(1000); t.lookup.close();
  assert.equal(t.lookup.state().timeline.playing, false); assert.equal(new URL(location.href).searchParams.has('at'), false);
});

test('同批新增对手方在节流刷新后立即进入时间轴，非最新截止保持不变', async context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1700000000000 });
  const t = setup(); await t.lookup.open(a); const e = t.entries.get(a), root = t.dom.get('lookup');
  e.acc.add([transfer(a, b, 100), transfer(a, b, 200)]); e.emit({ status: 'scanning', segments: 1, transfers: 2 });
  const slider = find(root, n => n.type === 'range'); slider.value = '150'; slider.fire('input');
  t.lookup.append([transfer(a, c, 201)]); context.mock.timers.tick(1500);
  assert.equal(t.lookup.state().timeline.block, 150); assert.equal(t.lookup.state().timeline.maxBlock, 201);
  assert.equal(find(root, n => n.attrs['data-node'] === c).getAttribute('aria-hidden'), 'true');
  slider.value = '200'; slider.fire('input');
  assert.equal(find(root, n => n.attrs['data-node'] === b).getAttribute('aria-hidden'), 'false');
  assert.equal(find(root, n => n.attrs['data-node'] === c).getAttribute('aria-hidden'), 'true'); t.lookup.close();
});
