import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { bus } from '../src/bus.js';
import { createMintRules } from '../src/venue/mint/rules.js';
import { createBridgeRules } from '../src/venue/bridge/rules.js';

// 在 Node 测试中跳过只由浏览器加载的样式。
register('data:text/javascript,' + encodeURIComponent(`
  export function load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    return next(url, context);
  }
`));
const { defineVenue } = await import('../src/venue/define.js');

function mockDocument(t) {
  const makeNode = () => {
    const children = [];
    return { children, dataset: {}, append: (...nodes) => children.push(...nodes), querySelector: () => children[0], remove() {} };
  };
  globalThis.addEventListener = () => {};
  globalThis.document = {
    createElement: makeNode, body: { append() {}, classList: { add() {}, remove() {} } },
  };
  t.after(() => { delete globalThis.document; delete globalThis.addEventListener; });
}

test('挂起时取消回填，重进重试，释放后退订', async t => {
  mockDocument(t);
  let finish, signal, visits = 0;
  const read = new Promise(resolve => { finish = resolve; });
  const input = [], output = [];
  const venue = await defineVenue({
    id: 'sample',
    load: async () => ({ createInterior: () => ({ apply: actions => output.push(...actions), dispose() {} }) }),
    backfill: (_, _retained, options) => {
      signal = options.signal;
      return ++visits === 1 ? new Promise(resolve => signal.addEventListener('abort', () => resolve(read)))
        : Promise.resolve({ events: [{ kind: 'adapted' }] });
    },
    rules: {
      initialState: 0,
      reduce(state, { events }) {
        input.push(...events);
        return { state: state + events.length, actions: events.map(({ kind }, i) => ({
          type: kind, ref: { tx: '0x' + 'a'.repeat(64), logIndex: i }, reason: '映射',
        })) };
      },
    },
  })();
  const ctx = { engine: {}, go() {} };
  const emit = kind => bus.emit('city:events', { raw: [{ kind }], compound: [] });
  venue.mount(ctx);
  emit('active');
  await new Promise(resolve => setImmediate(resolve));
  venue.suspend();
  assert.equal(signal.aborted, true);
  emit('background');
  finish({ events: [{ kind: 'cancelled' }] });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(input.map(({ kind }) => kind), ['active', 'background']);
  assert.deepEqual(output.map(({ animate }) => animate), [undefined, false]);
  venue.resume(ctx);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(venue.stats().state, 3);
  assert.equal(output.at(-1).animate, false);
  emit('returned');
  venue.dispose();
  emit('disposed');
  assert.equal(venue.stats().state, 4);
});

test('造币厂和跨链桥晚进场先规约留存，回填与实时重叠按 ref 去重', async t => {
  mockDocument(t);
  const now = new Date('2026-12-05T10:20:00Z').valueOf();
  t.mock.method(Date, 'now', () => now);
  const hash = '0x' + 'b'.repeat(64);
  const send = (...compound) => bus.emit('city:events', { raw: [], compound });
  const base = { hash, idx: 1, block: 42, blockTime: now - 60_000, payload: { amountRaw: 100_000_000n } };
  const mint = { ...base, kind: 'mint', payload: { ...base.payload, symbol: 'USDC' } };
  const reason = { kind: 'supply.reason', block: 42, ref: { tx: hash, logIndex: 1 }, reason: 'cctp-in' };
  const bridge = { ...base, kind: 'bridge', idx: 2, payload: { ...base.payload, direction: 'in', protocol: 'cctp' } };
  send(mint, reason, bridge);
  for (const [rules, kinds, event, getCount, replayed] of [
    [createMintRules(), ['mint', 'burn', 'supply.reason'], mint, state => state.totals.USDC.mintCount, 2],
    [createBridgeRules(), ['bridge'], bridge, state => state.totals.trips, 1],
  ]) {
    const output = [];
    const venue = await defineVenue({
      id: event.kind,
      load: async () => ({ createInterior: () => ({
        apply: (actions, _state, { active }) => output.push(...actions.map(action => ({ action, active }))),
        dispose() {},
      }) }),
      history: { kinds, minutes: 60 },
      rules,
      backfill: () => {
        assert.equal(getCount(venue.stats().state), 1);
        return { events: [{ ...event, backfilled: true }] };
      },
    })();
    venue.mount({ engine: {}, go() {} });
    assert.equal(getCount(venue.stats().state), 1);
    assert.equal(venue.stats().replayed, replayed);
    if (event.kind === 'mint') assert.equal(venue.stats().state.recentActions[0].supplyReason, 'cctp-in');
    assert.deepEqual(output.map(({ action, active }) => [action.animate, active]), [[false, false]]);
    send(event);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(venue.stats().backfill.status, 'ready');
    assert.equal(getCount(venue.stats().state), 1);
    assert.equal(output.length, 1);
    venue.dispose();
  }
});

