// 索引数据源全部使用注入的分页、时钟和后备扫描器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIndexSource } from '../src/chain/index-source.js';
import { createScanner } from '../src/chain/scan.js';
// 测试不联网：链头未知时补读 eth_blockNumber 的请求一律失败，保持“链头未知”的语义
const noRpc = async () => { throw new Error('测试不联网'); };
const A = i => '0x' + i.toString(16).padStart(40, '0');
const item = (n, from = A(1), to = A(2)) => ({ id: `tx:${n}`, hash: '0x' + n.toString(16).padStart(64, '0'), block: n, from, to, amountRaw: '1000000', kind: 'native' });
async function until(fn) { for (let i = 0; i < 30000; i++) { if (fn()) return; await Promise.resolve(); } assert.fail('未到达预期状态'); }
function setup(reply = () => ({ items: [], cursor: null })) {
  const calls = [], waits = [], progress = [], fallbackCalls = [];
  const fallback = { start(addr, options) {
    fallbackCalls.push({ addr, options }); let status = 'scanning';
    const h = { pause: () => { status = 'paused'; }, resume: () => { status = 'scanning'; }, stop: () => { status = 'stopped'; }, confirm() {}, toGenesis() {},
      state: () => ({ status, head: 1000, frontier: options.startFrom ?? 0, transfers: options.accumulator.stats().count }), snapshot: () => options.accumulator.snapshot(),
      append: events => options.accumulator.add(events) };
    return h;
  } };
  const source = createIndexSource({ rpc: noRpc, fetchPage: async q => { calls.push(q); return reply(q, calls.length); },
    getHead: () => 1000, getBlockSeconds: () => 0.8, now: () => 1000000, sleep: async ms => { waits.push(ms); }, fallback });
  return { source, calls, waits, progress, fallbackCalls, start: () => source.start(A(1), { onProgress: s => progress.push(s) }) };
}
test('首屏两页、两个方向交替、串行间隔、完成与估算时间', async () => {
  const t = setup((q, n) => ({ items: [item(1000 - n)], cursor: n < 3 ? `page-${n}` : null, quota: { used: n, limit: 100 } })), h = t.start();
  await until(() => h.state().status === 'confirm');
  h.confirm(); await until(() => h.state().status === 'done');
  assert.deepEqual(t.calls.map(q => q.dir), ['out', 'in', 'out', 'in']);
  assert.equal(t.calls[2].cursor, 'page-1'); assert.equal(t.calls[3].cursor, 'page-2');
  assert.equal(t.progress.find(s => s.pages === 2).transfers, 2); assert.deepEqual(t.waits, [200, 200, 200]);
  assert.equal(h.state().source, 'index'); assert.equal(h.state().quota, 96); assert.equal(h.snapshot().range.fromTime, 996800);
});
test('索引首批只读转出和转入首页，确认后每批读取 5 页', async () => {
  const t = setup((q, n) => ({ items: [item(1000 - n)], cursor: `p-${n}` })), h = t.start();
  for (const pages of [2, 7, 12]) {
    await until(() => h.state().status === 'confirm');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(t.calls.length, pages);
    assert.equal(h.state().requests, pages);
    if (pages === 2) assert.deepEqual(t.calls.map(q => [q.dir, q.cursor, q.limit]), [['out', undefined, '500'], ['in', undefined, '500']]);
    assert.ok(t.calls.slice(2).every(q => q.cursor && !Object.hasOwn(q, 'limit')));
    if (pages < 12) h.confirm();
  }
  h.stop();
});

test('转出和转入均不足 500 笔时两页读完，不需要确认', async () => {
  const t = setup(q => ({
    items: q.dir === 'out'
      ? Array.from({ length: 150 }, (_, i) => item(1000 - i))
      : Array.from({ length: 150 }, (_, i) => item(850 - i, A(2), A(1))),
    cursor: null,
  })), h = t.start();
  await until(() => h.state().status === 'done');
  assert.deepEqual(t.calls.map(q => [q.dir, q.limit]), [['out', '500'], ['in', '500']]);
  assert.equal(h.state().requests, 2);
  assert.equal(h.state().transfers, 300);
  assert.ok(t.progress.every(s => s.status !== 'confirm'));
});

