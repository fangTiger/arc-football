import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildCityscape } from '../src/minigames/beat/cityscape.js';

function installCanvas(t) {
  const previousDocument = globalThis.document;
  const gradient = { addColorStop() {} };
  const context = new Proxy({}, {
    get: (_, key) => key.endsWith('Gradient') ? () => gradient : () => {},
  });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => { globalThis.document = previousDocument; });
}

test('窗灯随强拍变亮，鲸鱼过场亮起整排窗，低闪烁限制亮度变化', t => {
  installCanvas(t);
  const scene = new THREE.Scene();
  const city = buildCityscape(scene, new THREE.BoxGeometry(), new THREE.PlaneGeometry(), 'high');
  const windows = scene.children.find(mesh => mesh.material.emissiveMap);
  const row = scene.children.find(mesh => mesh.isInstancedMesh && mesh.geometry.type === 'PlaneGeometry');

  city.update(0, 0, false, false);
  const idle = windows.material.emissiveIntensity;
  assert.equal(row.visible, false);
  city.update(2, 1, false, false);
  assert.ok(windows.material.emissiveIntensity > idle);
  city.update(2, 1, true, false);
  assert.equal(row.visible, true);
  const bright = row.material.opacity;
  city.update(2, 1, true, true);
  assert.ok(row.material.opacity < bright);
  city.update(2.2, 0, false, true);
  assert.equal(row.visible, false);
  for (const batch of scene.children.filter(mesh => mesh.isInstancedMesh)) {
    assert.ok(batch.count <= batch.instanceMatrix.count);
  }
});

test('夜城高档三角面符合预算，楼宇几何密度随画质递减', t => {
  installCanvas(t);
  const totals = ['high', 'medium', 'low'].map(quality => {
    const scene = new THREE.Scene();
    buildCityscape(scene, new THREE.BoxGeometry(), new THREE.PlaneGeometry(), quality);
    return scene.children.filter(mesh => mesh.isMesh).reduce((total, mesh) => {
      const { index, attributes } = mesh.geometry;
      return total + (index?.count ?? attributes.position.count) / 3 * (mesh.count ?? 1);
    }, 0);
  });
  assert.ok(totals[0] >= 60_000 && totals[0] <= 110_000, JSON.stringify(totals));
  assert.ok(totals[1] < totals[0] * .7 && totals[2] < totals[1] * .6, JSON.stringify(totals));
});

test('高潮段的窗灯更亮，低闪烁将段落亮度变化减半', t => {
  installCanvas(t);
  const scene = new THREE.Scene();
  const city = buildCityscape(scene, new THREE.BoxGeometry(), new THREE.PlaneGeometry(), 'high');
  const windows = scene.children.find(mesh => mesh.material.emissiveMap);
  const delta = reduced => {
    city.update(0, 0, false, reduced, 0);
    const base = windows.material.emissiveIntensity;
    city.update(0, 0, false, reduced, .5);
    return windows.material.emissiveIntensity - base;
  };
  assert.ok(delta(false) > 0);
  assert.ok(Math.abs(delta(true) * 2 - delta(false)) < 1e-9);
});

test('第 1 章音符到达前 0.4 秒点亮对应键帽，按中或 Miss 后熄灭，后续章节不提示', async () => {
  const { keyHints, HINT_LEAD } = await import('../src/minigames/beat/hints.js');
  assert.equal(HINT_LEAD, 0.4);
  const notes = [{ id: 0, t: 3, lane: 1 }, { id: 1, t: 3.2, lane: 4 }, { id: 2, t: 10, lane: 3 }];
  const states = new Map();
  const lit = (time, until = 9) => [...keyHints(notes, states, time, until)];
  assert.deepEqual(lit(2.5), [0, 0, 0, 0, 0]);
  assert.deepEqual(lit(2.6), [0, 1, 0, 0, 0]);
  assert.deepEqual(lit(2.9), [0, 1, 0, 0, 1]);
  states.set(0, 2);
  assert.deepEqual(lit(3), [0, 0, 0, 0, 1]);
  states.set(1, 2);
  assert.deepEqual(lit(3.1), [0, 0, 0, 0, 0]);
  // 第 2 章的音符（到达时间不早于第 1 章结束）不提示。
  assert.deepEqual(lit(9.7), [0, 0, 0, 0, 0]);
  assert.deepEqual(lit(2.9, -Infinity), [0, 0, 0, 0, 0]);
});

test('难度介绍给“简单”标注第一次玩推荐，中英文都有', async () => {
  const { copy } = await import('../src/minigames/beat/copy.js');
  assert.equal(copy.zh.recommended, '第一次玩推荐');
  assert.equal(copy.en.recommended, 'Best for beginners');
});