test('灯塔规则接入 VenueKit 后晚进场回放跨整点 30 条记录，全程不触发动画', async t => {
  mockDocument(t);
  const { createLighthouseRules } = await import('../src/venue/lighthouse/rules.js');
  const start = Date.parse('2026-12-05T11:00:00Z');
  let now = start - 10 * 60_000;
  t.mock.method(Date, 'now', () => now);
  const times = [];
  for (let i = 0; i < 30; i++) {
    times.push(now);
    bus.emit('city:events', { raw: [], compound: [{
      kind: 'whale', block: i, seenAt: now, idx: 0, hash: '0x' + i.toString(16).padStart(64, '0'),
      payload: { from: '0x' + 'a'.repeat(40), to: '0x' + 'b'.repeat(40), tier: 'blue', amountUsd: 200_000 },
    }] });
    now += 40_000;
  }
  const applied = [];
  const venue = await defineVenue({
    id: 'lighthouse',
    load: async () => ({ createInterior: () => ({ apply: actions => applied.push(...actions), dispose() {} }) }),
    history: { kinds: ['whale'], minutes: 20 },
    rules: createLighthouseRules(),
  })();
  venue.mount({ engine: {}, go() {} });
  const { state, replayed } = venue.stats();
  assert.equal(replayed, 30);
  assert.deepEqual(state.recentActions.map(a => a.at), times);
  assert.equal(state.totals.blue, 15);
  assert.equal(applied.length, 30);
  assert.ok(applied.every(action => action.animate === false));
  venue.dispose();
});

test('VenueKit 从城市总线复用链头，挂起和销毁时终止专属查询', async t => {
  mockDocument(t);
  const { NETS } = await import('../src/config.js');
  const { createCityBus } = await import('../src/city/bus.js');
  globalThis.location = { search: '' };
  t.after(() => { delete globalThis.location; });
  const city = createCityBus(NETS.mainnet, {
    rpc: async (_, method) => method === 'eth_blockNumber' ? '0x64' : [],
    bucket: { acquire: async () => {} }, emit() {},
  });
  await city.poll();
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (_, { body, signal }) => {
    requests.push({ ...JSON.parse(body), signal });
    return new Response(JSON.stringify({ result: [{ kind: 'private' }] }));
  });
  const applied = [];
  const venue = await defineVenue({
    id: 'sample', load: async () => ({ createInterior: () => ({ dispose() {} }) }),
    liveQuery: { filters: [{ topics: ['private'] }], intervalMs: 60_000, parse: log => log },
    mapSample: { filters: [{ topics: ['private'] }], everyMs: 120_000, blocks: 20 },
    rules: { initialState: 0, reduce(state, { events }) {
      applied.push(...events);
      return { state: state + events.length, actions: [] };
    } },
  })();
  assert.equal(venue.mapSample.everyMs, 120_000);
  assert.deepEqual(requests, []);
  const ctx = { engine: {}, go() {} };
  venue.mount(ctx);
  t.after(() => { if (venue.stats().liveQuery) venue.dispose(); });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(applied, [{ kind: 'private' }]);
  assert.deepEqual(requests.map(({ method }) => method), ['eth_getLogs']);
  assert.equal(requests[0].params[0].toBlock, '0x64');
  venue.suspend();
  assert.equal(venue.stats().liveQuery.running, false);
  assert.equal(requests[0].signal.aborted, true);
  venue.resume(ctx);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.length, 1);
  venue.dispose();
  assert.equal(venue.stats().liveQuery, undefined);
});

