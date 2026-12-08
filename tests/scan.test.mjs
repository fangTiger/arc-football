// 扫描器测试只用假 RPC、可控 Promise 和虚拟时钟，不使用真实定时器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as scanning from '../src/chain/scan.js';
import { createAccumulator } from '../src/graph/accumulate.js';
import { createHistory } from '../src/chain/history.js';
import { NETS, USDC_NATIVE_LOG, TRANSFER_TOPIC } from '../src/config.js';
const A = i => '0x' + i.toString(16).padStart(40, '0'), hex = n => '0x' + n.toString(16);
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { resolve, promise }; };
const busy = () => Object.assign(new Error('限流'), { code: -32005 });
const log = (block, i = 0) => ({ address: USDC_NATIVE_LOG, topics: [TRANSFER_TOPIC, '0x' + A(1).slice(2).padStart(64, '0'), '0x' + A(2).slice(2).padStart(64, '0')], data: '0x' + (100000n * 10n ** 12n).toString(16), transactionHash: '0x' + block.toString(16).padStart(64, '0'), logIndex: hex(i), blockNumber: hex(block), blockTimestamp: hex(1700000000 + block) });
async function until(fn) {
  for (let i = 0; i < 10000; i++) { if (fn()) return; await Promise.resolve(); }
  assert.fail('扫描未到达预期状态');
}
function setup({ head = 99999, first = 25001, reply, bytes = 100, duration = 1 } = {}) {
  let time = 1700100000000, active = 0, maximum = 0;
  const calls = [], waits = [], progress = [];
  const scanner = scanning.createScanner({ net: NETS.mainnet, getHead: () => head, now: () => time,
    sleep: async ms => { waits.push(ms); time += ms; },
    rpc: async (url, method, params, onBytes, routing) => {
      calls.push({ method, params, routing }); active++; maximum = Math.max(maximum, active);
      try {
        time += duration; onBytes?.(method === 'eth_getLogs' ? bytes : 100);
        if (reply) return await reply(method, params, calls.length);
        if (method === 'eth_getLogs') return [log(Number(params[0].toBlock))];
        return Number(params[1]) >= first ? (method === 'eth_getBalance' ? '0x1' : '0x0') : '0x0';
      } finally { active--; }
    },
  });
  const start = (addr = A(1), callback) => scanner.start(addr, { onProgress: s => { progress.push(s); callback?.(s); } });
  return { scanner, start, calls, waits, progress, head: n => { head = n; }, maximum: () => maximum };
}

test('第一屏两次日志请求后通知；串行二分、对齐终点和真实时间、字节及累计统计', async () => {
  assert.equal(typeof scanning.createScanner, 'function');
  const t = setup(), h = t.start(); await until(() => h.state().status === 'done');
  assert.deepEqual(t.calls.slice(0, 2).map(c => c.method), ['eth_getLogs', 'eth_getLogs']);
  for (const { method, params, routing } of t.calls) {
    const historical = method === 'eth_getLogs' && Number(params[0].toBlock) <= 99979;
    assert.deepEqual(routing, historical ? { immutable: true, head: 99999 } : undefined);
  }
  assert.equal(t.progress.find(s => s.segments === 1).requests, 2);
  const s = h.state(); assert.equal(s.bound, 20000); assert.equal(s.frontier, 20000); assert.equal(s.segments, 8);
  assert.equal(s.transfers, 8); assert.equal(s.bytes, s.requests * 100); assert.equal(t.maximum(), 1);
  assert.equal(s.toTime, (1700000000 + 99999) * 1000);
  assert.ok(t.calls.filter(c => c.method !== 'eth_getLogs').length <= 12);
  for (let i = 2; i < t.calls.length && t.calls[i].method !== 'eth_getLogs'; i += 2) {
    assert.equal(t.calls[i].method, 'eth_getTransactionCount'); assert.equal(t.calls[i + 1].method, 'eth_getBalance');
    assert.equal(t.calls[i].params[1], t.calls[i + 1].params[1]);
  }
  assert.equal(h.snapshot().totals.sent.amount, 0.8);
});