test('索引重开先补新页，再回到原批次等待状态和游标', async () => {
  let fresh = false;
  const t = setup((q, n) => {
    if (!fresh) return { items: [item(1000 - n)], cursor: `p-${n}` };
    if (!q.cursor) return { items: [item(q.dir === 'out' ? 1004 : 1003)], cursor: 'refresh-1' };
    if (q.cursor === 'refresh-1') return { items: [item(q.dir === 'out' ? 1002 : 1001)], cursor: 'refresh-2' };
    if (q.cursor === 'refresh-2') return { items: [item(q.dir === 'out' ? 999 : 998)], cursor: 'unused' };
    return { items: [], cursor: `p-${n}` };
  }), h = t.start();
  await until(() => h.state().status === 'confirm');
  fresh = true; assert.equal(t.start(), h);
  await until(() => h.state().status === 'confirm');
  assert.deepEqual(t.calls.slice(2).map(q => q.cursor), [undefined, undefined, 'refresh-1', 'refresh-1', 'refresh-2', 'refresh-2']);
  assert.deepEqual(t.calls.slice(2, 4).map(q => q.limit), ['500', '500']);
  assert.ok(t.calls.slice(4).every(q => !Object.hasOwn(q, 'limit')));
  assert.equal(h.state().transfers, 6);
  h.confirm(); await until(() => h.state().status === 'confirm');
  assert.equal(t.calls[8].cursor, 'p-1'); assert.equal(t.calls.length, 13); h.stop();
});

test('索引到 50 页结束，重开只补新页且保持上限状态', async () => {
  let fresh = false;
  const t = setup((q, n) => fresh
    ? { items: [item(q.dir === 'out' ? 1002 : 1001), item(q.dir === 'out' ? 999 : 998)], cursor: 'unused' }
    : { items: [item(1000 - n)], cursor: `p-${n}` }), h = t.start();
  for (let pages = 2; pages < 50; pages += 5) {
    await until(() => h.state().status === 'confirm');
    assert.equal(t.calls.length, pages); h.confirm();
  }
  await until(() => h.state().status === 'done');
  assert.equal(h.state().limited, true); assert.equal(h.state().transfers, 50);
  h.confirm(); h.toGenesis(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(t.calls.length, 50); assert.equal(t.fallbackCalls.length, 0);
  fresh = true; assert.equal(t.start(), h);
  await until(() => h.state().status === 'done');
  assert.equal(h.state().limited, true); assert.equal(h.state().transfers, 52);
  assert.deepEqual(t.calls.slice(50).map(q => q.cursor), [undefined, undefined]);
  assert.equal(t.fallbackCalls.length, 0);
});
for (const status of [429, 503]) test(`首页 ${status} 整体交给 RPC，包括第二方向失败`, async () => {
  for (const failedPage of [1, 2]) {
    const t = setup((q, n) => { if (n === failedPage) throw Object.assign(new Error('不可用'), { status }); return { items: [item(900)], cursor: null }; }), h = t.start();
    await until(() => h.state().source === 'rpc');
    assert.equal(t.fallbackCalls[0].options.startFrom, failedPage === 1 ? undefined : 1000); assert.equal(h.state().transfers, failedPage === 1 ? 0 : 1);
  }
});
test('中途降级从最旧区块继续，自转账和实时追加跨多页去重', async () => {
  const self = item(999, A(1), A(1));
  const t = setup((q, n) => { if (n === 5) throw new Error('断网'); return { items: [self, item(1000 - n)], cursor: 'next' }; }), h = t.start();
  await until(() => h.state().status === 'confirm'); h.confirm();
  await until(() => h.state().source === 'rpc'); assert.equal(t.fallbackCalls[0].options.startFrom, 997);
  const before = h.state().transfers; h.append([self, item(1100)]); h.append([item(1100)]);
  assert.equal(h.state().transfers, before + 1); assert.equal(h.snapshot().totals.count, before + 1);
});
test('暂停包括等待间隔中暂停都不能发新请求，停止后失败不降级', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const t = setup(async (q, n) => { if (n === 1) await gate; return { items: [], cursor: 'next' }; }), h = t.start();
  await until(() => t.calls.length === 1); h.pause(); release();
  for (let i = 0; i < 100; i++) await Promise.resolve(); assert.equal(t.calls.length, 1);
  h.resume(); await until(() => t.calls.length >= 2); h.stop();
  for (let i = 0; i < 100; i++) await Promise.resolve(); assert.equal(h.state().status, 'stopped'); assert.equal(t.fallbackCalls.length, 0);
  let finishWait; const wait = new Promise(r => { finishWait = r; }); let count = 0;
  const source = createIndexSource({ rpc: noRpc, fetchPage: async () => { count++; return { items: [], cursor: 'next' }; }, sleep: () => wait });
  const k = source.start(A(1)); await until(() => count === 1); k.pause(); finishWait();
  for (let i = 0; i < 100; i++) await Promise.resolve(); assert.equal(count, 1); k.stop();
});
test('单方向读完后只翻另一方向，重复打开保留句柄，切换地址自动暂停', async () => {
  const t = setup((q, n) => ({ items: [item(1000 - n)], cursor: q.dir === 'out' ? null : 'next' })), h = t.start();
  await until(() => h.state().status === 'confirm'); assert.equal(t.calls.filter(q => q.dir === 'out').length, 1);
  assert.equal(t.source.start(A(1), { resume: false }), h);
  const other = t.source.start(A(3)); assert.equal(h.state().status, 'paused'); other.stop(); h.stop();
});
test('真实 RPC 后备共享累计器且扫描包含最浅方向的续扫边界', async () => {
  const rpcCalls = [], scanner = createScanner({ getHead: () => 1000, sleep: async () => {}, rpc: async (url, method, params) => {
    rpcCalls.push({ method, params }); return method === 'eth_getLogs' ? [] : '0x1';
  } });
  let n = 0;
  const source = createIndexSource({ rpc: noRpc, fallback: scanner, getHead: () => 1000, sleep: async () => {}, fetchPage: async () => {
    if (++n === 3) throw new Error('断网'); return { items: [item(n === 1 ? 900 : 800)], cursor: 'next' };
  } });
  const h = source.start(A(1)); await until(() => h.state().status === 'confirm');
  h.confirm(); await until(() => h.state().status === 'done');
  assert.equal(h.state().source, 'rpc'); assert.equal(h.snapshot().totals.count, 2);
  assert.ok(rpcCalls.filter(c => c.method === 'eth_getLogs').every(c => Number(c.params[0].toBlock) <= 900));
});

