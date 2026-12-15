import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Object3D, Scene } from 'three';
import { mountStadiumWinter } from '../src/venue/stadium/winter.js';
import { stadiumSnowCover } from '../src/world/snow-cover.js';
import { same } from './helpers/same.mjs';

test('体育场可在地图预备冬季资源，往返复用，挂起时还原球与场灯', t => {
  const noop = () => {};
  const context = { fillRect: noop, translate: noop, scale: noop, beginPath: noop, arc: noop,
    stroke: noop, strokeRect: noop, moveTo: noop, lineTo: noop, createRadialGradient: () => ({ addColorStop: noop }) };
  let canvases = 0;
  globalThis.document = { createElement() { canvases++; return { getContext: () => context }; } };
  t.after(() => { delete globalThis.document; stadiumSnowCover.value = 0; });

  const scene = new Scene();
  const player = () => ({ root: new Object3D(), neck: new Object3D(), slots: [], idleSeed: 0 });
  const players = { players: [[player()], [player()]] };
  const ball = { mesh: { material: { color: new Color('#ffffff') } } };
  const lights = [], announcements = [];
  const stadium = { winterLight: active => lights.push(active),
    led: { push: text => announcements.push(text), clearWinter: () => { announcements.length = 0; } } };
  const winter = mountStadiumWinter({ scene, players, ball, stadium, audio: {} });
  t.after(() => winter.dispose());
  const root = scene.getObjectByName('stadium-winter');
  assert.equal(root.visible, false, '地图预备阶段不展示冬季布置');
  assert.deepEqual(lights, []);
  const texture = root.children[0].material.map;
  let disposed = 0;
  texture.addEventListener('dispose', () => disposed++);
  const uploads = [];
  winter.prewarm({ initTexture: map => uploads.push(map) });
  assert.equal(uploads.length, 2);
  same(uploads[0], texture, '雪地贴图空闲时提前上传');
  const cannon = root.children.at(-1);
  let warmDraws = 0;
  winter.warmDraw(() => {
    warmDraws++;
    assert.ok(root.visible && root.children[0].visible && cannon.visible, '离屏预热实际绘制全部冬季材质');
  });
  assert.equal(warmDraws, 1);
  assert.equal(root.visible, false);
  assert.equal(cannon.visible, false);

  stadiumSnowCover.value = .5;
  winter.setActive(true);
  winter.update(1000, true);
  assert.equal(ball.mesh.material.color.getHex(), 0xff801f);
  assert.equal(announcements.length, 1);
  winter.goal(1000, 1);
  winter.update(1001, true);
  assert.equal(winter.state().cannon, true);
  winter.setActive(false);
  assert.equal(root.visible, false);
  assert.equal(ball.mesh.material.color.getHex(), 0xffffff);
  assert.equal(announcements.length, 0);
  assert.equal(disposed, 0);

  winter.setActive(true);
  winter.update(1500, true);
  assert.equal(winter.state().cannon, false, '离场前的雪炮不会在回场时重播');
  assert.equal(root.visible, true);
  assert.deepEqual(lights, [true, false, true]);
  assert.equal(canvases, 2);
  same(root.children[0].material.map, texture, '重新进入复用已上传的雪地贴图');
});