test('近期地址在 first.from - 1 上为零直接结束，随后可继续到创世块', async () => {
  const t = setup({ first: 95000 }), h = t.start(); await until(() => h.state().status === 'done');
  assert.equal(t.calls.length, 4); assert.equal(t.calls[2].params[1], hex(89999));
  h.toGenesis(); await until(() => h.state().status === 'done');
  assert.equal(h.state().frontier, 0); assert.equal(h.state().bound, 0); assert.equal(h.state().segments, 10);
});

test('暂停允许当前请求完成但不得再发下一请求；停止不再继续', async () => {
  const gate = deferred();
  const t = setup({ reply: async (m, p, n) => { if (n === 1) await gate.promise; return m === 'eth_getLogs' ? [] : '0x0'; } });
  const h = t.start(); await until(() => t.calls.length === 1);
  h.pause(); gate.resolve(); await until(() => h.state().status === 'paused');
  for (let i = 0; i < 100; i++) await Promise.resolve();
  assert.equal(t.calls.length, 1); h.resume(); await until(() => h.state().status === 'done');
  const k = t.start(A(3)); k.stop(); for (let i = 0; i < 100; i++) await Promise.resolve();
  assert.equal(k.state().status, 'stopped');
});

test('断点保留累计结果，重开先补扫新增区块再继续旧段，不重复首段', async () => {
  const t = setup(); let h;
  h = t.start(A(1), s => { if (s.segments === 2) h.pause(); });
  await until(() => h.state().status === 'paused'); const before = h.state(), count = t.calls.length;
  t.head(100010); const next = t.start();
  assert.equal(next.state().transfers, before.transfers);
  await until(() => next.state().status === 'done');
  assert.equal(t.calls[count].params[0].fromBlock, hex(100000));
  assert.equal(t.calls[count].params[0].toBlock, hex(100010));
  assert.equal(next.state().segments, 9); assert.equal(next.state().transfers, 9);
});

test('超过五个地址按 LRU 淘汰；同网络地址结果隔离，非法地址不请求', async () => {
  const t = setup({ head: 5 });
  for (let i = 1; i <= 5; i++) { const h = t.start(A(i)); await until(() => h.state().status === 'done'); }
  let h = t.start(A(1)); await until(() => h.state().status === 'done'); const n = t.calls.length;
  h = t.start(A(6)); await until(() => h.state().status === 'done');
  h = t.start(A(1)); await until(() => h.state().status === 'done'); assert.equal(t.calls.length, n + 2);
  h = t.start(A(2)); await until(() => h.state().status === 'done'); assert.equal(t.calls.length, n + 4);
  assert.throws(() => t.start('0x123')); assert.throws(() => t.start(A(0)));
});

test('限流指数退避、间隔翻倍，连续二十次成功后减半，五次退避仍失败可恢复', async () => {
  let failures = 0;
  const t = setup({ head: 299999, first: 0, reply: (m, p) => {
    if (failures++ < 2) throw busy(); return m === 'eth_getLogs' ? [] : '0x1';
  } }), h = t.start(); await until(() => h.state().status === 'done');
  assert.ok(t.waits.includes(2000)); assert.ok(t.waits.includes(4000)); assert.ok(t.waits.includes(1600));
  assert.equal(h.state().gapMs, 400);
  let fail = true;
  const u = setup({ reply: m => { if (fail) throw busy(); return m === 'eth_getLogs' ? [] : '0x0'; } }), k = u.start();
  await until(() => k.state().status === 'error');
  assert.equal(u.calls.length, 6); assert.deepEqual(u.waits.filter(ms => ms >= 2000), [2000, 4000, 8000, 16000, 30000]);
  assert.equal(k.state().gapMs, 2000);
  assert.match(k.state().error.message, /RPC 繁忙/); fail = false; k.resume(); await until(() => k.state().status === 'done');
});

