import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { allEpisodes } from '../src/cinema/catalog.js';
import { createCinemaScene } from '../src/venue/cinema/scene.js';
import { same } from './helpers/same.mjs';

async function setup(t, reduced = false) {
  const gradient = { addColorStop() {} };
  const context = new Proxy({ measureText: text => ({ width: text.length * 12 }) }, {
    get: (target, key) => target[key] ?? (() => gradient),
  });
  t.mock.method(Math, 'random', () => .5);
  for (const [key, value] of Object.entries({
    document: { createElement: () => ({ getContext: () => context }) },
    Image: class {
      naturalWidth = 280;
      naturalHeight = 360;
      async decode() {}
    },
    innerWidth: 1440,
    matchMedia: () => ({ matches: reduced }),
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const room = createCinemaScene(() => {});
  t.after(() => { if (room.scene.children.length) room.dispose(); });
  room.localize();
  await setImmediate();
  let now = 0;
  const advance = dt => {
    now += dt * 1000;
    room.update(dt, now);
    room.scene.updateMatrixWorld(true);
  };
  advance(0);
  const position = mesh => mesh.getWorldPosition(mesh.position.clone());
  const parts = [];
  room.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { x, z } = position(mesh);
    if (Math.abs(Math.abs(x) - 16.35) < .4 && z >= -12.06 && z < -11.3) parts.push(mesh);
  });
  assert.equal(parts.length, 10);
  const art = parts.filter(mesh => mesh.material.alphaTest > 0).sort((a, b) => position(a).x - position(b).x);
  assert.equal(art.length, 2);
  return { room, advance, position, parts, art };
}

function visible(object) {
  for (let node = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

test('放映厅：立牌、两层底座、光斑和名牌退场淡出并在散场后回台', async t => {
  const { room, advance, position, parts, art } = await setup(t);
  const start = parts.map(position);
  const shared = room.scene.children.filter(mesh => mesh.isMesh && mesh.position.z < -15).map(mesh => mesh.material);
  assert.ok(parts.every(mesh => visible(mesh) && !shared.includes(mesh.material)));
  room.setScreening(true);
  advance(.425);
  parts.forEach((mesh, i) => {
    const { x, y } = position(mesh);
    assert.ok(Math.abs(x) > Math.abs(start[i].x) + 1 && y < start[i].y, '退场时全部部件外滑并下沉');
    assert.ok(mesh.material.opacity > 0 && mesh.material.opacity < 1 && mesh.material.transparent);
  });
  assert.ok(shared.every(material => material.opacity === 1));
  advance(.4);
  assert.ok(parts.every(mesh => !visible(mesh)), '过渡末段全部部件已隐藏');
  advance(4);
  assert.ok(parts.every(mesh => !visible(mesh)), '稳定放映期间保持隐藏');
  room.setScreening(false);
  advance(.425);
  assert.ok(parts.every(mesh => visible(mesh) && mesh.material.opacity > 0 && mesh.material.opacity < 1));
  advance(.425);
  assert.ok(parts.every(mesh => visible(mesh) && mesh.material.opacity === 1));
  const onStage = art.map(mesh => mesh.position.y);
  advance(.19);
  assert.ok(art.every((mesh, i) => mesh.position.y > onStage[i] + .08), '回到台前后小跳');
});

test('放映厅：减少动态效果时立即隐藏和显示，选中节目也保持静止', async t => {
  const { room, advance, parts, art } = await setup(t, true);
  const start = art.map(mesh => [mesh.position.y, mesh.scale.y, mesh.rotation.z]);
  const frames = art.map(mesh => mesh.material.map);
  room.select(allEpisodes[0]);
  await setImmediate();
  advance(.6);
  assert.deepEqual(art.map(mesh => [mesh.position.y, mesh.scale.y, mesh.rotation.z]), start);
  same(art.map(mesh => mesh.material.map), frames);
  room.setScreening(true);
  assert.ok(parts.every(mesh => !visible(mesh)), '开演时立即隐藏');
  advance(1);
  room.setScreening(false);
  assert.ok(parts.every(mesh => visible(mesh) && mesh.material.opacity === 1), '散场时立即显示');
  advance(.19);
  assert.deepEqual(art.map(mesh => [mesh.position.y, mesh.scale.y, mesh.rotation.z]), start);
});

test('放映厅：机位静止时两位主持仍错开呼吸、摇摆和小动作', async t => {
  const { advance, position, art } = await setup(t);
  const start = art.map(position);
  const heights = art.map(mesh => mesh.scale.y);
  const peak = [0, 0];
  const gestureAt = [null, null];
  for (let frame = 1; frame <= 170; frame++) {
    advance(.05);
    art.forEach((mesh, i) => {
      const displacement = position(mesh).distanceTo(start[i]);
      peak[i] = Math.max(peak[i], Math.abs(mesh.scale.y - heights[i]));
      assert.ok(displacement < .4 && Math.abs(mesh.rotation.z) < .15, '待机幅度应轻微');
      if (displacement > .12 || Math.abs(mesh.rotation.z) > .05) gestureAt[i] ??= frame * .05;
    });
  }
  assert.ok(peak.every(value => value > .02), '机位静止后仍会呼吸');
  assert.ok(gestureAt.every(time => time >= 4 && time <= 7.5), '两人都有间隔小动作');
  assert.ok(Math.abs(gestureAt[0] - gestureAt[1]) > .5, '小动作错开');
});

test('放映厅：选节目后朝巨幕侧倾并短暂换表情，复用表情贴图且离场释放', async t => {
  const { room, advance, parts, art } = await setup(t);
  const rest = art.map(mesh => mesh.material.map);
  room.select(allEpisodes[0]);
  await setImmediate();
  advance(.6);
  assert.ok(art[0].rotation.z < -.045 && art[1].rotation.z > .045, '两人朝屏幕中心侧倾');
  const smile = art.map(mesh => mesh.material.map);
  assert.ok(smile.every((map, i) => map && map !== rest[i]), '切换到开心表情');
  advance(.65);
  same(art.map(mesh => mesh.material.map), rest);
  room.select(allEpisodes[1]);
  advance(.6);
  same(art.map(mesh => mesh.material.map), smile);
  const resources = new Set([...rest, ...smile, ...parts.map(mesh => mesh.material)]);
  let disposed = 0;
  for (const resource of resources) resource.addEventListener('dispose', () => disposed++);
  room.dispose();
  assert.equal(disposed, resources.size);
});
