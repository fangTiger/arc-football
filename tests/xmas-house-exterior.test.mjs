import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Matrix4, PerspectiveCamera, Ray, Scene, Vector3 } from 'three';
import { installDom, find } from './helpers/dom.mjs';
import { warnOverBudget } from './helpers/render-budget.mjs';
import { createLedgerTree } from '../src/season/xmas/tree.js';
import { createTreeLedger } from '../src/season/xmas/ledger.js';

function setup() {
  installDom();
  const create = document.createElement;
  document.createElement = name => {
    const element = create(name);
    if (name === 'canvas') element.getContext = () => ({
      clearRect() {}, fillRect() {}, fillText() {}, strokeRect() {},
      createRadialGradient() { return { addColorStop() {} }; },
    });
    return element;
  };
  const scene = new Scene(), places = {}, camera = new PerspectiveCamera();
  const labels = new Map();
  const hud = {
    attachSeasonLabel(label) {
      label.onLocalize();
      labels.set(label.id, label);
      return () => labels.delete(label.id);
    },
  };
  let visits = 0;
  const enter = () => { visits++; };
  return { scene, places, camera, hud, labels, enter, visits: () => visits };
}

test('树卡保留账本详情，并提供进屋主按钮', () => {
  const ctx = setup();
  const tree = createLedgerTree({ ...ctx, openSite: () => true, ledger: createTreeLedger() });
  const ray = new Ray(tree.target.clone().add(new Vector3(0, 0, 110)), new Vector3(0, 0, -1));
  assert.ok(tree.pick(ray, Infinity), '树身可拾取');
  assert.ok(!tree.pick(ray, 20), '不拾取被建筑遮住的树身');
  const { card } = ctx.labels.get(undefined);
  assert.match(card.textContent, /Every new light/);
  const button = find(card, element => element.id === 'xmas-tree-enter');
  assert.ok(button && button.textContent === 'Step inside', '树卡缺少进屋主按钮');
  button.onclick();
  assert.equal(ctx.visits(), 1);
  tree.dispose();
});

test('树南小屋校验落点，遮挡时不命中，名签飞近景、悬停卡进屋，退场注销', async () => {
  const { mountExterior } = await import('../src/season/xmas/house/exterior.js');
  const ctx = setup(), target = new Vector3(632, 49, -386);
  let checked = false;
  const world = { seasonSite(x, z, radius) {
    checked = z > target.z && Math.hypot(x - target.x, z - target.z) > radius + 28;
    return checked;
  } };
  const state = { lights: { style: 'warm', path: [] }, topper: null, litAt: 0, on: true };
  const house = mountExterior({ ...ctx, world, tree: { target }, read: () => state });
  assert.ok(checked);
  const place = ctx.places['xmas-house'];
  const ray = new Ray(place.base.clone().add(new Vector3(0, 3, 20)), new Vector3(0, 0, -1));
  assert.ok(!place.pick(ray, 5));
  assert.ok(place.pick(ray, Infinity));
  assert.ok(!Object.keys(ctx.places).includes('xmas-house'), '季节地标不参加常设枚举');
  const label = ctx.labels.get('xmas-house');
  const focused = [];
  ctx.hud.focusSeasonPlace = id => focused.push(id);
  label.el.onclick();
  assert.deepEqual(focused, ['xmas-house'], '名签与其他场所一样先飞到近景');
  find(label.card, element => element.tagName === 'button').onclick();
  assert.equal(ctx.visits(), 1, '悬停卡按钮直接进屋');

  const bulbs = ctx.scene.getObjectByName('house-window-lights');
  const smoke = ctx.scene.getObjectByName('house-chimney-smoke');
  const start = new Matrix4(), end = new Matrix4();
  house.update(0);
  smoke.getMatrixAt(1, start);
  assert.ok(!bulbs.visible);
  state.topper = { style: 'straw', tilt: 0 };
  state.litAt = 1000;
  state.bulbFixed = true;
  house.update(1000);
  smoke.getMatrixAt(1, end);
  assert.ok(!start.equals(end));
  assert.ok(bulbs.visible);
  const warm = new Color(), vintage = new Color();
  bulbs.getColorAt(0, warm);
  state.lights.style = 'vintage';
  house.update(2000);
  bulbs.getColorAt(0, vintage);
  assert.ok(!warm.equals(vintage));
  state.on = false;
  house.update(3000);
  assert.ok(!bulbs.visible);

  state.bankedAt = 3001;
  house.update(4000);
  assert.ok(!smoke.visible, '封炉后城里的烟囱停烟');
  let calls = 0, triangles = 0;
  ctx.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    calls++;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3 * (mesh.count ?? 1);
  });
  warnOverBudget({ calls, triangles }, 8, 20000, '城中小屋');
  house.dispose();
  assert.equal(ctx.scene.children.length, 0);
  assert.ok(!ctx.places['xmas-house'] && !ctx.labels.size);
});

test('季节挂载后模型点击聚焦，同时保留门前悬停卡', async t => {
  const { createCityControls } = await import('../src/world/controls.js');
  const { Element } = await import('./helpers/dom.mjs');
  const { mountExterior } = await import('../src/season/xmas/house/exterior.js');
  const ctx = setup(), dom = new Element('canvas');
  globalThis.window = Object.assign(new Element('window'), { __cityE2E: true });
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 800;
  t.after(() => { delete globalThis.window; delete globalThis.innerWidth; delete globalThis.innerHeight; });
  ctx.places.bridge = { base: new Vector3() };
  const routes = [];
  let actions;
  ctx.hud.focusSeasonPlace = id => actions.select(id);
  const controls = createCityControls({
    ...ctx, go: (id, { focus }) => routes.push([id, focus]), motion: { matches: true }, engine: { renderer: { domElement: dom } },
    hud: { tv: () => false, interact(value) { actions = value; }, hover() {}, touring() {}, labels() {} },
  });
  const house = mountExterior({ ...ctx, world: { seasonSite: () => true },
    tree: { target: new Vector3(632, 49, -386) }, read: () => ({ lights: { style: 'warm' } }) });
  t.after(() => { controls.dispose(); house.dispose(); });
  const place = ctx.places['xmas-house'];
  assert.ok(controls.pose('xmas-house') === place.view);
  const { pos, target } = place.tourView;
  ctx.camera.position.fromArray(pos);
  controls.target.fromArray(target);
  ctx.camera.lookAt(controls.target);
  controls.activate();
  controls.update(.016, 0);
  assert.ok(ctx.camera.position.distanceTo(controls.target) < 40, '门口机位不被常规最小距离推走');
  const pointer = { clientX: 640, clientY: 400, isPrimary: true, pointerType: 'mouse', button: 0 };
  dom.fire('pointermove', pointer);
  controls.update(.016, 16);
  assert.equal(ctx.labels.get('xmas-house').card.hidden, false);
  dom.fire('pointerdown', pointer);
  dom.fire('pointerup', pointer);
  assert.deepEqual(routes, [['map', 'xmas-house']]);
});

test('窗景与室内共用灯色，暖白固定、复古循环、气泡灯双色', async () => {
  const { bulbColor } = await import('../src/season/xmas/house/state.js');
  assert.equal(bulbColor('warm', 0), bulbColor('warm', 7));
  assert.equal(bulbColor('vintage', 0), bulbColor('vintage', 5));
  assert.notEqual(bulbColor('vintage', 0), bulbColor('vintage', 1));
  assert.equal(bulbColor('bubble', 0), bulbColor('bubble', 2));
  assert.notEqual(bulbColor('bubble', 0), bulbColor('vintage', 0));
});