test('切换地址时在途索引请求与新地址严格串行', async () => {
  let release, active = 0, maximum = 0, calls = 0;
  const gate = new Promise(r => { release = r; });
  const source = createIndexSource({ rpc: noRpc, sleep: async () => {}, fetchPage: async () => {
    active++; maximum = Math.max(maximum, active); calls++;
    if (calls === 1) await gate;
    active--; return { items: [], cursor: null };
  } });
  const a = source.start(A(1)); await until(() => calls === 1);
  const b = source.start(A(2));
  for (let i = 0; i < 100; i++) await Promise.resolve();
  assert.equal(calls, 1); release(); await until(() => b.state().status === 'done');
  assert.equal(maximum, 1); a.stop();
});
test('重新打开已经降级的暂停句柄时恢复 RPC', async () => {
  const t = setup(() => { throw new Error('断网'); }), h = t.start();
  await until(() => h.state().source === 'rpc'); h.pause(); assert.equal(h.state().status, 'paused');
  assert.equal(t.source.start(A(1)), h); assert.equal(h.state().status, 'scanning'); h.stop();
});

test('默认分页使用站点根路径，读取额度响应头', async () => {
  const oldFetch = globalThis.fetch, oldLocation = globalThis.location; const urls = [];
  globalThis.location = { origin: 'https://example.invalid' };
  globalThis.fetch = async url => { urls.push(new URL(url)); return { ok: true, headers: new Headers({ 'x-index-quota': '42' }), json: async () => ({ items: [], cursor: null }) }; };
  try {
    const source = createIndexSource({ rpc: noRpc, sleep: async () => {} }), h = source.start(A(1));
    await until(() => h.state().status === 'done');
    assert.ok(urls.every(url => url.pathname === '/api/transfers' && url.origin === 'https://example.invalid'));
    assert.equal(h.state().quota, 42); assert.equal(urls.length, 2);
  } finally { globalThis.fetch = oldFetch; if (oldLocation === undefined) delete globalThis.location; else globalThis.location = oldLocation; }
});
test('等待第二页间隔中暂停，恢复后仍先读取另一个方向首页', async () => {
  let release, waits = 0; const gate = new Promise(r => { release = r; }), calls = [];
  const source = createIndexSource({ rpc: noRpc, sleep: async () => { if (++waits === 1) await gate; }, fetchPage: async q => { calls.push(q); return { items: [], cursor: 'next' }; } });
  const h = source.start(A(1)); await until(() => waits === 1); h.pause(); release();
  for (let i = 0; i < 100; i++) await Promise.resolve(); h.resume();
  await until(() => calls.length >= 2); assert.equal(calls[1].dir, 'in'); h.stop();
});

