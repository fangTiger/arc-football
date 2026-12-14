import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Box3, Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three';
import { assemble } from '../src/city/assemble.js';
import { classify } from '../src/city/classify.js';
import { REGISTRY } from '../src/city/registry.js';
import { createPeriod } from '../src/venue/period.js';
import { createVehicleMeshes } from '../src/venue/bridge/vehicles.js';
import { creditStop, roadPath } from '../src/venue/vault/hall.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/city/bridge.json', import.meta.url)));
const raw = fixture.logs.map(log => classify(log, REGISTRY.mainnet)).filter(Boolean);
const events = assemble(raw).events;
const vault = events.filter(e => e.kind === 'vault');
const byTx = (tx, type) => vault.find(e => e.hash === tx && e.payload.type === type)?.payload;
const depositTx = '0x2ee89590db3b5f3a271e00254dd17705e0475f20876e27271c79441ccc585b1d';
const withdrawTx = '0xbb3ad802e0219e94241ec13b7dcc2739b6ee0d7f548b5b29e9916f993bf7d18a';
const creditTx = '0x9c8c7063ad1cf55b6cfb6caef15ce0870675cba94aa81bd64036eef63bb2d652';
const usdc = '0x3600000000000000000000000000000000000000';

test('金库从真实日志解码存入、转出和铸入，复用桥的金额、域和铸销引用', () => {
  const depositor = '0xf70da97812cb96acdf810712aa562db8dfa3dbef';
  assert.deepEqual(byTx(depositTx, 'deposit'), {
    type: 'deposit', token: usdc, usdc: true, depositor, sender: depositor, value: 0x6c78c478bcn,
  });
  const withdraw = byTx(withdrawTx, 'withdraw');
  assert.equal(withdraw.depositor, '0x8555075cf1ea3370ada791b98c79baf85f2d3728');
  assert.equal(withdraw.destinationDomain, 3);
  assert.deepEqual(withdraw.destinationRecipient, { address: '0x251e4b432d5c69d8f4d3d31aae4ae4f3c4816fc7', nonEvm: false });
  assert.equal(withdraw.value, 0x6aedben);
  assert.equal(withdraw.fee, 0xdacn);
  const bridge = events.find(e => e.kind === 'bridge' && e.hash === withdrawTx).payload;
  assert.deepEqual([withdraw.value, withdraw.destinationDomain, withdraw.supplyRef],
    [bridge.amountRaw, bridge.domain, bridge.supplyRef]);
  const credit = byTx(creditTx, 'credit');
  assert.equal(credit.sourceDomain, 26);
  assert.equal(credit.recipient, '0x64c3205495d807ad139ce4071073e2bc394d2d7f');
  assert.equal(credit.value, 0x176b8db80n);
  assert.deepEqual(credit.supplyRef, { tx: creditTx, logIndex: 1 });
});

test('两条真实批次保留完整哈希和原始地址', () => {
  const batches = vault.filter(e => e.payload.type === 'batch');
  assert.deepEqual(batches.map(e => e.payload.batchHash), [
    '0x6047ab880335ed8d2061e022547c1103eb0cacfb22424c6f3fe5468bba5794b4',
    '0xd0c8686c3a51f6863acc45110990859c0751aecdcdfc59728b7e2fce10a0c70b',
  ]);
  for (const { hash, payload } of batches) {
    assert.equal(payload.topic2, '0x17759267aac630cdacf6297ab5e110e776fde5bb');
    assert.equal(payload.token, usdc);
    assert.equal(fixture.logs.filter(log => log.transactionHash === hash).length, 1);
  }
});

test('金库按引用去重，净流入只计 USDC，整点换日和空日报可用', async () => {
  const { initialState, reduceVault, summarizeVault, VAULT_PERIOD_MS } = await import('../src/venue/vault/rules.js');
  const { buildVaultReport } = await import('../src/venue/vault/report.js');
  const start = Date.parse('2026-12-06T12:00:00Z'), end = start + VAULT_PERIOD_MS;
  const selected = [
    [depositTx, 'deposit'], [withdrawTx, 'withdraw'], [creditTx, 'credit'],
  ].map(([hash, type]) => ({ ...vault.find(e => e.hash === hash && e.payload.type === type), blockTime: start + 1 }));
  const batch = { ...vault.find(e => e.payload.type === 'batch'), blockTime: start + 1 };
  const other = { ...selected[0], idx: 700, payload: { ...selected[0].payload, usdc: false } };
  const result = reduceVault(initialState, { now: end - 1, events: [...selected, batch, selected[0], other] });
  assert.deepEqual(result.actions.map(a => a.type), ['deposit', 'withdraw', 'credit', 'batch', 'deposit']);
  assert.ok(result.actions.every(a => a.ref.tx && a.reason));
  const score = summarizeVault(result.state, { start, end });
  assert.equal(score.netRaw, 0x6c78c478bcn - 0x6aedben);
  assert.equal(score.hottest, 3);
  assert.equal(score.batches, 1);
  assert.equal(score.nonUsdc, 1);
  assert.equal(score.pairs.filter(row => row.supplyRef).length, 2);
  assert.equal(buildVaultReport(result.state, { start, end }).sources.get(26), 0x6c78c478bcn + 0x176b8db80n);
  const cycle = createPeriod({
    lengthMs: VAULT_PERIOD_MS, now: () => start + 15 * 60_000,
    snapshot: bounds => buildVaultReport(result.state, bounds),
  });
  assert.deepEqual(cycle.current, { start, end });
  assert.equal(cycle.roll(end - 1), null);
  assert.equal(cycle.roll(end).data.destinations.get(3), 0x6aedben);
  const empty = cycle.roll(end + VAULT_PERIOD_MS).data;
  assert.equal(empty.score.netRaw, 0n);
  assert.equal(empty.destinations.size, 0);
});

