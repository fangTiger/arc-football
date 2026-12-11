import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { createPatrol, createPatrolFocus, PATROL_DURATION } from '../src/world/ambient/patrol.js';
import { placeForKind } from '../src/world/data.js';
import { createCutGate } from '../src/world/ambient/events.js';

test('巡游路线经过桥海、天际线和低空街口，闭合处连续', () => {
  const sample = createPatrol();
  const start = sample(0).position.clone();
  assert.deepEqual(sample(PATROL_DURATION).position.toArray(), start.toArray());
  assert.ok(sample(PATROL_DURATION - 16).position.distanceTo(start) < 5);
  const frames = Array.from({ length: 80 }, (_, i) => {
    const { position, target } = sample(i * PATROL_DURATION / 80);
    assert.ok(position.distanceTo(target) > 60);
    return position.toArray();
  });
  assert.ok(frames.some(([, y, z]) => y < 480 && z < -1500), '跨链桥与海湾');
  assert.ok(frames.some(([x, y]) => x < -1000 && y > 470), '金融区天际线');
  assert.ok(frames.some(([x, y, z]) => x > 350 && y < 150 && z > 650), '市政区街口');
  assert.ok(frames.every(([, y]) => y >= 65));
});

test('整圈巡游限制转向速度，桥海保持高度和沿岸取景距离', () => {
  const sample = createPatrol();
  const previous = new Vector3(), direction = new Vector3();
  for (let elapsed = 0; elapsed <= PATROL_DURATION; elapsed += 50) {
    const { position, target } = sample(elapsed);
    direction.subVectors(target, position).normalize();
    if (elapsed) assert.ok(previous.angleTo(direction) < Math.PI / 180 * 12 * .05,
      '巡游角速度过快，时间 ' + elapsed + ' ms');
    if (position.z < -1450) {
      assert.ok(position.y > 320, '跨桥和沿岸镜头保持高位');
      assert.ok(Math.hypot(position.x - target.x, position.z - target.z) > 330, '远离几乎垂直俯拍的角度');
    }
    previous.copy(direction);
  }
});

test('巡游字幕选中镜头正在看的近处场所，并过滤短暂扫过的场所', () => {
  const camera = new PerspectiveCamera(44, 1.6, 3, 3000);
  camera.position.set(0, 200, 500);
  const target = new Vector3();
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const places = [
    { id: 'gold', base: new Vector3(10, 0, 0) },
    { id: 'vault', base: new Vector3(180, 0, 15) },
    { id: 'mint', base: new Vector3(0, 0, 600) },
  ];
  const focus = createPatrolFocus(places);
  assert.equal(focus(camera, target, 0), null);
  assert.equal(focus(camera, target, 400), null);
  assert.equal(focus(camera, target, 800), 'gold');
  assert.equal(focus(camera, target, 1200), null, '同一场所只播一次字幕');

  target.copy(places[1].base);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  assert.equal(focus(camera, target, 1300), null);
  assert.equal(focus(camera, target, 2100), 'vault');
});

const bridge = { kind: 'bridge', payload: { amount: 175_000 } };
const whale = { kind: 'whale', payload: { amount: 150_000, amountUsd: 162_000, symbol: 'EURC',
  landing: { place: 'sea', position: [1800, 0, -2600] } } };

test('切镜优先鲸鱼，使用其原币金额与落点，并丢弃冷却期内的事件', () => {
  const choose = createCutGate(placeForKind);
  assert.deepEqual(choose([bridge, whale], 1000), {
    kind: 'whale', place: 'sea', position: [1800, 0, -2600], amount: 150_000, symbol: 'EURC',
  });
  assert.equal(choose([bridge], 18_999), null);
  assert.deepEqual(choose([bridge], 19_000), { kind: 'bridge', place: 'bridge', amount: 175_000, symbol: 'USDC' });
});

test('切镜过滤金额无效及未达门槛的事件，选择同类最大一笔', () => {
  const choose = createCutGate(placeForKind);
  assert.equal(choose([{ kind: 'bridge', payload: { amount: 99_999 } },
    { kind: 'mint', payload: { amount: Infinity } }, { kind: 'usdc.auth', payload: { amount: 200_000 } }], 100), null);
  assert.deepEqual(choose([bridge, { kind: 'fx.settle', payload: { usdcOut: 250_000, eurcOut: 240_000 } }], 200),
    { kind: 'fx.settle', place: 'fx', amount: 250_000, symbol: 'USDC' });
});
