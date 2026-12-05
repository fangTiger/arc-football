import test from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/bus.js';

const HOUR = 3_600_000;
const emit = compound => bus.emit('city:events', { raw: [{ kind: 'usdc.transfer' }], compound });

test('复合事件环满后丢弃最早收到的事件，返回按区块和日志序号排序的浅拷贝', () => {
  const events = Array.from({ length: 3002 }, (_, idx) => ({ kind: 'whale', block: 3003 - idx, idx, payload: {} }));
  let duringBroadcast;
  const unsubscribe = bus.on('city:events', () => { duringBroadcast = bus.history?.(); });
  emit(events);
  unsubscribe();
  const history = bus.history();
  assert.equal(duringBroadcast.length, 3000);
  assert.equal(history.length, 3000);
  assert.deepEqual(history.map(event => event.block), events.slice(2).map(event => event.block).reverse());
  assert.notEqual(history[0], events.at(-1));
  assert.equal(history[0].payload, events.at(-1).payload);
  history[0].block = 0;
  assert.equal(bus.history()[0].block, 2);
});

test('按绝对时间与 kinds 过滤，满六十分钟即过期', t => {
  const start = Date.now() + HOUR;
  let time = start;
  t.mock.method(Date, 'now', () => time);
  emit([{ kind: 'whale', block: 30 }]);
  time += 15_000;
  emit([
    { kind: 'mint', block: 31, idx: 2 },
    { kind: 'supply.reason', block: 31, ref: { logIndex: 3 } },
    { kind: 'mint', block: 31, idx: 1 },
    { kind: 'bridge', block: 31, idx: 0 },
    { kind: 'vault', block: 32 },
    { kind: 'fx.step1', block: 33 },
  ]);
  assert.deepEqual(bus.history({ sinceMs: time }).map(e => e.kind), ['bridge', 'mint', 'mint', 'supply.reason', 'vault']);
  assert.deepEqual(bus.history({ kinds: ['mint'] }).map(e => e.idx), [1, 2]);
  assert.deepEqual(bus.history({ kinds: [] }), []);
  time = start + HOUR;
  assert.equal(bus.history({ kinds: ['whale'] }).length, 0);
  assert.equal(bus.history().length, 5);
});

test('广播和读取留存均不接触持久化 API，新模块实例为空', async t => {
  const storageCalls = [];
  for (const name of ['localStorage', 'indexedDB']) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, get() {
      storageCalls.push(name);
      return {};
    } });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  const { bus: page } = await import('../src/bus.js?history-page');
  page.emit('city:events', { raw: [], compound: [{ kind: 'x402', block: 1 }] });
  assert.equal(page.history().length, 1);
  const { bus: reload } = await import('../src/bus.js?history-reloaded');
  assert.deepEqual(reload.history(), []);
  assert.deepEqual(storageCalls, []);
});
