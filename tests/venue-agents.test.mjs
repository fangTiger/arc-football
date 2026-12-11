import assert from 'node:assert/strict';
import test from 'node:test';
import { keccak256, toHex } from 'viem';
import { Box3, MeshBasicMaterial, Vector3 } from 'three';
import { NETS, TRANSFER_TOPIC } from '../src/config.js';
import { decodeReceipt } from '../src/chain/anatomy.js';
import { AGENT_TOPICS, AGENT_REGISTRIES, parseAgent } from '../src/venue/agents/filters.js';
import { agentInitial, agentSummary, reduceAgents } from '../src/venue/agents/rules.js';
import { agentRow, agentReport } from '../src/venue/agents/hud.js';
import { buildAgents } from '../src/venue/agents/exterior.js';
import { createInterior } from '../src/venue/agents/scene.js';
import { bake } from '../src/world/kit.js';
import '../src/venue/agents/copy.js';

test('事务所新右侧大厅在画幅内闭合并保留原档案墙交互', t => {
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      return target[key] ?? (() => {});
    },
  });
  const previous = { document: globalThis.document, matchMedia: globalThis.matchMedia };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => Object.assign(globalThis, previous));
  const interior = createInterior({ engine: { renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, width: 1440 }) } } }, showDetail() {} });
  t.after(() => interior.dispose());
  const { camera, scene, interaction } = interior;
  camera.aspect = 1440 / 900;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);
  const hall = new Box3().setFromObject(scene);
  assert.ok(hall.max.x >= 20 && hall.min.x <= -14 && hall.max.z > camera.position.z,
    '右侧大厅须超出原侧墙，前墙在机位之后闭合');
  const rooms = scene.getObjectByName('右侧公共服务区');
  assert.ok(rooms, '应有集中陈列的公共服务设施');
  const center = new Box3().setFromObject(rooms).getCenter(new Vector3()).project(camera);
  assert.ok(center.x > .2 && center.x < .8 && Math.abs(center.y) < .7, '公共服务区应在默认取景的右侧');
  assert.ok(!interaction.targets().length, '背景设施保持不可点');
  const initial = { ...agentInitial, drawers: [registered(1)] };
  interior.apply([], initial, { active: false });
  const [drawer] = interaction.targets();
  assert.ok(drawer?.isInstancedMesh && interaction.resolve({ object: drawer, instanceId: 0 })?.value === initial.drawers[0]);
  const visibleMeshes = () => {
    let total = 0;
    scene.traverseVisible(object => { if (object.isMesh) total++; });
    return total;
  };
  const emptyQueue = visibleMeshes();
  const actions = Array.from({ length: 8 }, (_, i) => registered(10 + i, at, true));
  interior.apply(actions, { ...initial }, { active: true });
  assert.equal(interior.stats().robots, 8);
  assert.ok(visibleMeshes() - emptyQueue <= 48, '八名真实排队机器人的机身需要合批');
});

