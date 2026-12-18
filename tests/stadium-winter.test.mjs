import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Object3D, Scene } from 'three';
import { mountStadiumWinter } from '../src/venue/stadium/winter.js';
import { stadiumSnowCover } from '../src/world/snow-cover.js';
import { same } from './helpers/same.mjs';

function mountWinter(t, canvasContext = {}) {
  const noop = () => {};
  const context = { fillRect: noop, translate: noop, scale: noop, beginPath: noop, arc: noop,
    stroke: noop, strokeRect: noop, moveTo: noop, lineTo: noop,
    createRadialGradient: () => ({ addColorStop: noop }),
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: noop, ...canvasContext };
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
  return { winter, root, ball, lights, announcements, canvasCount: () => canvases };
}

test('体育场可在地图预备冬季资源，往返复用，挂起时还原球与场灯', t => {
  const { winter, root, ball, lights, announcements, canvasCount } = mountWinter(t);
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
  assert.equal(canvasCount(), 2);
  same(root.children[0].material.map, texture, '重新进入复用已上传的雪地贴图');
});

test('满积雪时场中仍是薄雪，场边和角落更厚，并露出清扫过的白线', t => {
  let baseAlpha = 0, snowMask, lineComposite;
  const { winter, root, ball } = mountWinter(t, {
    fillRect(x, y, width, height) {
      if (x === 0 && y === 0 && width === 1200 && height === 800 && /^#[\da-f]{6}$/i.test(this.fillStyle)) {
        baseAlpha = 1;
      }
    },
    putImageData(image) { snowMask = image; },
    strokeRect() { lineComposite ??= this.globalCompositeOperation; },
  });
  const [pitch] = root.children;
  const coverage = (x, z) => {
    const pixel = (400 + z * 10) * 1200 + 600 + x * 10;
    const alpha = snowMask ? snowMask.data[pixel * 4 + 3] / 255 : baseAlpha;
    return alpha * pitch.material.opacity;
  };

  winter.setActive(true);
  stadiumSnowCover.value = 1;
  winter.update(1000, false);
  const center = coverage(15, 10);
  assert.ok(center >= .25 && center <= .35, `场中积雪覆盖率为 ${center}`);
  const nearSideline = coverage(15, 29);
  const outerSideline = coverage(15, 38);
  const outerGoalLine = coverage(57, 15);
  const corner = coverage(57, 38);
  assert.ok(nearSideline > center && nearSideline < outerSideline, '边线内侧积雪逐渐增厚');
  for (const alpha of [outerSideline, outerGoalLine, corner]) assert.ok(alpha >= .65 && alpha <= .75);
  assert.ok(corner > outerSideline && corner > outerGoalLine, '角落积雪最厚');
  assert.equal(lineComposite, 'destination-out');
  assert.equal(ball.mesh.material.color.getHex(), 0xff801f);

  stadiumSnowCover.value = .30;
  winter.update(1100, false);
  assert.equal(ball.mesh.material.color.getHex(), 0xffffff, '积雪超过三成才使用橙球');
  stadiumSnowCover.value = .02;
  winter.update(1200, false);
  assert.ok(coverage(15, 10) > 0 && coverage(15, 10) < .01, '刚开始积雪时场中雪层很淡');
});