test('完成、暂停与停止后重开，先刷新首页再继续旧游标，保留累计结果', async () => {
  for (const previous of ['done', 'paused', 'stopped']) {
    const calls = []; let fresh = false;
    const source = createIndexSource({ rpc: noRpc, getHead: () => fresh ? 1100 : 1000, sleep: async () => {}, fetchPage: async q => {
      calls.push(q);
      if (!q.cursor) return { items: fresh ? [item(1100), item(1000)] : [item(1000)], cursor: previous === 'done' ? null : 'old-cursor' };
      return { items: [item(900)], cursor: null };
    } });
    let h;
    h = source.start(A(1), { onProgress: s => { if (!fresh && previous !== 'done' && s.pages === 2) h[previous === 'paused' ? 'pause' : 'stop'](); } });
    await until(() => h.state().status === previous); const n = calls.length;
    fresh = true; h = source.start(A(1));
    if (previous !== 'done') { await until(() => h.state().status === 'confirm'); h.confirm(); }
    await until(() => h.state().status === 'done');
    assert.equal(calls[n].cursor, undefined); assert.equal(calls[n + 1].cursor, undefined);
    assert.equal(h.snapshot().totals.count, previous === 'done' ? 2 : 3);
    if (previous !== 'done') assert.equal(calls[n + 2].cursor, 'old-cursor');
  }
});

test('同一事件循环连续重开只运行最新一次读取', async () => {
  let heads = 0, pages = 0;
  const source = createIndexSource({ sleep: async () => {},
    rpc: async () => { heads++; return '0x100'; },
    fetchPage: async () => { pages++; return { items: [], cursor: null }; },
  });
  const first = source.start(A(1)), second = source.start(A(1));
  assert.equal(first, second); await until(() => second.state().status === 'done');
  assert.equal(heads, 1); assert.equal(pages, 2);
});

// RPC 与索引刻意使用不同 id；同一 xkey 的多条日志必须保留出现次数。
const rpcEvent = (event, i) => ({ ...event, id: `rpc:${i}`, idx: i, amountRaw: BigInt(event.amountRaw), amount: Number(event.amountRaw) / 1e6 });
test('两方向深度不同，RPC 从最浅边界包含续扫，不漏不重', async () => {
  const out = item(950), incoming = item(800, A(2), A(1));
  const t = setup((q, n) => { if (n === 3) throw new Error('断网'); return { items: [q.dir === 'out' ? out : incoming], cursor: 'more' }; });
  const h = t.start(); await until(() => h.state().status === 'confirm'); h.confirm();
  await until(() => h.state().source === 'rpc');
  const { options } = t.fallbackCalls[0]; assert.equal(options.startFrom, 950);
  const events = [out, item(900), item(900, A(2), A(1)), incoming, item(700, A(2), A(1))].map(rpcEvent);
  options.accumulator.add(events.filter(options.accept));
  assert.equal(h.snapshot().totals.count, 4);
  assert.equal(h.snapshot().totals.sent.count, 2); assert.equal(h.snapshot().totals.received.count, 2);
});
test('边界区块跨页：xkey 多重集合只消耗已读次数', async () => {
  const same = item(900), two = { ...same, id: 'index:second' };
  const t = setup((q, n) => { if (n === 4) throw new Error('断网'); return { items: q.dir === 'out' ? [n === 1 ? same : two] : [], cursor: q.dir === 'out' ? 'more' : null }; });
  const h = t.start(); await until(() => h.state().status === 'confirm'); h.confirm();
  await until(() => h.state().source === 'rpc');
  const { options } = t.fallbackCalls[0]; assert.equal(options.startFrom, 900);
  options.accumulator.add([same, same, same].map(rpcEvent).filter(options.accept));
  assert.equal(h.snapshot().totals.count, 3);
});
test('自转账两方向覆盖独立判断，索引已读一方向的记录不再累计', async () => {
  const self = item(900, A(1), A(1));
  const t = setup((q, n) => { if (n === 3) throw new Error('断网'); return { items: q.dir === 'out' ? [self] : [item(950, A(2), A(1))], cursor: 'more' }; });
  const h = t.start(); await until(() => h.state().status === 'confirm'); h.confirm();
  await until(() => h.state().source === 'rpc');
  const { options } = t.fallbackCalls[0];
  options.accumulator.add([self, self, item(850, A(1), A(1))].map(rpcEvent).filter(options.accept));
  assert.equal(h.snapshot().totals.count, 4);
  assert.equal(h.snapshot().totals.sent.count, 3); assert.equal(h.snapshot().totals.received.count, 4);
});
test('append 与索引第一页重叠用 xkey 去重，重复 picked 不增加计数', async () => {
  const ev = item(999); const t = setup(q => ({ items: q.dir === 'out' ? [ev] : [], cursor: null }));
  const h = t.start(); await until(() => h.state().status === 'done');
  h.append([rpcEvent(ev, 99)]); h.append([rpcEvent(item(1001), 0)]); h.append([rpcEvent(item(1001), 1)]);
  assert.equal(h.snapshot().totals.count, 2);
});
test('空档补齐只读 0xfffe 两方向且与追加及索引 xkey 去重', async () => {
  const ev = item(999), live = item(1040), missed = item(1020); const calls = [];
  const source = createIndexSource({ rpc: noRpc, getHead: () => 1000, sleep: async () => {},
    fetchPage: async q => ({ items: q.dir === 'out' ? [ev] : [], cursor: null }),
    rpc: async (url, method, [f]) => { calls.push({ method, f }); return f.topics[1] ? [ev, missed, live].map((e, i) => ({
      address: f.address, topics: [f.topics[0], '0x' + e.from.slice(2).padStart(64, '0'), '0x' + e.to.slice(2).padStart(64, '0')],
      transactionHash: e.hash, logIndex: '0x' + i.toString(16), blockNumber: '0x' + e.block.toString(16), data: '0x' + (BigInt(e.amountRaw) * 10n ** 12n).toString(16) })) : []; } });
  const h = source.start(A(1)); await until(() => h.state().status === 'done');
  h.append([rpcEvent(live, 0)]); await h.fillGap(999, 1040);
  assert.equal(calls.length, 2); assert.ok(calls.every(c => c.f.address === '0xfffffffffffffffffffffffffffffffffffffffe'));
  assert.equal(h.snapshot().totals.count, 3);
});

