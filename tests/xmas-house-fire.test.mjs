import assert from 'node:assert/strict';
import { test } from 'node:test';
import { access } from 'node:fs/promises';
import { Group } from 'three';
import { hearth } from '../src/season/xmas/house/room-hearth.js';
import { parts } from '../src/season/xmas/house/room-parts.js';

test('旧壁炉及其状态和样式已移除', async () => {
  for (const path of ['yule.js', 'yule-state.js', 'yule.css']) {
    await assert.rejects(access(new URL('../src/season/xmas/' + path, import.meta.url)), { code: 'ENOENT' });
  }
});

function room() {
  const doc = new EventTarget();
  const gradient = () => ({ addColorStop() {} });
  let sparks = 0, lines = 0;
  const ctx = {
    createRadialGradient: gradient, createLinearGradient: gradient,
    arc() { sparks++; }, moveTo() {}, lineTo() {}, clearRect() {}, fillRect() {},
    bezierCurveTo() {}, quadraticCurveTo() {}, beginPath() {}, closePath() {}, fill() {},
    stroke() { lines++; },
  };
  doc.createElement = () => ({ getContext: () => ctx });
  doc.documentElement = { async requestFullscreen() { doc.fullscreenElement = this; } };
  doc.exitFullscreen = async () => { doc.fullscreenElement = null; };
  return { doc, sparks: () => sparks, lines: () => lines };
}

test('小屋自行生火，拨火迸出火星，添柴二十分钟后回落，释放纹理', async () => {
  const { createFire } = await import('../src/season/xmas/house/hearth/fireside.js');
  const { doc, sparks } = room();
  const fire = createFire({ doc });
  assert.ok(fire.texture.isCanvasTexture);
  assert.ok(fire.texture.image.width / fire.texture.image.height === 1.5);
  fire.update(.1, 1000);
  const base = fire.heat;
  assert.ok(base > .55 && base < .7);
  const before = sparks();
  fire.poke();
  fire.update(.1, 1100);
  assert.ok(sparks() - before >= 8);
  fire.addLog();
  fire.update(.1, 1200);
  const peak = fire.heat;
  fire.update(.1, 601200);
  assert.ok(fire.heat > base && fire.heat < peak);
  fire.update(.1, 1201200);
  assert.ok(Math.abs(fire.heat - base) < .05);
  let disposed = 0;
  fire.texture.addEventListener('dispose', () => { disposed++; });
  fire.dispose();
  assert.equal(disposed, 1);
});

test('减少动态效果时不飞火星，仍能看见新柴和火势变化', async () => {
  const { createFire } = await import('../src/season/xmas/house/hearth/fireside.js');
  const { doc, sparks, lines } = room();
  const fire = createFire({ doc, reduced: { matches: true } });
  const base = fire.heat, initial = lines();
  fire.poke();
  fire.addLog();
  fire.update(.1, 1500);
  assert.ok(fire.heat > base);
  assert.equal(sparks(), 0);
  assert.ok(lines() - initial > initial, '新添的柴应当可见');
  fire.update(.1, 2500, true);
  assert.ok(fire.heat < .2, '封炉后只剩余烬');
  fire.dispose();
});

test('客厅与炉边共用三面火焰和二十四粒火星，封炉后降为余烬', () => {
  const root = new Group();
  const update = hearth(root, parts(root));
  const flame = root.getObjectByName('hearth-flame');
  const sparks = root.getObjectByName('hearth-sparks');
  assert.ok(flame.children.filter(mesh => mesh.isMesh && mesh.material.isShaderMaterial).length === 3);
  assert.ok(sparks?.geometry.getAttribute('position').count === 24);
  update(.64, false, 0);
  const hot = flame.children[0].material.uniforms.heat.value;
  update(.64, false, 1000, { banked: true });
  assert.ok(flame.children[0].material.uniforms.heat.value < hot / 2);
  assert.ok(!sparks.visible);
  root.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); if (node.isInstancedMesh) node.dispose(); });
});

test('三维炉火只计算热度与操作脉冲，跳过独立画布', async () => {
  const { createFire } = await import('../src/season/xmas/house/hearth/fireside.js');
  const doc = new EventTarget();
  doc.createElement = () => { throw new Error('三维炉火无需创建画布'); };
  const fire = createFire({ doc, canvasPreview: false });
  fire.update(.1, 100);
  const base = fire.heat;
  fire.poke();
  fire.update(.1, 200);
  assert.ok(fire.pulse > 0 && fire.heat > base);
  fire.dispose();
});

test('只在炉边持有常亮和自己申请的全屏，退出后迟到的锁也会释放', async () => {
  const { createFire } = await import('../src/season/xmas/house/hearth/fireside.js');
  const { doc } = room();
  const requests = [];
  const wakeLock = { request: () => new Promise(resolve => requests.push(resolve)) };
  const fire = createFire({ doc, wakeLock });
  fire.start();
  fire.start();
  assert.equal(requests.length, 1);
  await fire.fullscreen();
  assert.ok(doc.fullscreenElement === doc.documentElement);
  fire.stop();
  let releases = 0;
  requests.shift()({ async release() { releases++; } });
  await Promise.resolve();
  assert.equal(releases, 1);
  assert.ok(!doc.fullscreenElement);
  doc.fullscreenElement = doc.documentElement;
  fire.start();
  requests.shift()({ async release() { releases++; } });
  await Promise.resolve();
  fire.dispose();
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.ok(doc.fullscreenElement === doc.documentElement);
  assert.equal(requests.length, 0);
  assert.equal(releases, 2);
});

test('本地噼啪、交互声与分段乐句服从声音及音乐开关，离开时全部停止', async () => {
  const { createHouseAudio } = await import('../src/season/xmas/house/audio.js');
  const starts = [], stops = [];
  let music = false, enabled = true;
  const node = { connect() {}, disconnect() {} };
  const context = {
    state: 'running', currentTime: 1, sampleRate: 22050,
    createBuffer: (_, size) => ({ getChannelData: () => new Float32Array(size) }),
    createBufferSource: () => ({
      ...node, playbackRate: {}, start(at) { starts.push(at); }, stop(at) { stops.push(at); },
    }),
    createGain: () => ({ ...node, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }),
  };
  const audio = createHouseAudio({
    state: () => ({ music }),
    citySfxOutput(unlock, id) {
      assert.equal(id, 'xmas-house');
      return enabled && { context, destination: node };
    },
  });
  audio.play('firstTune');
  assert.equal(starts.length, 0);
  audio.update(.1, 5000);
  assert.ok(starts.length > 0);
  for (const name of ['poke', 'paper', 'glass', 'wood', 'straw', 'metal', 'bell', 'plug', 'thump', 'click', 'pencil']) {
    const count = starts.length;
    audio.play(name);
    assert.ok(starts.length > count, name);
  }
  music = true;
  audio.play('firstTune');
  audio.play('lastTune');
  const count = starts.length;
  audio.play('midnight');
  assert.equal(starts.length - count, 13, '八音盒让出声部，屋顶七串铃、四个和音与两声脚步完整响起');
  audio.play('firstTune');
  audio.play('lastTune');
  assert.ok(starts.length >= count + 13);
  enabled = false;
  const played = starts.length;
  audio.play('click');
  assert.equal(starts.length, played);
  audio.dispose();
  assert.ok(stops.length >= played);
});