test('RPC 本批超过 5 MB 或 60 秒后停在段末，确认只放行下一批', async () => {
  for (const [options, segments] of [[{ bytes: 900000 }, 3], [{ duration: 16000 }, 2]]) {
    const t = setup({ ...options, first: 0 }), h = t.start();
    await until(() => h.state().status === 'confirm');
    assert.equal(h.state().segments, segments);
    const n = t.calls.length; h.pause(); h.resume();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(t.calls.length, n); assert.equal(h.state().status, 'confirm');
    h.confirm(); await until(() => h.state().status === 'confirm');
    assert.equal(h.state().segments, segments * 2);
    assert.equal(t.calls.length, n + segments * 2); h.stop();
  }
});

test('RPC 按共享累计器的 5 万笔上限结束，重开只补扫新增区块', async () => {
  const addr = A(1), acc = createAccumulator(addr);
  acc.add(Array.from({ length: 49998 }, (_, idx) => ({
    id: `index:${idx}`, hash: '0x123', from: addr, to: A(2), block: 110000, idx: 49998 - idx, amountRaw: 1n,
  })));
  const t = setup({ reply: (method, params) => {
    if (method !== 'eth_getLogs') return '0x1';
    const to = Number(params[0].toBlock);
    return to === 89999 ? [log(to - 1), log(to)] : [log(to)];
  } }), h = t.scanner.start(addr, { accumulator: acc });
  await until(() => h.state().status === 'done');
  assert.equal(h.state().limited, true); assert.equal(acc.stats().count, 50000);
  assert.equal(h.snapshot().range.fromBlock, 89999);
  assert.equal(t.calls.filter(c => c.method === 'eth_getLogs').length, 4);
  const n = t.calls.length; h.toGenesis(); h.confirm();
  await new Promise(resolve => setImmediate(resolve)); assert.equal(t.calls.length, n);
  t.head(100009); assert.equal(t.start(), h);
  await until(() => h.state().status === 'done' && h.state().head === 100009);
  assert.equal(h.state().limited, true); assert.equal(acc.stats().count, 50001);
  assert.equal(t.calls.length, n + 2);
  assert.ok(t.calls.slice(n).every(c => Number(c.params[0].fromBlock) === 100000));
});

for (const problem of [Object.assign(new Error('过大'), { code: -32012 }), new Error('请求超时')]) test(`${problem.message} 二分两层，不丢失结果`, async () => {
  const t = setup({ head: 7, reply: (m, [f]) => {
    if (m !== 'eth_getLogs') return '0x0';
    if (Number(f.toBlock) - Number(f.fromBlock) > 1) throw problem;
    return [log(Number(f.toBlock))];
  } }), h = t.start(); await until(() => h.state().status === 'done');
  assert.equal(h.state().transfers, 4); assert.equal(t.calls.length, 14);
});

test('展开共用队列，在当前扫描请求完成后插队，整段展开结束才恢复扫描', async () => {
  const gate = deferred(), order = [];
  const t = setup({ reply: async (m, p, n) => { order.push('scan'); if (n === 1) await gate.promise; return m === 'eth_getLogs' ? [] : '0x0'; } });
  const h = t.start(); await until(() => t.calls.length === 1);
  const history = createHistory({ net: NETS.mainnet, queue: t.scanner.queue, sleep: async () => {}, rpc: async () => { order.push('expand'); return []; } });
  const expanded = history.fetchSegment(A(2), 0, 9); gate.resolve(); await expanded;
  await until(() => h.state().status === 'done');
  assert.deepEqual(order.slice(0, 4), ['scan', 'expand', 'expand', 'scan']);
});

