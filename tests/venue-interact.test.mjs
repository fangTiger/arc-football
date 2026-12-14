import assert from 'node:assert/strict';
import { same } from './helpers/same.mjs';
import test from 'node:test';
import * as THREE from 'three';

async function setup({ reduced = false, resolve, dragCamera, occludeFacility = false, ambient } = {}) {
  const { createPicker } = await import('../src/venue/interact.js');
  const frames = new Map(), tips = new Set(), selected = [];
  let nextFrame = 0, time = 0, active = true;
  const view = {
    requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); },
    matchMedia: () => ({ matches: reduced }),
    performance: { now: () => time },
  };
  const canvas = Object.assign(new EventTarget(), {
    style: { cursor: 'crosshair' },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    ownerDocument: {
      defaultView: view,
      createElement: () => ({ style: {}, remove() { tips.delete(this); } }),
      body: { append(tip) { tips.add(tip); } },
    },
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 20);
  camera.position.z = 5;
  const root = new THREE.Group();
  root.userData.pick = true;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  root.add(mesh);
  scene.add(root);
  const background = new THREE.Mesh(mesh.geometry, mesh.material);
  background.position.z = 2;
  if (!occludeFacility) background.raycast = () => {};
  scene.add(background);
  if (ambient) scene.add(ambient.group);
  const picker = createPicker({ canvas, camera, targets: () => scene.children.filter(item =>
    item !== ambient?.group && !item.userData.target && (!occludeFacility || item !== background)), resolve, dragCamera,
    facilityBlockers: occludeFacility ? [background] : [],
    ambientBlockers: ambient?.pickBlockers,
    isActive: () => active, onSelect: item => { selected.push(item); picker.setSelected(item); } });
  const event = (type, x = 50, y = 50) => canvas.dispatchEvent(Object.assign(new Event(type), {
    clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'mouse', isPrimary: true,
  }));
  function frame(at = time + 16) {
    time = at;
    for (const [id, fn] of [...frames]) { frames.delete(id); fn(time); }
  }
  return { canvas, camera, scene, root, mesh, background, picker, tips, frames, selected, event, frame,
    deactivate: () => { active = false; }, activate: () => { active = true; } };
}

test('悬停仅提亮可点根，离开复原且不改共享材质', async () => {
  const { canvas, scene, root, mesh, background, tips, picker, event, frame } = await setup();
  event('pointermove', 2);
  event('pointermove');
  assert.equal(canvas.style.cursor, 'crosshair');
  frame();
  assert.equal(canvas.style.cursor, 'pointer');
  assert.equal([...tips][0].textContent, 'Click for details');
  assert.equal([...tips][0].style.pointerEvents, 'none');
  same(mesh.material, background.material, '应共用背景材质');
  assert.equal(root.children.length, 1);
  assert.equal(scene.children.length, 3);
  event('pointerleave');
  assert.equal(canvas.style.cursor, 'crosshair');
  assert.equal([...tips][0].hidden, true);
  assert.equal(scene.children.length, 2);
  picker.dispose();
});

test('超过五像素的拖动即使回到起点也不打开详情', async () => {
  const { event, selected, picker } = await setup();
  event('pointerdown'); event('pointermove', 70); event('pointerup');
  event('pointerdown'); event('pointerup', 70);
  assert.equal(selected.length, 0);
  event('pointerdown'); event('pointerup', 55);
  assert.equal(selected.length, 1);
  picker.dispose();
});

test('点击回弹在约 180 毫秒恢复，选中保留到关闭', async () => {
  const { event, frame, scene, root, selected, picker } = await setup();
  event('pointerdown'); event('pointerup');
  same(selected, [root], '应选中根对象');
  frame(90);
  assert.ok(Math.abs(root.scale.x - 1.12) < .001);
  event('pointerleave');
  frame(181);
  assert.equal(root.scale.x, 1);
  assert.equal(scene.children.length, 3);
  picker.setSelected(null);
  assert.equal(scene.children.length, 2);
  picker.dispose();
});

test('背景不可拾取，挂起与销毁清理提示、反馈和监听', async () => {
  const { canvas, scene, root, event, frame, deactivate, selected, picker, tips, frames } = await setup({ reduced: true });
  root.visible = false;
  event('pointermove'); frame();
  event('pointerdown'); event('pointerup');
  assert.equal(canvas.style.cursor, 'crosshair');
  assert.equal(selected.length, 0);
  root.visible = true;
  event('pointermove'); frame();
  event('pointerdown'); event('pointerup'); frame();
  assert.equal(root.scale.x, 1);
  deactivate(); frame();
  assert.equal(canvas.style.cursor, 'crosshair');
  assert.equal(scene.children.length, 2);
  picker.dispose();
  assert.equal(tips.size, 0);
  assert.equal(frames.size, 0);
  event('pointermove');
  assert.equal(frames.size, 0);
});

test('转场暂时隐藏选中光，恢复时仍绑定原详情', async () => {
  const { event, frame, scene, picker, deactivate, activate } = await setup({ reduced: true });
  event('pointerdown'); event('pointerup');
  assert.equal(scene.children.length, 3);
  deactivate(); frame();
  assert.equal(scene.children.length, 2);
  activate(); frame();
  assert.equal(scene.children.length, 3);
  picker.dispose();
});

test('被挡住的空屏幕不让射线继续选中后方机身', async () => {
  const { scene, mesh, picker, event, selected } = await setup({
    resolve: hit => hit.object.userData.blocked ? { blocked: true } : hit.object.parent,
  });
  const blocker = new THREE.Mesh(mesh.geometry, mesh.material);
  blocker.position.z = 2;
  blocker.userData.blocked = true;
  scene.add(blocker);
  event('pointerdown'); event('pointerup');
  assert.equal(selected.length, 0);
  picker.dispose();
});