test('场所释放后重进仍保留本周期的实时计数并只补空档', async t => {
  mockDocument(t);
  const { setCityQueryState } = await import('../src/city/query-state.js');
  const now = Date.UTC(2026, 11, 7, 10, 20);
  t.mock.method(Date, 'now', () => now);
  const event = index => ({ ref: { tx: '0x' + 'a'.repeat(64), logIndex: index } });
  const ranges = [];
  const venue = await defineVenue({
    id: 'period-retention',
    load: async () => ({ createInterior: () => ({ dispose() {} }) }),
    period: { lengthMs: 1_800_000 },
    rules: {
      initialState: new Set(),
      reduce(state, { events }) { return { state: new Set([...state, ...events.map(({ ref }) => ref.logIndex)]), actions: [] }; },
    },
    backfill: (_, _retained, range) => {
      ranges.push(range.fromBlock);
      return { events: [event(1), event(ranges.length === 1 ? 1 : 3)], head: range.head,
        coveredFromBlock: range.fromBlock ?? 90, blockSeconds: .55 };
    },
  })();
  const ctx = { engine: {}, go() {} };
  const wait = () => new Promise(resolve => setImmediate(resolve));
  setCityQueryState('mainnet', { head: 100, blockSeconds: .55 });
  venue.mount(ctx);
  await wait();
  bus.emit('city:events', { raw: [event(2)], compound: [], ranges: { primary: { from: 101, to: 110 } } });
  assert.deepEqual([...venue.stats().state], [1, 2]);
  venue.suspend();
  venue.dispose();
  setCityQueryState('mainnet', { head: 115, blockSeconds: .55 });
  venue.mount(ctx);
  assert.deepEqual([...venue.stats().state], [1, 2]);
  await wait();
  assert.deepEqual(ranges, [undefined, 111]);
  assert.deepEqual([...venue.stats().state], [1, 2, 3]);
  venue.dispose();
});