test('追加先到、索引后到：相同 xkey 只累计一次', async () => {
  let release; const gate = new Promise(r => { release = r; }); const ev = item(999);
  const t = setup(async q => { await gate; return { items: q.dir === 'out' ? [ev] : [], cursor: null }; });
  const h = t.start(); await until(() => t.calls.length === 1);
  h.append([rpcEvent(ev, 88)]); release(); await until(() => h.state().status === 'done');
  assert.equal(h.snapshot().totals.count, 1);
});
test('已完成方向完全覆盖，另一方向从自己的边界续扫', async () => {
  const out = item(990), incoming = item(950, A(2), A(1));
  const t = setup((q, n) => { if (n === 3) throw new Error('断网'); return { items: q.dir === 'out' ? [out] : [incoming], cursor: q.dir === 'out' ? null : 'more' }; });
  const h = t.start(); await until(() => h.state().status === 'confirm'); h.confirm();
  await until(() => h.state().source === 'rpc');
  const { options } = t.fallbackCalls[0]; assert.equal(options.startFrom, 950);
  options.accumulator.add([item(900), incoming, item(900, A(2), A(1))].map(rpcEvent).filter(options.accept));
  assert.equal(h.snapshot().totals.count, 3);
});
test('近期 xkey 集合按区块淘汰且不超过 5000 项', async () => {
  const t = setup(), h = t.start(); await until(() => h.state().status === 'done');
  for (let n = 1001; n <= 6001; n++) h.append([rpcEvent(item(n), n)]);
  const before = h.snapshot().totals.count;
  h.append([rpcEvent(item(6001), 99999)]); assert.equal(h.snapshot().totals.count, before);
  h.append([rpcEvent(item(1001), 99998)]); assert.equal(h.snapshot().totals.count, before + 1);
});

test('feed 尚未给出高度时，中途降级不能从零续扫', async () => {
  let n = 0, options;
  const source = createIndexSource({ rpc: noRpc, getHead: () => 0, sleep: async () => {},
    fetchPage: async () => { if (++n === 2) throw new Error('断网'); return { items: [item(900)], cursor: null }; },
    fallback: { start(addr, value) { options = value; return { state: () => ({ status: 'scanning' }) }; } } });
  const h = source.start(A(1)); await until(() => h.state().source === 'rpc'); assert.equal(options.startFrom, undefined);
  assert.equal(options.accept(rpcEvent(item(900), 77)), false);
  assert.equal(options.accept(rpcEvent(item(850, A(2), A(1)), 78)), true);
});