test('等待限速时暂停也不能发请求；展开可继续，恢复后只继续当前请求', async () => {
  const gate = deferred(), waits = []; let count = 0;
  const scanner = scanning.createScanner({ getHead: () => 9, sleep: async ms => { waits.push(ms); if (waits.length === 1) await gate.promise; },
    rpc: async (url, method) => { count++; return method === 'eth_getLogs' ? [] : '0x0'; } });
  const h = scanner.start(A(1)); await until(() => waits.length === 1);
  h.pause(); gate.resolve(); for (let i = 0; i < 100; i++) await Promise.resolve();
  assert.equal(count, 1);
  let expanded = false; await scanner.runExclusive(() => { expanded = true; }); assert.equal(expanded, true);
  h.resume(); await until(() => h.state().status === 'done'); assert.equal(count, 2);
});

test('停止后正在进行的失败请求不能把 stopped 改成 error', async () => {
  const gate = deferred();
  const t = setup({ reply: async () => { await gate.promise; throw new Error('断网'); } });
  const h = t.start(); await until(() => t.calls.length === 1); h.stop(); gate.resolve();
  for (let i = 0; i < 100; i++) await Promise.resolve();
  assert.equal(h.state().status, 'stopped');
});

test('同地址在一段中途重开时先补新高度，再继续被打断的旧请求', async () => {
  const gate = deferred();
  const t = setup({ reply: async (m, p, n) => { if (n === 1) await gate.promise; return m === 'eth_getLogs' ? [log(Number(p[0].toBlock))] : '0x0'; } });
  const h = t.start(); await until(() => t.calls.length === 1); h.pause(); gate.resolve();
  for (let i = 0; i < 100; i++) await Promise.resolve();
  t.head(100005); t.start(); await until(() => h.state().status === 'done');
  assert.equal(t.calls[1].params[0].fromBlock, hex(100000));
  assert.equal(t.calls[1].params[0].toBlock, hex(100005));
  assert.equal(h.state().transfers, 2);
  assert.equal(t.progress.find(s => s.segments === 1 && s.frontier == null).fromTime, null);
});

test('重开等待确认的地址也先补新块，补完继续等待确认', async () => {
  const t = setup({ head: 999999, first: 0, bytes: 1000000 }), h = t.start();
  await until(() => h.state().status === 'confirm'); const n = t.calls.length;
  t.head(1000009); t.start();
  await until(() => t.calls.length === n + 2);
  assert.equal(t.calls[n].params[0].fromBlock, hex(1000000));
  await until(() => h.state().status === 'confirm'); h.stop();
});

test('未知高度走计量 RPC，空段日期按网络出块时间估算，普通错误恢复', async () => {
  let fail = true;
  const t = setup({ head: null, reply: m => {
    if (m === 'eth_blockNumber') return '0x9';
    if (fail) { fail = false; throw new Error('断网'); } return [];
  } }), h = t.start(); await until(() => h.state().status === 'error');
  h.resume(); await until(() => h.state().status === 'done');
  assert.equal(h.state().requests, 4); assert.equal(h.state().toTime - h.state().fromTime, 9 * 500);
});

test('二分覆盖首次活动段边界、非整段头部，主网高度探测仍为对数请求数', async () => {
  for (const [head, first, bound] of [[100000, 90000, 90000], [100000, 89999, 80000], [31660000, 21076890, 21070000]]) {
    const t = setup({ head, first }), h = t.start();
    await until(() => head > 1000000 ? h.state().bound != null : h.state().status === 'done');
    assert.equal(h.state().bound, bound);
    assert.ok(t.calls.filter(c => c.method !== 'eth_getLogs').length <= 26);
    if (head > 1000000) h.stop(); else assert.equal(h.state().frontier, bound);
  }
});


test('等待间隔中重开同地址，新高度补扫优先于已经排队的旧请求', async () => {
  const gate = deferred(), calls = []; let head = 99999, waits = 0;
  const scanner = scanning.createScanner({ getHead: () => head, sleep: async () => { if (++waits === 1) await gate.promise; },
    rpc: async (url, method, params) => { calls.push({ method, params }); return method === 'eth_getLogs' ? [] : '0x0'; } });
  const h = scanner.start(A(1)); await until(() => waits === 1);
  h.pause(); head = 100005; scanner.start(A(1)); gate.resolve();
  await until(() => h.state().status === 'done');
  assert.equal(calls[1].params[0].fromBlock, hex(100000));
});