test('合批只提亮命中的实例，槽位换记录时取消高亮', async () => {
  const { pickTarget } = await import('../src/venue/interact.js');
  let record = { id: 'first' };
  const { scene, root, mesh, event, frame, picker } = await setup({
    reduced: true, resolve: hit => pickTarget(hit, record),
  });
  root.removeFromParent();
  const batch = new THREE.InstancedMesh(mesh.geometry, mesh.material, 2);
  batch.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 0));
  batch.setMatrixAt(1, new THREE.Matrix4().makeTranslation(2, 0, 0));
  scene.add(batch);
  event('pointerdown'); event('pointerup');
  const glow = scene.children.find(item => item.userData.target);
  assert.equal(glow.children.length, 1);
  assert.equal(glow.children[0].isInstancedMesh, undefined);
  assert.equal(glow.userData.target.instanceId, 0);
  record = { id: 'second' };
  frame();
  assert.ok(glow.parent === null, '光晕应已移除');
  picker.dispose();
});

test('拖动偏移镜头，松手后恢复原机位', async () => {
  const { camera, event, picker } = await setup({ dragCamera: true });
  const original = camera.quaternion.clone();
  event('pointerdown'); event('pointermove', 70);
  picker.beforeCameraUpdate();
  picker.afterCameraUpdate(1 / 60);
  assert.ok(camera.quaternion.angleTo(original) > .02);
  event('pointerup', 70);
  picker.beforeCameraUpdate();
  picker.afterCameraUpdate(2);
  assert.ok(camera.quaternion.equals(original));
  picker.dispose();
});

test('固定设施作为后备命中，动画物件穿过时保持可选', async () => {
  const { pickTarget } = await import('../src/venue/interact.js');
  const { scene, root, mesh, picker, event, selected } = await setup({
    reduced: true,
    resolve: hit => hit.object.userData.facility
      ? { ...pickTarget(hit, 'facility'), fallback: true }
      : pickTarget(hit, 'transaction'),
  });
  const facility = new THREE.Mesh(mesh.geometry, mesh.material);
  facility.userData.facility = true;
  facility.position.z = 2;
  scene.add(facility);
  event('pointerdown'); event('pointerup');
  assert.equal(selected.at(-1)?.value, 'transaction');
  root.visible = false;
  event('pointerdown'); event('pointerup');
  assert.equal(selected.at(-1)?.value, 'facility');
  picker.dispose();
});

test('补充设施不覆盖原有固定入口，且背景人物只遮挡补充设施', async () => {
  const { createFacilityHits, pickTarget } = await import('../src/venue/interact.js');
  let hits, report = true;
  const { scene, root, background, event, selected, picker } = await setup({
    reduced: true, occludeFacility: true,
    resolve: hit => hits.resolve(hit) ?? { ...pickTarget(hit, report ? 'report' : 'transaction'), fallback: report },
  });
  hits = createFacilityHits(scene, [{ key: 'note', bounds: [[0, 0, 1, 1, 1, .1]] }]);
  const click = () => { event('pointerdown'); event('pointerup'); };
  click();
  assert.equal(selected.at(-1)?.value, 'report');
  report = false;
  click();
  assert.equal(selected.at(-1)?.value, 'transaction');
  root.visible = false;
  click();
  assert.equal(selected.length, 2, '背景人物应遮住后方的补充设施');
  background.visible = false;
  click();
  assert.equal(selected.at(-1)?.value.key, 'note');
  picker.dispose();
  hits.dispose();
});

test('可见且未避让的路人只遮挡身后的设施', async () => {
  const { createAmbient, walk, work } = await import('../src/venue/ambient.js');
  const { pickTarget } = await import('../src/venue/interact.js');
  let visible = true, yields = false, x = 2;
  const model = add => [add('box', 0, 0, 0, 1, 1, 1, '#ffffff')];
  const ambient = createAmbient({ minimum: 3, minimumTraffic: 1,
    blocked: () => yields ? 'yield' : false,
    actors: [
      { seat: true, model, loop: [work('wait', [0, 0, 2.6], 0)] },
      { model, pose: () => ({ at: [x, 0, 2], yaw: 0 }), visible: () => visible },
      { model, loop: [walk([0, 0, 2], [0, 0, 2.5])], phase: 0, visible: () => !visible },
      { prop: 'car', loop: [work('wait', [0, -.58, 3], 0)] },
    ],
  });
  const { canvas, root, event, frame, selected, picker } = await setup({
    ambient, reduced: true,
    resolve: hit => ({ ...pickTarget(hit, 'facility', hit.object.parent), fallback: true }),
  });
  const hover = () => { event('pointermove'); frame(); };
  const click = () => { event('pointerdown'); event('pointerup'); };
  ambient.update(0, 1000);
  hover(); click();
  assert.equal(canvas.style.cursor, 'pointer');
  assert.equal(selected.length, 1, '车辆和由场所单独拾取的席位角色不应遮挡');

  x = 0;
  ambient.update(0, 1016);
  hover(); click();
  assert.equal(canvas.style.cursor, 'crosshair', '路人移动后应挡住后方设施的悬停');
  assert.equal(selected.length, 1, '点击路人不应选中其身后的设施');

  root.position.z = 3;
  hover(); click();
  assert.equal(selected.length, 2, '路人前方的设施仍可点击');

  root.position.z = 0;
  visible = false;
  yields = true;
  ambient.update(0, 1032);
  hover(); click();
  assert.equal(canvas.style.cursor, 'pointer');
  assert.equal(selected.length, 3, '隐藏或避让的路人不挡住设施');
  picker.dispose();
  ambient.dispose();
});