test('索引刷新前先补齐的空档，与随后到达的索引页不重复', async () => {
  let release; const gate = new Promise(r => { release = r; }); const ev = item(1020);
  const source = createIndexSource({ rpc: noRpc, getHead: () => 1000, sleep: async () => {}, fetchPage: async q => {
    await gate; return { items: q.dir === 'out' ? [ev] : [], cursor: null };
  }, rpc: async (url, method, [f]) => f.topics[1] ? [{ address: f.address, topics: [f.topics[0], '0x' + ev.from.slice(2).padStart(64, '0'), '0x' + ev.to.slice(2).padStart(64, '0')],
    transactionHash: ev.hash, logIndex: '0x0', blockNumber: '0x3fc', data: '0xde0b6b3a7640000' }] : [] });
  const h = source.start(A(1));
  // 补齐先占用共用队列，索引随后读取同一转账。
  await h.fillGap(1001, 1040); release();
  await until(() => h.state().status === 'done'); assert.equal(h.snapshot().totals.count, 1);
});

test('已读完句柄重开首页失败，安全从新头降级而非负无穷', async () => {
  let fresh = false, options;
  const source = createIndexSource({ rpc: noRpc, getHead: () => fresh ? 1100 : 1000, sleep: async () => {},
    fetchPage: async q => { if (fresh) throw new Error('断网'); return { items: [q.dir === 'out' ? item(900) : item(800, A(2), A(1))], cursor: null }; },
    fallback: { start(addr, value) { options = value; return { state: () => ({ status: 'scanning' }) }; } } });
  const h = source.start(A(1)); await until(() => h.state().status === 'done');
  fresh = true; source.start(A(1)); await until(() => h.state().source === 'rpc');
  assert.equal(options.startFrom, 1100);
  options.accumulator.add([item(1050), item(900), item(800, A(2), A(1))].map(rpcEvent).filter(options.accept));
  assert.equal(h.snapshot().totals.count, 3);
});
test('刷新尚未接回旧首页就失败，补扫新旧链头空档并抵消旧累计', async () => {
  let fresh = false, options;
  const source = createIndexSource({ rpc: noRpc, getHead: () => fresh ? 1100 : 1000, sleep: async () => {},
    fetchPage: async q => {
      if (fresh && q.dir === 'in') throw new Error('断网');
      return { items: fresh ? [item(1090)] : [q.dir === 'out' ? item(900) : item(800, A(2), A(1))], cursor: fresh ? 'new' : null };
    }, fallback: { start(addr, value) { options = value; return { state: () => ({ status: 'scanning' }) }; } } });
  const h = source.start(A(1)); await until(() => h.state().status === 'done');
  fresh = true; source.start(A(1)); await until(() => h.state().source === 'rpc');
  assert.equal(options.startFrom, 1100);
  options.accumulator.add([item(1090), item(1050), item(900), item(800, A(2), A(1))].map(rpcEvent).filter(options.accept));
  assert.equal(h.snapshot().totals.count, 4);
});

test('同一批轮询中相同 xkey 的多笔转账保留次数，picked 子集不重复', async () => {
  const t = setup(), h = t.start(); await until(() => h.state().status === 'done');
  const first = rpcEvent(item(1001), 1), second = rpcEvent(item(1001), 2);
  h.append([first, second]); assert.equal(h.snapshot().totals.count, 2);
  h.append([second]); h.append([first, second]); assert.equal(h.snapshot().totals.count, 2);
});

test('链头未知时补读一次 eth_blockNumber，估算时间随区块变化而不是全部等于当前时间', async () => {
  const calls = [];
  const source = createIndexSource({ getHead: () => 0, getBlockSeconds: () => 0.5, now: () => 1_000_000_000,
    rpc: async (url, method) => { calls.push(method); return '0x3e8'; }, sleep: async () => {},
    fetchPage: async q => ({ items: q.dir === 'out' ? [item(900), item(500)] : [], cursor: null }) });
  const h = source.start(A(1));
  await until(() => h.state().status === 'done');
  assert.deepEqual(calls, ['eth_blockNumber']);
  assert.equal(h.state().head, 1000);
  const { range } = h.snapshot();
  assert.equal(range.toTime, 1_000_000_000 - 100 * 500);
  assert.equal(range.fromTime, 1_000_000_000 - 500 * 500);
});
