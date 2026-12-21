import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Object3D, Scene } from 'three';
import { mountStadiumWinter } from '../src/venue/stadium/winter.js';
import { same } from './helpers/same.mjs';

function mountWinter(t) {
  const noop = () => {};
  const context = { fillRect: noop, createRadialGradient: () => ({ addColorStop: noop }) };
  let canvases = 0;
  globalThis.document = { createElement() { canvases++; return { getContext: () => context }; } };
  t.after(() => { delete globalThis.document; });

  const scene = new Scene();
  const player = () => ({ root: new Object3D(), neck: new Object3D(), slots: [], idleSeed: 0 });
  const players = { players: [[player()], [player()]] };
  const ball = { mesh: { material: { color: new Color('#f4f6fa') } } };
  const lights = [], announcements = [];
  const stadium = { winterLight: active => lights.push(active),
    led: { push: text => announcements.push(text), clearWinter: () => { announcements.length = 0; } } };
  const winter = mountStadiumWinter({ scene, players, ball, stadium, audio: {} });
  t.after(() => winter.dispose());
  const root = scene.getObjectByName('stadium-winter');
  return { winter, root, ball, lights, announcements, canvasCount: () => canvases };
}

test('体育场可在地图预备冬季资源，往返复用，挂起时还原场灯', t => {
  const { winter, root, lights, announcements, canvasCount } = mountWinter(t);
  assert.equal(root.visible, false, '地图预备阶段不展示冬季布置');
  assert.deepEqual(lights, []);
  const cannon = root.children.find(child => child.isPoints && child.material.map);
  const texture = cannon.material.map;
  let disposed = 0;
  texture.addEventListener('dispose', () => disposed++);
  const uploads = [];
  winter.prewarm({ initTexture: map => uploads.push(map) });
  assert.equal(uploads.length, 1);
  same(uploads[0], texture, '雪炮贴图空闲时提前上传');
  let warmDraws = 0;
  winter.warmDraw(() => {
    warmDraws++;
    assert.ok(root.visible && root.children.every(child => child.visible), '离屏预热实际绘制全部冬季材质');
  });
  assert.equal(warmDraws, 1);
  assert.equal(root.visible, false);
  assert.equal(cannon.visible, false);

  winter.setActive(true);
  winter.update(1000, true);
  assert.equal(announcements.length, 1);
  winter.goal(1000, 1);
  winter.update(1001, true);
  assert.deepEqual(winter.state(), { boxing: true, cannon: true, goals: 1 });
  winter.setActive(false);
  assert.equal(root.visible, false);
  assert.equal(announcements.length, 0);
  assert.equal(disposed, 0);

  winter.setActive(true);
  winter.update(1500, true);
  assert.equal(winter.state().cannon, false, '离场前的雪炮不会在回场时重播');
  assert.equal(root.visible, true);
  assert.deepEqual(lights, [true, false, true]);
  assert.equal(canvasCount(), 1);
  same(cannon.material.map, texture, '重新进入复用已上传的雪炮贴图');
});

test('冬季比赛草坪不铺雪层，球保持原色', t => {
  const { winter, root, ball } = mountWinter(t);
  const originalColor = ball.mesh.material.color.getHex();
  winter.setActive(true);
  winter.update(1000, false);
  assert.ok(!root.children.some(child => child.geometry?.type === 'PlaneGeometry'), '冬季布置不创建草坪雪层');
  assert.equal(ball.mesh.material.color.getHex(), originalColor);
  winter.update(1100, true);
  assert.equal(ball.mesh.material.color.getHex(), originalColor);
});