test('事务所地图外墙在原地块内提供两层窗光并保留合批预算', t => {
  const previous = globalThis.document;
  t.after(() => { globalThis.document = previous; });
  const context = {
    clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  const { group, anchor } = buildAgents('high');
  const solid = [];
  group.traverse(mesh => { if (mesh.isMesh && !mesh.userData.groundGlow) solid.push(mesh); });
  const bounds = new Box3();
  for (const mesh of solid) bounds.union(new Box3().setFromObject(mesh));
  assert.ok(bounds.min.x >= -26 && bounds.max.x <= 26);
  assert.ok(bounds.min.z >= -21 && bounds.max.z <= 24);
  assert.ok(bounds.max.y >= 52 && bounds.max.y <= 58);
  assert.deepEqual(anchor.toArray(), [0, 28, 3]);
  const lights = solid.filter(mesh => mesh.material.isMeshBasicMaterial && !mesh.material.map);
  assert.ok(lights.some(mesh => {
    const pane = new Box3().setFromObject(mesh);
    return pane.min.y < 3 && pane.max.y > 10 && pane.max.z > 14 && pane.max.x - pane.min.x > 13;
  }), '门厅应有通高的暖色玻璃');
  const archive = group.getObjectByName('档案墙');
  assert.ok(archive?.isInstancedMesh);
  assert.equal(archive.count, 8 * 11);
  const lit = archive.instanceColor.array.filter((value, i) => i % 3 === 1 && value > .15).length;
  assert.ok(lit >= 40 && lit <= 48, '常态约一半档案格亮起');
  assert.ok(solid.some(mesh => mesh.userData.sign));
  bake(group, new MeshBasicMaterial({ vertexColors: true }));
  const draws = [];
  group.traverse(mesh => { if (mesh.isMesh) draws.push(mesh); });
  assert.ok(draws.length <= 8, '六次楼体、招牌与光池绘制，加两批装饰实例');
});

const word = n => '0x' + BigInt(n).toString(16).padStart(64, '0');
const at = Date.UTC(2026, 11, 9, 12, 10);
const owner = '0x' + '12'.repeat(20);
const ownerTopic = '0x' + owner.slice(2).padStart(64, '0');
const payload = '<img src=x onerror=alert(1)>';
const log = (topic, { registry = 'identity', id = 7, index = 0, time = at, topics = [word(id), ownerTopic], data = toHex(payload) } = {}) => ({
  address: AGENT_REGISTRIES[registry], topics: [topic, ...topics], data, transactionHash: word(id + 555),
  blockNumber: toHex(55 + index), blockTimestamp: toHex(time / 1000), logIndex: toHex(index),
});
const registered = (id, time = at, animate = false) => parseAgent(log(AGENT_TOPICS.Registered, { id, time, index: id }), { animate });

test('代理注册表仅投影编号、登记所有者与事件类型，不读取动态字段', () => {
  const registration = log(AGENT_TOPICS.Registered);
  Object.defineProperty(registration, 'data', { get() { assert.fail('不应读取登记的数据区'); } });
  assert.equal(parseAgent(registration).owner, owner);
  assert.equal(parseAgent(registration).agentId, '7');
  assert.equal(parseAgent(log(TRANSFER_TOPIC)), null);
  assert.equal(parseAgent(log(AGENT_TOPICS.Approval)), null);
  assert.equal(parseAgent(log(AGENT_TOPICS.ApprovalForAll)), null);
  const metadata = log(AGENT_TOPICS.MetadataSet);
  Object.defineProperty(metadata.topics, '2', { get() { assert.fail('不应读取索引中的元数据键'); } });
  Object.defineProperty(metadata, 'data', { get() { assert.fail('不应读取元数据值'); } });
  assert.equal(parseAgent(metadata).kind, 'agentMetadata');
  assert.equal(parseAgent(log(AGENT_TOPICS.MetadataUpdate, { topics: [], data: word(19) })).agentId, '19');
  assert.equal(parseAgent(log(AGENT_TOPICS.NewFeedback, { registry: 'reputation' })).kind, 'agentFeedback');
  const other = parseAgent(log(word(345), { registry: 'reputation' }));
  assert.equal(other.type, 'otherReputation');
  assert.equal(other.agentId, undefined);
  assert.equal(parseAgent(log(AGENT_TOPICS.ValidationResponse, { registry: 'validation', topics: [ownerTopic, word(21)] })).agentId, '21');
  assert.doesNotMatch(JSON.stringify(agentRow(parseAgent(log(AGENT_TOPICS.Registered)))), /img|onerror|tokenURI|metadataKey/i);
  assert.ok(agentRow(parseAgent(registration)).fields.some(field => field.address === owner));
  assert.equal(AGENT_TOPICS.Registered, keccak256(toHex('Registered(uint256,string,address)')));
});

test('只从已知的索引位置读取规范填充的角色地址', () => {
  const invalidTopic = '0x1' + ownerTopic.slice(3);
  assert.equal(parseAgent(log(AGENT_TOPICS.Registered, { topics: [word(7), invalidTopic] })), null);
  const metadata = parseAgent(log(AGENT_TOPICS.MetadataSet));
  assert.deepEqual([metadata.registry, metadata.updatedBy], [AGENT_REGISTRIES.identity, undefined]);
  assert.equal(parseAgent(log(AGENT_TOPICS.URIUpdated)).updatedBy, owner);
  assert.equal(parseAgent(log(AGENT_TOPICS.URIUpdated, { topics: [word(7), invalidTopic] })).updatedBy, null);
  for (const topic of [AGENT_TOPICS.NewFeedback, AGENT_TOPICS.FeedbackRevoked, AGENT_TOPICS.ResponseAppended]) {
    assert.equal(parseAgent(log(topic, { registry: 'reputation' })).clientAddress, owner);
    assert.equal(parseAgent(log(topic, { registry: 'reputation', topics: [word(7), owner] })).clientAddress, null);
  }
  for (const topic of [AGENT_TOPICS.ValidationRequest, AGENT_TOPICS.ValidationResponse]) {
    assert.equal(parseAgent(log(topic, { registry: 'validation', topics: [ownerTopic, word(7)] })).validatorAddress, owner);
    assert.equal(parseAgent(log(topic, { registry: 'validation', topics: [invalidTopic, word(7)] })).validatorAddress, null);
  }
});

test('操作地址的读取按交易去重，失败可重试，成功跨进场复用', async () => {
  const { createAgentSenderReader } = await import('../src/venue/agents/sender.js');
  const tx = word(123);
  const calls = [];
  let updates = 0;
  const reader = createAgentSenderReader(NETS.mainnet, async hash => {
    calls.push(hash);
    if (calls.length === 1) throw new Error('暂时无法读取');
    return { from: owner };
  });
  reader.start(() => updates++);
  const first = reader.sender(tx);
  assert.equal(reader.senderLoading(tx), true);
  await reader.sender(tx);
  await first;
  assert.equal(reader.senderLoading(tx), false);
  assert.equal(reader.senders.has(tx), false);
  assert.deepEqual(calls, [tx]);
  await reader.sender(tx);
  assert.equal(reader.senders.get(tx), owner);
  assert.equal(updates, 4);
  reader.stop();
  reader.start(() => assert.fail('已缓存的结果无需刷新'));
  await reader.sender(tx);
  assert.deepEqual(calls, [tx, tx]);
});

test('离场取消操作地址查询，并丢弃旧进场的迟到响应', async () => {
  const { createAgentSenderReader } = await import('../src/venue/agents/sender.js');
  const tx = word(234);
  let finish, firstSignal;
  const reader = createAgentSenderReader(NETS.mainnet, (_, signal) => {
    if (firstSignal) return { from: owner };
    firstSignal = signal;
    return new Promise(resolve => { finish = resolve; });
  });
  let updates = 0;
  reader.start(() => updates++);
  const old = reader.sender(tx);
  reader.stop();
  assert.equal(firstSignal.aborted, true);
  reader.start(() => {});
  await reader.sender(tx);
  finish({ from: '0x' + '34'.repeat(20) });
  await old;
  assert.equal(updates, 1);
  assert.equal(reader.senders.get(tx), owner);
});

test('滚动一分钟覆盖全部成员，重复日志不计数且旧回填只填墙', () => {
  const early = registered(2, at - 3_600_000);
  const first = [early, ...[10, 11, 12, 13].map((id, i) => registered(id, at + i * 14_000))];
  const { state } = reduceAgents(agentInitial, { now: at + 45_000, events: first });
  assert.equal(agentSummary(state).batch, 0);
  const fifth = registered(14, at + 60_000, true);
  const next = reduceAgents(state, { now: at + 60_000, events: [fifth, fifth] });
  assert.equal(next.actions.length, 1);
  assert.equal(next.state.drawers.length, 6);
  assert.equal(next.state.drawers.filter(event => event.batch).length, 5);
  assert.equal(agentSummary(next.state).registrations, 5);
  assert.equal(agentReport({ data: agentSummary(next.state) }, NETS.mainnet).metrics[3].value, '100.0%');
});

test('交易解剖重用注册表分类并跳过伴随的 ERC-721 日志', () => {
  const receipt = { logs: [
    log(TRANSFER_TOPIC), log(AGENT_TOPICS.Approval),
    log(AGENT_TOPICS.Registered, { index: 1 }), log(AGENT_TOPICS.MetadataSet, { index: 2 }),
    log(AGENT_TOPICS.FeedbackRevoked, { index: 3, registry: 'reputation' }),
    log(AGENT_TOPICS.ValidationRequest, { index: 4, registry: 'validation', topics: [ownerTopic, word(8)] }),
  ] };
  const parsed = decodeReceipt(receipt, NETS.mainnet);
  assert.deepEqual(parsed.venues, ['agents']);
  assert.deepEqual(parsed.steps.map(({ kind, agentId }) => [kind, agentId]),
    [['agentRegistration', '7'], ['agentMetadata', '7'], ['agentFeedback', '7'], ['agentValidation', '8']]);
  assert.doesNotMatch(JSON.stringify(parsed), /img|onerror|tokenURI|metadataKey/i);
});

test('档案不足十格时仅用剩余预算向前补读登记', async () => {
  const { configureAgents } = await import('../src/venue/agents/config.js');
  const calls = [];
  const fill = async options => {
    calls.push(options);
    return { head: 12000, coveredFromBlock: 8900, endBlock: 12000, blockSeconds: .58,
      logs: [log(AGENT_TOPICS.Registered, { id: calls.length })], bytes: 1500, requests: 1 };
  };
  const result = await configureAgents(NETS.mainnet, fill).backfill(null, [], { now: at });
  assert.equal(result.bytes, 3000);
  assert.equal(result.requests, 2);
  assert.equal(result.events.length, 2);
  assert.ok(result.events.every(event => event.animate === false));
  assert.deepEqual(calls[1].topics, [AGENT_TOPICS.Registered]);
  assert.equal(calls[1].beforeBlock, 8900);
  assert.equal(calls[1].maxBytes, 78500);
  assert.equal(calls[1].maxRequests, 3);
});

test('定向补读只补档案，补读登记可为窗口内登记提供批量证据', () => {
  const archive = [1, 2, 3, 4].map(id => ({ ...registered(id, at - 10_000), archiveOnly: true }));
  const { state, actions } = reduceAgents(agentInitial, { now: at, events: [...archive, registered(5)] });
  assert.equal(state.drawers.filter(event => event.batch).length, 5);
  assert.deepEqual(state.recent.map(event => event.agentId), ['5']);
  assert.equal(actions.length, 1);
  assert.equal(agentSummary(state).batch, 1);
  assert.equal(agentSummary(state).registrations, 1);
});

test('整点换班保留批量窗口，即使边界前登记已被档案墙滚动替换', () => {
  const boundary = Date.UTC(2026, 11, 9, 13);
  const sameOwner = [1, 2, 3, 4].map(id => registered(id, boundary - 30_000));
  const peers = Array.from({ length: 97 }, (_, i) => ({ ...registered(10 + i, boundary - 15_000), owner: word(1000 + i) }));
  const previous = reduceAgents(agentInitial, { now: boundary - 1000, events: [...sameOwner, ...peers] }).state;
  assert.ok(!previous.drawers.some(event => event.owner === owner));
  const { state } = reduceAgents(previous, { now: boundary + 5000, events: [registered(111, boundary + 5000)] });
  assert.equal(agentSummary(state).batch, 1);
});