test('补扫普通错误恢复后仍补齐新块，失败段不重复计数', async () => {
  let fail = false;
  const t = setup({ head: 9, reply: (m, p) => {
    if (fail) { fail = false; throw new Error('断网'); } return m === 'eth_getLogs' ? [log(Number(p[0].toBlock))] : '0x0';
  } }), h = t.start(); await until(() => h.state().status === 'done');
  fail = true; t.head(19); t.start(); await until(() => h.state().status === 'error');
  h.resume(); await until(() => h.state().status === 'done');
  assert.equal(h.state().head, 19); assert.equal(h.state().transfers, 2);
});

test('扫描等待请求间隔时展开也能立即插队，不必等到扫描发出下一请求', async () => {
  const gate = deferred(), order = []; let waits = 0;
  const scanner = scanning.createScanner({ getHead: () => 9, sleep: async () => { if (++waits === 1) await gate.promise; },
    rpc: async () => { order.push('scan'); return []; } });
  const h = scanner.start(A(1)); await until(() => waits === 1);
  let expanded = false;
  scanner.runExclusive(() => { order.push('expand'); expanded = true; });
  await until(() => expanded); assert.deepEqual(order, ['scan', 'expand']);
  gate.resolve(); await until(() => h.state().status === 'done');
});

test('扫过空段时日期仍随前沿推进，以日志时间为锚点估算扫描边界', async () => {
  const t = setup({ reply: (m, p) => {
    if (m === 'eth_getLogs') return Number(p[0].toBlock) === 99999 ? [log(99999)] : [];
    return Number(p[1]) >= 50001 ? '0x1' : '0x0';
  } }), h = t.start(); await until(() => h.state().status === 'done');
  const s = h.state(); assert.equal(s.frontier, 50000);
  assert.equal(s.fromTime, (1700000000 + 99999) * 1000 - (99999 - 50000) * 500);
  assert.equal(h.snapshot().range.fromTime, (1700000000 + 99999) * 1000);
});


test('扫描边界日期可注入实测出块间隔，日志日期保留真实值', async () => {
  const scanner = scanning.createScanner({ getHead: () => 9, getBlockSeconds: () => 0.8, sleep: async () => {},
    rpc: async () => [log(9)] });
  const h = scanner.start(A(1)); await until(() => h.state().status === 'done');
  assert.equal(h.state().toTime - h.state().fromTime, 9 * 800);
  assert.equal(h.snapshot().range.fromTime, (1700000000 + 9) * 1000);
});

test('剩余下载估算使用所有已扫段的平均字节数，排除二分探测字节', async () => {
  let n = 0;
  const scanner = scanning.createScanner({ getHead: () => 99999, sleep: async () => {},
    rpc: async (url, method, params, onBytes) => {
      if (method !== 'eth_getLogs') { onBytes(10000); return '0x1'; }
      onBytes(++n <= 2 ? 100 : 300); return [];
    } });
  let h;
  h = scanner.start(A(1), { onProgress: s => { if (s.segments === 2) h.pause(); } });
  await until(() => h.state().status === 'paused');
  assert.equal(h.state().estimatedBytes, 8 * 400); h.stop();
});

