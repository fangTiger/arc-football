import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NETS, USDC_NATIVE_LOG } from '../src/config.js';
import { createBackfill } from '../src/venue/backfill.js';
import { configureWorkshop, localMidnight } from '../src/venue/workshop/config.js';
import { WORKSHOP_FILTER, WORKSHOP_TOPICS, parseWorkshop } from '../src/venue/workshop/filters.js';
import { reduceWorkshop, workshopSummary } from '../src/venue/workshop/rules.js';
import { createNameReader } from '../src/venue/workshop/names.js';
import { createInterior } from '../src/venue/workshop/scene.js';

const logs = JSON.parse(readFileSync(new URL('./fixtures/workshop/logs.json', import.meta.url)));
const hex = value => '0x' + value.toString(16);
const zero = '0x' + '0'.repeat(64);

test('工坊解析两种初始化、升级、所有权设立与移交，拒绝非法字段', () => {
  const launch = logs[0], upgrade = logs.find(log => log.topics[0] === WORKSHOP_TOPICS.upgrade);
  const owner = logs.find(log => log.topics[0] === WORKSHOP_TOPICS.ownership);
  assert.equal(parseWorkshop(launch).version, 1n);
  const old = { ...launch, topics: [WORKSHOP_TOPICS.init8] };
  assert.equal(parseWorkshop(old).kind, 'workshopLaunch');
  assert.equal(parseWorkshop({ ...old, data: '0x' + (256).toString(16).padStart(64, '0') }), null);
  assert.equal(parseWorkshop(upgrade).implementation, '0x' + upgrade.topics[1].slice(-40));
  assert.equal(parseWorkshop(owner).kind, 'workshopEstablish');
  assert.equal(parseWorkshop({ ...owner, topics: [owner.topics[0], owner.topics[2], zero] }).kind, 'workshopHandover');
  for (const bad of [{ address: USDC_NATIVE_LOG }, { removed: true }, { topics: [zero] },
    { address: { toLowerCase: 5 } }, { data: { toLowerCase: 5 } }, { blockNumber: '3' }, { transactionHash: '0x' }, { data: '0x01' }]) {
    assert.equal(parseWorkshop({ ...launch, ...bad }), null);
  }
});

test('工坊按交易和地址合并，并按本地零点和滚动一小时分别计数', () => {
  const now = +new Date(2026, 11, 9, 0, 12);
  const midnight = localMidnight(now);
  assert.equal(midnight, +new Date(2026, 11, 9, 0, 0));
  const sameTx = logs.filter(log => log.transactionHash === logs[0].transactionHash).map(log => parseWorkshop(log));
  assert.ok(sameTx.length > 1);
  const older = { ...sameTx[0], at: midnight - 1000, ref: { tx: '0x' + 'b'.repeat(64), logIndex: 0 } };
  const first = reduceWorkshop(undefined, { events: [{ ...sameTx[0], at: midnight }, older], now });
  const { state, actions } = reduceWorkshop(first.state, { events: sameTx.map(event => ({ ...event, at: midnight })), now });
  assert.equal(actions.length, 0);
  assert.equal(state.recent.at(-1).contracts.length, sameTx.length);
  const summary = workshopSummary(state, now);
  assert.equal(summary.launches, 1);
  assert.equal(summary.contracts, sameTx.length);
  assert.equal(summary.lastHour, 2);
  assert.equal(summary.lastLaunch, midnight);
  assert.equal(workshopSummary(state, now, { start: midnight, end: now }).launches, 1);
});

test('工坊回填先发布最近一小时，随后串行补读到本地零点', async () => {
  const now = +new Date(2026, 11, 9, 4, 0);
  const head = 1_000_000, calls = [], publications = [];
  let tokens = 0;
  const bucket = { acquire(priority) { assert.equal(priority, 'backfill'); tokens++; } };
  let active = 0;
  const rpc = async (_, method, [arg], _timeout, onBytes, limit) => {
    assert.equal(++active, 1);
    await Promise.resolve();
    active--;
    calls.push({ method, arg, limit });
    onBytes(500);
    if (method === 'eth_getBlockByNumber') return { timestamp: hex(Math.floor((now - (head - Number(arg)) * 500) / 1000)) };
    assert.deepEqual(arg.topics, WORKSHOP_FILTER.topics);
    assert.equal(arg.address, undefined);
    assert.ok(Number(arg.toBlock) - Number(arg.fromBlock) + 1 <= 9000);
    return [];
  };
  const { backfill } = configureWorkshop(NETS.mainnet, { fill: createBackfill({ rpc, bucket: () => bucket }), rpc, bucket });
  const result = await backfill(null, null, {
    head, blockSeconds: .5, now, signal: new AbortController().signal,
    progress: stage => publications.push({ stage, calls: calls.length }),
  });
  assert.equal(publications[0].calls, 1);
  assert.equal(Number(calls[0].arg.fromBlock), head - 7199);
  assert.equal(result.since, localMidnight(now));
  assert.equal(result.truncated, false);
  assert.equal(result.requests, calls.length);
  assert.equal(tokens, calls.length);
  assert.ok(result.requests <= 20 && result.bytes <= 400_000);
});

