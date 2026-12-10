import assert from 'node:assert/strict';
import { noHits } from './helpers/same.mjs';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Vector3 } from 'three';
import { NETS, USDC_NATIVE_LOG } from '../src/config.js';
import { createBackfill } from '../src/venue/backfill.js';
import { configureWorkshop, localMidnight } from '../src/venue/workshop/config.js';
import { WORKSHOP_FILTER, WORKSHOP_TOPICS, parseWorkshop } from '../src/venue/workshop/filters.js';
import { reduceWorkshop, workshopSummary } from '../src/venue/workshop/rules.js';
import { createNameReader } from '../src/venue/workshop/names.js';
import { createInterior } from '../src/venue/workshop/scene.js';
import { createWorker } from '../src/venue/scene-kit.js';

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
  const resources = new Set();
  interior.scene.traverse(object => {
    if (object.material?.map) resources.add(object.material.map);
    if (object.isInstancedMesh) {
      resources.add(object);
      resources.add(object.geometry);
      resources.add(object.material);
    }
  });
  assert.ok(resources.size > 0);
  const released = new Set();
  for (const resource of resources) resource.addEventListener('dispose', () => released.add(resource));
  interior.ambient.dispose();
  interior.dispose();
  assert.equal(interior.scene.children.length, 0);
  assert.deepEqual(released, resources);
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

test('工坊背景工位滚动抽象屏幕，只对正在装配的上线作出反应，且不可拾取', t => {
  const interior = openWorkshopInterior(t);
  t.after(() => { interior.ambient.dispose(); interior.dispose(); });
  const desks = interior.scene.getObjectByName('workshop-dev-desks');
  assert.ok(desks, '工坊应有独立的背景工位陈设');
  const screen = desks.getObjectByName('workshop-launch-screen');
  const { color, map } = screen.material;
  const idleColor = color.clone();
  const offset = map.offset.y;
  const idle = { rack: [] };
  const launch = { kind: 'workshopLaunch', ref: { tx: '工位夹具' } };

  interior.resume();
  interior.apply([], { rack: [launch] }, { active: true });
  interior.update(.1);
  assert.notEqual(map.offset.y, offset);
  assert.ok(color.equals(idleColor), '回填中的机器不触发工位闪屏');
  const intersections = [];
  const people = interior.scene.getObjectByName('workshop-desk-workers');
  assert.ok(people.children.length > 0 && people.children.every(object => object.isInstancedMesh && object.count > 0));
  for (const object of desks.children) object.raycast(null, intersections);
  for (const object of people.children) object.raycast(null, intersections);
  noHits(intersections, '工位与人群不应参与射线拾取');
  assert.ok(interior.interaction.targets().every(object => !desks.children.includes(object)));

  interior.apply([launch], idle, { active: true });
  for (let frame = 0; frame < 36; frame++) interior.update(.1);
  assert.ok(color.r > idleColor.r, '实时上线通电时轻微提亮一块屏幕');
  interior.suspend();
  assert.ok(color.equals(idleColor), '离场时清除屏幕反应');
});

test('工坊坐姿双脚落地，敲键盘时手掌留在桌面上方', t => {
  const worker = createWorker({ clothing: '#606975', casual: true, lowPoly: true });
  worker.root.scale.setScalar(1.24);
  worker.root.rotation.y = Math.PI / 2;
  const parts = [];
  worker.root.traverse(object => { if (object.isMesh) parts.push(object); });
  t.after(() => {
    for (const resource of new Set(parts.flatMap(({ geometry, material }) => [geometry, material]))) resource.dispose();
  });
  const vertex = new Vector3();
  for (const time of [0, .14, .28, ...Array.from({ length: 43 }, (_, i) => 25.9 + i * .05)]) {
    worker.update(.1, time, 0, { ballYaw: .19 });
    worker.ambientPose('type', time, .1);
    worker.root.updateMatrixWorld(true);
    for (const object of parts) {
      const { min, max } = new Box3().setFromObject(object, true);
      if (object.name === 'boot') assert.ok(Math.abs(min.y + .011) < .015, '鞋底贴近地面');
      if (object.name === 'thigh') assert.ok(Math.abs(min.y - .62) < .015, '大腿贴近坐垫');
      if (['torso', 'shortsWaist', 'thigh'].includes(object.name)) {
        assert.ok(max.z < .31, '坐姿和伸展时身体与椅背留出间距');
      }
      if (['upper', 'fore', 'hand'].includes(object.name)) {
        assert.ok(min.z > -1.20, '整个伸展周期内手臂与显示器留出间距');
      }
      if (object.name === 'hand' && time < 1) {
        assert.ok(min.y >= 1.24 && min.y < 1.38, '手掌贴近键盘并高于桌面');
        assert.ok(min.z < -.58 && max.z > -.78, '手掌伸到键盘深度');
        assert.ok(min.x > -.36 && max.x < .36, '双手向键盘靠拢');
      }
      if (object.name === 'fore') {
        const positions = object.geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          vertex.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
          if (vertex.z < -.50) assert.ok(vertex.y >= 1.24, '伸到桌面上方的前臂不穿桌');
        }
      }
    }
  }
});
