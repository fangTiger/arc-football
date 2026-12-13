import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleWarp, WARP_MS } from '../src/world/roam/warp.js';

test('隧道先向后蓄力，遮蔽场景后换站，再恢复正常镜头', () => {
  assert.equal(WARP_MS, 1100);
  const charging = sampleWarp(185);
  assert.equal(charging.phase, 'charge');
  assert.ok(charging.dolly > 0 && charging.rush > 0);
  assert.ok(charging.cover < 1 && !charging.arrive);

  const traveling = sampleWarp(470);
  assert.equal(traveling.phase, 'tunnel');
  assert.equal(traveling.cover, 1);
  assert.ok(traveling.arrive && traveling.dolly < 0);
  assert.ok(sampleWarp(680).travel > traveling.travel);
  assert.ok(Math.hypot(traveling.shakeX, traveling.shakeY) > 0);

  const exiting = sampleWarp(870);
  assert.equal(exiting.phase, 'exit');
  assert.ok(exiting.cover < 1 && exiting.rush < traveling.rush);
  const finished = sampleWarp(WARP_MS);
  assert.equal(finished.phase, 'idle');
  assert.equal(finished.done, true);
  assert.equal(finished.cover, 0);
  assert.equal(finished.dolly, 0);
  assert.equal(finished.shakeX, 0);
});

test('出口闪光短于两帧，减弱动态设置全程只有淡出淡入', () => {
  const pulse = Array.from({ length: WARP_MS }, (_, ms) => sampleWarp(ms))
    .filter(frame => frame.flash > 0);
  assert.ok(pulse.length > 5 && pulse.length < 30);
  assert.ok(pulse.every(frame => frame.phase === 'exit' && frame.flash <= .22));

  for (let ms = 0; ms < WARP_MS; ms += 25) {
    const frame = sampleWarp(ms, true);
    assert.equal(frame.phase, 'fade');
    assert.equal(frame.flash, 0);
    assert.equal(frame.tunnel, 0);
    assert.equal(frame.rush, 0);
    assert.equal(frame.shakeY, 0);
    assert.equal(frame.arrive, ms >= 500);
  }
  assert.ok(sampleWarp(150, true).cover < sampleWarp(400, true).cover);
  assert.equal(sampleWarp(500, true).cover, 1);
  assert.ok(sampleWarp(800, true).cover < sampleWarp(600, true).cover);
});