test('金库回填按地址单页限制字节，从当前链头算 3600 块且止于留存之前', async () => {
  const { createBackfill } = await import('../src/venue/backfill.js');
  const { createVaultBackfill } = await import('../src/venue/vault/config.js');
  const { RPC_RESPONSE_LIMIT } = await import('../src/chain/rpc.js');
  const calls = [];
  const rpc = async (_url, method, params, _timeout, onBytes, limit) => {
    calls.push([method, params, limit]);
    if (method === 'eth_blockNumber') { onBytes(50); return '0x2710'; }
    const error = new Error('超限');
    error.code = RPC_RESPONSE_LIMIT;
    throw error;
  };
  const read = createVaultBackfill({ read: createBackfill({ rpc, bucket: () => ({ acquire: async () => {} }) }) });
  const status = await read({ net: { key: 'mainnet', rpc: 'mock' }, retained: [{ block: 9900 }] });
  assert.equal(status.requests, 2);
  assert.equal(status.bytes, 80000);
  assert.equal(status.truncated, true);
  assert.deepEqual(calls[1], ['eth_getLogs', [{
    address: ['0x77777777dcc4d5a8b6e418fd04d8997ef11000ee', '0x2222222d7164433c4c09b0b0d809a9b52c04c205'],
    fromBlock: '0x1901', toBlock: '0x26ab',
  }], 79950]);
});

test('金库在地图上开放', async () => {
  const { LAYOUT } = await import('../src/world/catalog.js');
  assert.equal(LAYOUT.find(place => place.id === 'vault').status, 'live');
});

test('默认机位下运钞车全程避开表盘，在中景完整入镜后驶离画面', async () => {
  const { VAULT_VIEW } = await import('../src/venue/vault/scene.js');
  const { VAULT_DOOR_CENTER: [cx, cy, cz], VAULT_DOOR_SCALE: scale } = await import('../src/venue/vault/hall.js');
  const scene = new Scene();
  const van = createVehicleMeshes(scene, 1);
  const camera = new PerspectiveCamera(VAULT_VIEW.fov, 1440 / 900, .12, 66);
  const matrix = new Matrix4();
  function vehicleBounds(progress, reverse) {
    const { x, y, z } = roadPath.getPointAt(progress);
    const heading = roadPath.getTangentAt(progress);
    van.begin();
    van.add({ action: { vehicle: 'van' } }, x, y, z, Math.atan2(heading.x, heading.z) + (reverse ? Math.PI : 0));
    const mesh = scene.children.find(object => object.count === 1);
    mesh.geometry.computeBoundingBox();
    mesh.getMatrixAt(0, matrix);
    // 低模车身的边界外留出后视镜等高模零件的余量。
    const { min, max } = mesh.geometry.boundingBox.clone().expandByScalar(.2);
    const projected = new Box3();
    for (const px of [min.x, max.x]) for (const py of [min.y, max.y]) for (const pz of [min.z, max.z]) {
      projected.expandByPoint(new Vector3(px, py, pz).applyMatrix4(matrix).project(camera));
    }
    return projected;
  }
  const [ex, ey, ez] = VAULT_VIEW.eye;
  for (const x of [ex - .18, ex + .18]) for (const z of [ez - .14, ez + .14]) {
    camera.position.set(x, ey, z);
    camera.lookAt(...VAULT_VIEW.target);
    camera.updateMatrixWorld();
    const dialLeft = new Vector3(cx - 1.49 * scale, cy, cz + .67 * scale).project(camera).x;
    for (const reverse of [false, true]) {
      for (let i = 0; i <= 200; i++) assert.ok(vehicleBounds(i / 200, reverse).max.x < dialLeft);
      assert.ok(vehicleBounds(1, reverse).max.x < -1);
      const { min, max } = vehicleBounds(reverse ? creditStop : .40, reverse);
      assert.ok(min.x > -1 && max.x < 1 && min.y > -1 && max.y < 1);
    }
  }
});