test('场所回填失败后按 5、15、30 秒重试，离场取消等待', async t => {
  mockDocument(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  let attempts = 0;
  const venue = await defineVenue({
    id: 'retry-test',
    load: async () => ({ createInterior: () => ({ dispose() {} }) }),
    rules: { initialState: 0, reduce: state => ({ state, actions: [] }) },
    backfill() { attempts++; throw new Error('离线'); },
  })();
  const ctx = { engine: {}, go() {} };
  const flush = () => new Promise(resolve => setImmediate(resolve));
  venue.mount(ctx);
  await flush();
  for (const [index, delay] of [5, 15, 30].entries()) {
    assert.equal(venue.stats().backfill.retrySeconds, delay);
    t.mock.timers.tick(delay * 1000 - 1);
    assert.equal(attempts, index + 1);
    t.mock.timers.tick(1);
    await flush();
    assert.equal(attempts, index + 2);
  }
  assert.equal(venue.stats().backfill.status, 'error');
  assert.equal(venue.stats().backfill.retrySeconds, undefined);
  venue.suspend();
  venue.resume(ctx);
  await flush();
  assert.equal(attempts, 5);
  venue.suspend();
  t.mock.timers.tick(50_000);
  await flush();
  assert.equal(attempts, 5);
  venue.dispose();
});

test('跨整点的港口快照将较早记录放入流水，本时段仍只统计新事件', async t => {
  const { venue, overlay, applied, start, events, wait } = await mountDockFeed(t, true);
  await wait();
  assert.equal(venue.stats().state.add, 1);
  assert.deepEqual(applied.map(({ at }) => at), [events[1].at]);
  assert.ok(applied.every(action => action.animate === false));
  assert.equal(venue.stats().period.start, start);
  assert.equal(overlay.querySelector('.venue-feed-previous-label')?.textContent, '上一时段');
  assert.equal(overlay.querySelector('.venue-feed-previous')?.dataset.action, events[0].ref.tx + ':0');
});

test('停留在港口换时段时保留流水，随后新记录显示在分隔线前', async t => {
  const { venue, overlay, start, events, clock, send } = await mountDockFeed(t);
  clock(start - 1000);
  send(events[0]);
  assert.equal(venue.stats().state.add, 1);

  clock(start + 1000);
  venue.tick();
  assert.equal(venue.stats().state.add, 0);
  assert.equal(venue.stats().history.at(-1).data.add, 1);
  assert.equal(overlay.querySelector('.venue-feed-previous')?.dataset.action, events[0].ref.tx + ':0');
  send(events[1]);
  assert.equal(venue.stats().state.add, 1);
  const list = overlay.querySelector('ol');
  assert.deepEqual(list.children.map(row => row.dataset.action), [events[1].ref.tx + ':0', undefined, events[0].ref.tx + ':0']);
});

async function mountDockFeed(t, snapshot = false) {
  const { find, installDom } = await import('./helpers/dom.mjs');
  const { NETS } = await import('../src/config.js');
  const { setLang } = await import('../src/i18n.js');
  const { dockInitial, dockSummary, reduceDock } = await import('../src/venue/dock/rules.js');
  await import('../src/venue/dock/copy.js');
  const { dockHud } = await import('../src/venue/dock/hud.js');
  const { setCityQueryState } = await import('../src/city/query-state.js');
  const start = Date.UTC(2026, 11, 14, 23);
  let now = start + (snapshot ? 60_000 : -60_000);
  t.mock.method(Date, 'now', () => now);
  installDom();
  setLang('zh');
  globalThis.addEventListener = () => {};
  const create = document.createElement;
  document.createElement = tag => {
    const el = create(tag);
    Object.defineProperties(el, {
      firstElementChild: { get: () => el.children[0] },
      lastElementChild: { get: () => el.children.at(-1) },
    });
    el.querySelector = selector => find(el, child => child !== el && (selector.startsWith('.')
      ? child.className === selector.slice(1) : child.tagName === selector));
    el.after = next => el.parentNode.children.splice(el.parentNode.children.indexOf(el) + 1, 0, next);
    el.remove = () => { if (el.parentNode) el.parentNode.children = el.parentNode.children.filter(child => child !== el); };
    return el;
  };
  const end = 100;
  setCityQueryState(NETS.mainnet.key, { head: end, blockSeconds: .55 });
  const events = [start - 30_000, start + 100].map((at, i) => ({
    type: 'add', version: 'v3', block: end - 1 + i, at,
    ref: { tx: '0x' + String(i + 1).repeat(64), logIndex: 0 }, pool: '0x' + 'a'.repeat(40),
    liquidityDelta: 5n, amount0: 10n, amount1: 12n,
  }));
  if (snapshot) t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    version: 1, net: NETS.mainnet.key, scope: 'dock', generatedAt: now, events,
    coverage: { fromBlock: 1, toBlock: end, fromMs: now - 120_000, toMs: now, minutes: 2 },
  }, (_, value) => typeof value === 'bigint' ? String(value) : value)));
  const applied = [];
  const venue = await defineVenue({
    id: 'dock', snapshot, load: async () => ({ createInterior: () => ({
      apply(actions) { applied.push(...actions); }, dispose() {},
    }) }),
    period: { lengthMs: 3_600_000, snapshot: (_, state) => dockSummary(state) },
    rules: { initialState: dockInitial, reduce: reduceDock }, hud: dockHud,
  })();
  venue.mount({ engine: {}, go() {} });
  t.after(() => {
    venue.dispose();
    for (const key of ['document', 'addEventListener', 'location', 'history', 'matchMedia']) delete globalThis[key];
    setCityQueryState(NETS.mainnet.key, undefined);
  });
  return {
    venue, overlay: document.body.children.at(-1), applied, start, events,
    clock: value => { now = value; },
    send: (...raw) => bus.emit('city:events', { raw, compound: [] }),
    wait: () => new Promise(resolve => setImmediate(resolve)),
  };
}
