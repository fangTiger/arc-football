import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera } from 'three';
import * as orbit from '../src/world/navigation.js';

test('闲置环绕允许无交互的地图机位', () => {
  assert.equal(typeof orbit.canIdleOrbit, 'function');
  assert.equal(orbit.canIdleOrbit({ enabled: true }), true);
});

test('闲置环绕暂停于其他镜头模式和正在进行的输入', () => {
  assert.equal(orbit.canIdleOrbit({ enabled: false }), false);
  for (const state of ['reduced', 'paused', 'flight', 'tour', 'tv', 'pointerHeld', 'dragging', 'keyHeld', 'editing']) {
    assert.equal(orbit.canIdleOrbit({ enabled: true, [state]: true }), false, state);
  }
});

test('环绕在 10 秒后逐步加速，3 秒达到每秒 1.5 度', () => {
  const degrees = radians => radians * 180 / Math.PI;
  const delta = (idle, frame) => degrees(orbit.idleOrbitAngle(idle, frame));
  assert.equal(delta(9_999, 16), 0);
  assert.equal(delta(10_000, 16), 0);
  const firstSecond = delta(11_000, 1000);
  const secondSecond = delta(12_000, 1000);
  const thirdSecond = delta(13_000, 1000);
  assert.ok(0 < firstSecond && firstSecond < secondSecond && secondSecond < thirdSecond && thirdSecond < 1.5);
  assert.ok(Math.abs(delta(14_000, 1000) - 1.5) < 1e-9);
  assert.ok(Math.abs(delta(13_000, 4000) - (firstSecond + secondSecond + thirdSecond)) < 1e-9);
});

test('停止导航时清除仍未收到释放事件的拖动', () => {
  const canvas = Object.assign(new EventTarget(), { setPointerCapture() {} });
  const navigation = orbit.createNavigation(new PerspectiveCamera(), canvas, .35);
  navigation.connect();
  try {
    canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1, button: 0 }));
    assert.equal(navigation.dragging, true);
    navigation.stop();
    assert.equal(navigation.dragging, false);
  } finally {
    navigation.disconnect();
  }
});