test('只重开面板也刷新扫描 LRU，但不能解除手动暂停或错误', async () => {
  const t = setup({ head: 9 });
  const a = t.start(A(1)); await until(() => a.state().status === 'done');
  a.toGenesis(); a.pause();
  for (let i = 2; i <= 5; i++) { const h = t.start(A(i)); await until(() => h.state().status === 'done'); }
  const n = t.calls.length;
  const same = t.scanner.start(A(1), { resume: false });
  assert.equal(same, a); assert.equal(same.state().status, 'paused');
  for (let i = 0; i < 100; i++) await Promise.resolve();
  assert.equal(t.calls.length, n);
  const f = t.start(A(6)); await until(() => f.state().status === 'done');
  assert.equal(a.state().status, 'paused');
  assert.equal(t.scanner.start(A(1), { resume: false }), a); a.stop();
});

test('切换地址不把错误状态转换成自动暂停，也不能静默重试', async () => {
  const t = setup({ head: 9, reply: (method, params, n) => { if (n === 1) throw new Error('断网'); return []; } });
  const a = t.start(A(1)); await until(() => a.state().status === 'error');
  const b = t.start(A(2)); await until(() => b.state().status === 'done');
  assert.equal(a.state().status, 'error');
  t.scanner.start(A(1), { resume: false }); assert.equal(a.state().status, 'error'); a.stop();
});

test('比赛 feed 初始高度为零时先取主网高度，不能把零当成已知链头', async () => {
  const calls = [];
  const scanner = scanning.createScanner({ getHead: () => 0, sleep: async () => {}, rpc: async (url, method, params) => {
    calls.push({ method, params }); return method === 'eth_blockNumber' ? '0x4e20' : method === 'eth_getLogs' ? [] : '0x0';
  } });
  const h = scanner.start(A(1)); await until(() => h.state().status === 'done');
  assert.equal(h.state().head, 20000);
  assert.equal(calls[0].method, 'eth_blockNumber'); assert.equal(calls[1].params[0].toBlock, '0x4e20');
});

test('临时错误判定：限流、内部错误、5xx、网络中断可重试；区间过大不重试；超时只对状态探测重试', () => {
  const { retryable } = scanning;
  assert.equal(retryable({ code: -32005 }, 'eth_getLogs'), true);
  assert.equal(retryable({ code: -32603, message: 'internal error' }, 'eth_getBalance'), true);
  assert.equal(retryable({ code: -32014, message: 'internal error' }, 'eth_getTransactionCount'), true);
  assert.equal(retryable(new Error('HTTP 502'), 'eth_getLogs'), true);
  assert.equal(retryable(new TypeError('Failed to fetch'), 'eth_getLogs'), true);
  assert.equal(retryable({ code: -32012, message: 'requested range too large' }, 'eth_getLogs'), false);
  assert.equal(retryable(new Error('请求超时（8000ms）'), 'eth_getLogs'), false);
  assert.equal(retryable(new Error('请求超时（8000ms）'), 'eth_getBalance'), true);
});

test('续扫包含起始边界并定位首次活动；系统日志按18位换算，追加去重', async () => {
  const calls = [];
  const scanner = scanning.createScanner({ getHead: () => 99999, sleep: async () => {}, rpc: async (url, method, params) => {
    calls.push({ method, params });
    if (method !== 'eth_getLogs') return Number(params[1]) >= 25001 ? '0x1' : '0x0';
    return [{ ...log(Number(params[0].toBlock)), data: '0x' + (1000000999999999999n).toString(16) }];
  } });
  const h = scanner.start(A(1), { startFrom: 50000 }); await until(() => h.state().status === 'done');
  assert.equal(calls[0].method, 'eth_getLogs'); assert.equal(h.state().bound, 20000);
  const logs = calls.filter(c => c.method === 'eth_getLogs'); assert.ok(logs.every(c => Number(c.params[0].toBlock) <= 50000));
  assert.ok(logs.every(c => c.params[0].address === '0x' + 'f'.repeat(39) + 'e'));
  assert.equal(h.snapshot().totals.sent.amount, 4);
  const event = { id: 'live:1', hash: 'live', idx: 0, from: A(1), to: A(2), block: 100001, amountRaw: 1000000n };
  h.append([event]); h.append([event]); assert.equal(h.snapshot().totals.sent.amount, 5);
});