test('金库忽略另一接收人的等额铸造，晚到的 Gateway 原因可补齐配对', async () => {
  const { initialState, reduceVault, pairVault, vaultRows } = await import('../src/venue/vault/rules.js');
  const tx = raw.filter(e => e.hash === creditTx);
  const mint = tx.find(e => e.kind === 'usdc.mint');
  const wrong = { ...mint, payload: { ...mint.payload, to: usdc } };
  const creditOnly = assemble(tx.map(e => e === mint ? wrong : e)).events.find(e => e.kind === 'vault');
  assert.equal(creditOnly.payload.supplyRef, null);
  const supply = { ...mint, kind: 'mint', payload: { ...mint.payload, reason: 'pending' } };
  const ref = { tx: mint.hash, logIndex: mint.idx };
  const first = reduceVault(initialState, { events: [creditOnly, supply], now: 0 });
  assert.equal(pairVault(first.state, vaultRows(first.state))[0].supplyRef, null);
  const second = reduceVault(first.state, { events: [{ kind: 'supply.reason', ref, reason: 'gateway-in' }], now: 1 });
  assert.equal(second.actions.length, 0);
  assert.deepEqual(pairVault(second.state, vaultRows(second.state))[0].supplyRef, ref);
});

test('金库客户匀速进出并依次办理，换装点在默认机位画外', async () => {
  const { createCustomerPose, VAULT_VIEW } = await import('../src/venue/vault/scene.js');
  assert.equal(typeof createCustomerPose, 'function');
  const camera = new PerspectiveCamera(VAULT_VIEW.fov, 1440 / 900, .12, 66);
  camera.position.set(...VAULT_VIEW.eye);
  camera.lookAt(...VAULT_VIEW.target);
  camera.updateMatrixWorld();
  const sample = [createCustomerPose(0), createCustomerPose(10.5)];
  const writes = [0, 0], changes = [0, 0];
  let waitingWhileServed = 0;
  let previous = sample.map(pose => pose(0));
  for (let frame = 1; frame <= 42 * 60; frame++) {
    const poses = sample.map(pose => pose(frame / 60));
    const writing = poses.filter(({ action }) => action === 'write').length;
    assert.ok(writing <= 1);
    if (writing && poses.some(({ action, at }) => action === 'wait' && at[2] > 0)) waitingWhileServed++;
    const [a, b] = poses.map(({ at }) => new Vector3(...at));
    assert.ok(a.distanceTo(b) > .95);
    poses.forEach(({ at: [x, y, z], action, yaw, recast }, index) => {
      if (action === 'write') writes[index]++;
      if (recast) {
        changes[index]++;
        // 留出人物体宽和头顶余量，验证整个人都在画外。
        for (const dx of [-.4, .4]) for (const dz of [-.4, .4]) {
          const point = new Vector3(x + dx, y + 2.1, z + dz).project(camera);
          assert.ok(point.x > 1 || point.y < -1);
        }
      }
      if (action !== 'walk') assert.equal(yaw, Math.PI / 2);
      const last = previous[index];
      if (action === 'walk' && last.action === action && last.yaw === yaw) {
        const dx = x - last.at[0], dz = z - last.at[2];
        assert.ok(Math.hypot(dx, dz) > .01);
        assert.ok(Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < 1e-9);
        assert.ok(dx * Math.cos(yaw) - dz * Math.sin(yaw) > 0);
      }
    });
    previous = poses;
  }
  assert.ok(waitingWhileServed >= 60, '两名客户在窗口前排出前后队列');
  assert.deepEqual(writes, [360, 360]);
  assert.deepEqual(changes, [2, 2]);
});

test('金库门与存款窗口使用本期真实余额和记录，空窗口显示说明', async () => {
  const { vaultHud } = await import('../src/venue/vault/hud.js');
  const { initialState, reduceVault, VAULT_PERIOD_MS } = await import('../src/venue/vault/rules.js');
  const { money } = await import('../src/venue/vault/report.js');
  const start = Date.parse('2026-12-06T12:00:00Z'), end = start + VAULT_PERIOD_MS;
  const selected = [[depositTx, 'deposit', start + 1000], [withdrawTx, 'withdraw', start + 2000], [creditTx, 'credit', start + 3000]]
    .map(([hash, type, blockTime]) => ({ ...vault.find(e => e.hash === hash && e.payload.type === type), blockTime }));
  const { state } = reduceVault(initialState, { now: end - 1, events: selected });
  const hud = vaultHud({ state, period: { start, end }, backfill: { status: 'ready' } }, {});
  const door = hud.describeAction({ facility: 'door' });
  assert.equal(door.fields[0]?.value, money(0x6c78c478bcn - 0x6aedben));
  assert.equal(door.fields[1]?.value, new Date(start + 3000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }));
  const deposit = hud.describeAction({ facility: 'deposit' });
  assert.deepEqual(deposit.fields.map(({ value }) => value), [1, money(0x6c78c478bcn)]);
  assert.equal(deposit.related().entries[0].action.ref.tx, depositTx);
  const emptyHud = vaultHud({ state, period: { start: end, end: end + VAULT_PERIOD_MS }, backfill: { status: 'ready' } }, {});
  const empty = emptyHud.describeAction({ facility: 'deposit' });
  assert.deepEqual(empty.fields, []);
  assert.match(empty.note ?? '', /no deposits/i);
});