test('冷进工坊未测出块间隔时仍完成零点回溯', async () => {
  const now = +new Date(2026, 11, 9, 3, 0), head = 1_000_000;
  const bucket = { acquire() {} };
  const rpc = async (_, method, [arg], _timeout, onBytes) => {
    onBytes(200);
    if (method === 'eth_getBlockByNumber') return { timestamp: hex(Math.floor((now - (head - Number(arg)) * 490) / 1000)) };
    return [];
  };
  const { backfill } = configureWorkshop({ key: 'cold', rpc: 'offline' }, { fill: createBackfill({ rpc, bucket: () => bucket }), rpc, bucket });
  const result = await backfill(null, null, { head, blockSeconds: null, now, signal: new AbortController().signal });
  assert.equal(result.stage, 'complete');
  assert.equal(result.since, localMidnight(now));
  assert.ok(result.requests <= 5);
});

test('工坊回填达到请求、字节上限或补读失败时保留已读进度', async () => {
  const now = +new Date(2026, 11, 9, 23, 59), head = 1_000_000;
  for (const [mode, bytes] of [['requests', 500], ['bytes', 200_000], ['error', 500]]) {
    let calls = 0;
    const bucket = { acquire() {} };
    const rpc = async (_, _method, _params, _timeout, onBytes, limit) => {
      ++calls;
      if (mode === 'error' && calls === 2) throw new Error('离线');
      onBytes(Math.min(bytes, limit));
      return [];
    };
    const { backfill } = configureWorkshop({ key: mode, rpc: 'offline' }, { fill: createBackfill({ rpc, bucket: () => bucket }), rpc, bucket });
    const stages = [];
    const result = await backfill(null, null, { head, blockSeconds: .4, now, signal: new AbortController().signal, progress: stage => stages.push(stage) });
    assert.equal(result.truncated, true);
    assert.equal(result.error, mode === 'error' ? '离线' : undefined);
    assert.ok(result.coveredFromBlock <= stages[0].coveredFromBlock);
    assert.equal(result.requests, mode === 'requests' ? 20 : 2);
    assert.equal(result.requests, calls);
    assert.equal(result.bytes, mode === 'bytes' ? 400_000 : mode === 'error' ? 500 : 10_000);
  }
});

test('详情按小写地址合并并缓存 Sourcify 成功和未验证结果', async () => {
  const calls = [];
  const read = createNameReader(async url => {
    calls.push(url);
    return { ok: calls.length === 1, json: async () => ({ metadata: { settings: { compilationTarget: { 'A.sol': '<b>Example</b>' } } } }) };
  });
  const [a, b] = logs.map(log => log.address);
  assert.deepEqual(await Promise.all([read(a), read(a.toUpperCase())]), ['<b>Example</b>', '<b>Example</b>']);
  assert.equal(await read(b), null);
  assert.equal(await read(b), null);
  assert.deepEqual(calls, [a, b].map(address => 'https://sourcify.dev/server/v2/contract/5042/' + address + '?fields=metadata'));
});

function openWorkshopInterior(t) {
  const context = new Proxy({}, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      return target[key] ?? (() => {});
    },
  });
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  });
  t.after(() => {
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else delete globalThis.document;
  });
  return createInterior({ engine: { renderer: { domElement: {} } } });
}

test('工坊离场时释放场景和其中的纹理', t => {
  const interior = openWorkshopInterior(t);
  const textures = new Set();
  interior.scene.traverse(object => {
    if (object.material?.map) textures.add(object.material.map);
  });
  assert.ok(textures.size > 0);
  const released = new Set();
  for (const texture of textures) texture.addEventListener('dispose', () => released.add(texture));
  interior.ambient.dispose();
  interior.dispose();
  assert.equal(interior.scene.children.length, 0);
  assert.deepEqual(released, textures);
});

test('工坊装配员在台前操作并绕开工作台移向上线架', t => {
  const interior = openWorkshopInterior(t);
  t.after(() => { interior.ambient.dispose(); interior.dispose(); });
  interior.resume();
  interior.apply([{ kind: 'workshopLaunch', ref: { tx: '装配夹具' } }], { rack: [] }, { active: true });
  const worker = interior.scene.children.find(node => node.isGroup && node.scale.x === 1.27);
  assert.ok(worker);
  for (let frame = 0; frame < 63; frame++) {
    interior.update(.1);
    assert.equal(worker.visible, true);
    const { x, z } = worker.position;
    assert.ok(Math.abs(x + 1.9) >= 2.65 || Math.abs(z - 1.3) >= 1.49,
      '装配员与工作台之间须留出人物的站立空间');
  }
  assert.ok(worker.position.x > 1 && worker.position.z < -1, '装配员沿过道移向上线架');
});
