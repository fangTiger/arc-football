import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pitchTarget, edgePath, createPassMap } from '../src/graph/pass-map.js';
import { installDom, Element } from './helpers/dom.mjs';
import { aggregate } from '../src/graph/aggregate.js';
import { setLang } from '../src/i18n.js';
const a = '0x' + '1'.repeat(40), b = '0x' + '2'.repeat(40);

test('球场目标复用阵型并镜像，场外位于边线外', () => {
  const teal = pitchTarget({ team: 0, idx: 0 }), orange = pitchTarget({ team: 1, idx: 0 });
  assert.ok(teal.x < 0); assert.equal(teal.x, -orange.x); assert.equal(teal.y, -orange.y);
  assert.ok(Math.abs(pitchTarget({ team: null }).y) >= 185);
  assert.equal(teal.x, -240);
});

function crowdedGraph(count = 67) {
  return aggregate(Array.from({ length: count - 1 }, (_, i) => ({ from: a, to: '0x' + (i + 100).toString(16).padStart(40, '0'), amount: 1e6, hash: '0x' + i.toString(16).padStart(64, '0'), idx: i, block: 1 })), a);
}
function view(root) {
  const viewport = root.children[0].children[1];
  const [, x, y, zoom] = (viewport.getAttribute('transform') || '').match(/translate\(([^,]+),([^\)]+)\) scale\(([^\)]+)\)/) || [];
  return { viewport, x: Number(x), y: Number(y), zoom: Number(zoom) };
}

test('67 个节点自动适配视野，包含半径、地址与边距，小图不放大', () => {
  installDom(); const root = new Element('div'), map = createPassMap(root);
  map.setGraph(crowdedGraph());
  const { viewport, x, y, zoom } = view(root);
  assert.ok(zoom >= 0.35 && zoom < 1);
  for (const [i, n] of map.state().nodes.entries()) {
    const r = Number(viewport.children[2].children[i].children[0].getAttribute('r'));
    assert.ok(r <= 15);
    assert.ok((n.x - 36) * zoom + x >= -264);
    assert.ok((n.x + 36) * zoom + x <= 264);
    assert.ok((n.y - r - 14) * zoom + y >= -194);
    assert.ok((n.y + r + 18) * zoom + y <= 194);
  }
  assert.equal(root.children[0].getAttribute('data-dense'), 'true');
  map.setGraph(crowdedGraph(2)); assert.equal(view(root).zoom, 1);
});

test('手动滚轮、空白平移及双指后停止适配，新图或切布局恢复', () => {
  for (const gesture of ['wheel', 'pan', 'pinch']) {
    installDom(); const root = new Element('div'), map = createPassMap(root);
    const graph = crowdedGraph(); map.setGraph(graph);
    const svg = root.children[0], node = svg.children[1].children[2].children[1];
    if (gesture === 'wheel') svg.fire('wheel', { clientX: 250, clientY: 190, deltaY: -100 });
    else {
      svg.fire('pointerdown', { clientX: 200, clientY: 190, pointerId: 1 });
      if (gesture === 'pinch') node.fire('pointerdown', { clientX: 300, clientY: 190, pointerId: 2 });
      svg.fire('pointermove', { clientX: 100, clientY: 170, pointerId: 1 });
      svg.fire('pointerup', { pointerId: 1 }); svg.fire('pointerup', { pointerId: 2 });
    }
    const manual = view(root).viewport.getAttribute('transform');
    // 拖动节点触发重新模拟，不能覆盖用户手动选择的视野。
    node.fire('pointerdown', { clientX: 250, clientY: 190, pointerId: 3 });
    svg.fire('pointermove', { clientX: 280, clientY: 210, pointerId: 3 });
    svg.fire('pointerup', { pointerId: 3 });
    assert.equal(view(root).viewport.getAttribute('transform'), manual);
    map.setLayout('pitch'); assert.notEqual(view(root).viewport.getAttribute('transform'), manual);
    svg.fire('wheel', { clientX: 250, clientY: 190, deltaY: -100 });
    map.setGraph(graph); assert.equal(view(root).zoom, 1);
  }
});

test('球场铺满视野，同号位小节点成簇，边默认弱化且悬停高亮', () => {
  installDom(); const root = new Element('div'), map = createPassMap(root), graph = crowdedGraph();
  map.setGraph(graph); map.setLayout('pitch');
  const { viewport } = view(root), pitch = viewport.children[0], edges = viewport.children[1], nodes = viewport.children[2];
  assert.equal(pitch.children[0].getAttribute('fill'), '#0f3d2a');
  assert.equal(Number(pitch.children[0].getAttribute('width')), 500);
  assert.equal(root.children[0].getAttribute('data-layout'), 'pitch');
  assert.equal(view(root).zoom, 1);
  for (const [i, n] of map.state().nodes.entries()) {
    const target = pitchTarget(graph.nodes[i]), r = Number(nodes.children[i].children[0].getAttribute('r'));
    assert.ok(r >= 7 && r <= 10);
    assert.ok(Math.hypot(n.x - target.x, n.y - target.y) < 38);
  }
  assert.equal(edges.children[0].getAttribute('opacity'), '0.25');
  assert.equal(edges.children[0].getAttribute('marker-end'), 'none');
  nodes.children[0].fire('pointerenter'); assert.equal(edges.children[0].getAttribute('opacity'), '0.85');
  nodes.children[0].fire('pointerleave'); assert.equal(edges.children[0].getAttribute('opacity'), '0.25');
  map.setLayout('graph'); assert.match(edges.children[0].getAttribute('marker-end'), /url/);
});
test('双向边使用不同曲线，自转账也产生有限的小环', () => {
  const s = { x: 0, y: 0, r: 12 }, t = { x: 100, y: 0, r: 12 };
  assert.notEqual(edgePath(s, t, true), edgePath(t, s, true));
  assert.match(edgePath(s, s), /C/); assert.doesNotMatch(edgePath(s, s), /NaN|Infinity/);
});
test('图谱不修改聚合数据，语言重绘保留坐标，隐藏停止模拟', () => {
  installDom(); const root = new Element('div');
  const graph = aggregate([{ from: a, to: b, amount: 15, hash: '0x' + 'a'.repeat(64), idx: 0, block: 1 }], a);
  const before = structuredClone(graph), map = createPassMap(root);
  map.setGraph(graph); const pos = map.state().nodes.map(n => [n.x, n.y]);
  setLang('zh'); map.texts(); assert.deepEqual(map.state().nodes.map(n => [n.x, n.y]), pos);
  map.setLayout('pitch'); assert.equal(map.state().layout, 'pitch'); assert.equal(map.state().nodes[0].fx, null);
  map.setVisible(false); assert.equal(map.state().running, false); assert.deepEqual(graph, before);
  setLang('en');
});

test('节点拖拽固定位置，滚轮与从节点开始的双指手势可缩放', () => {
  installDom(); const root = new Element('div'), map = createPassMap(root);
  map.setGraph(aggregate([{ from: a, to: b, amount: 1, hash: '0x' + 'a'.repeat(64), idx: 0, block: 1 }], a));
  const svg = root.children[0], viewport = svg.children[1], layer = viewport.children[2], node = layer.children[1];
  node.fire('pointerdown', { clientX: 250, clientY: 190, pointerId: 1 });
  svg.fire('pointermove', { clientX: 280, clientY: 210, pointerId: 1 });
  assert.ok(Number.isFinite(map.state().nodes[1].fx));
  svg.fire('pointerup', { pointerId: 1 });
  svg.fire('wheel', { clientX: 250, clientY: 190, deltaY: -100 });
  const old = viewport.getAttribute('transform');
  node.fire('pointerdown', { clientX: 200, clientY: 190, pointerId: 2 });
  svg.fire('pointerdown', { clientX: 300, clientY: 190, pointerId: 3 });
  svg.fire('pointermove', { clientX: 350, clientY: 190, pointerId: 3 });
  assert.notEqual(viewport.getAttribute('transform').match(/scale\(([^)]+)\)/)[1], old.match(/scale\(([^)]+)\)/)[1]);
  map.setVisible(false);
});

test('增量更新保留坐标、速度、固定状态与手动视野，新节点从中心附近进入且低能量加热', () => {
  installDom(); const root = new Element('div'), map = createPassMap(root);
  map.setGraph(crowdedGraph(3));
  const svg = root.children[0], node = svg.children[1].children[2].children[1];
  node.fire('pointerdown', { clientX: 250, clientY: 190, pointerId: 1 });
  svg.fire('pointermove', { clientX: 280, clientY: 210, pointerId: 1 }); svg.fire('pointerup', { pointerId: 1 });
  svg.fire('wheel', { clientX: 250, clientY: 190, deltaY: -100 });
  const manual = view(root).viewport.getAttribute('transform'), before = map.state().nodes;
  map.setVisible(false); map.setGraph(crowdedGraph(4), { incremental: true });
  assert.equal(map.state().alpha, 0.3);
  for (const n of before) assert.deepEqual(map.state().nodes.find(v => v.id === n.id), n);
  const added = map.state().nodes.at(-1), center = map.state().nodes[0];
  assert.ok(Math.hypot(added.x - center.x, added.y - center.y) < 20);
  assert.equal(view(root).viewport.getAttribute('transform'), manual);
});

test('球场增量新节点从号位附近进入，被移除的节点淡出后清理', () => {
  installDom(); const root = new Element('div'), map = createPassMap(root);
  map.setGraph(crowdedGraph(3)); map.setLayout('pitch'); map.setVisible(false);
  globalThis.matchMedia = () => ({ matches: false });
  const graph = crowdedGraph(4);
  map.setGraph(graph, { incremental: true });
  const added = map.state().nodes.at(-1), target = pitchTarget(graph.nodes.at(-1));
  assert.ok(Math.hypot(added.x - target.x, added.y - target.y) < 20);
  map.setGraph(crowdedGraph(2), { incremental: true });
  const fading = view(root).viewport.children[3];
  assert.equal(fading.children.length, 2);
  assert.equal(fading.children[0].style.opacity, '0');
  assert.match(fading.children[0].style.transition, /opacity/);
  for (const child of [...fading.children]) child.fire('transitionend', { propertyName: 'opacity' });
  assert.equal(fading.children.length, 0);
});

test('拖拽中增量刷新仍可拖动同一节点，被移除后取消拖拽', () => {
  installDom(); const root = new Element('div'), map = createPassMap(root);
  map.setGraph(crowdedGraph(3)); map.setVisible(false);
  const svg = root.children[0], node = svg.children[1].children[2].children[1];
  node.fire('pointerdown', { clientX: 250, clientY: 190, pointerId: 1 });
  const before = map.state().nodes[1].x;
  map.setGraph(crowdedGraph(4), { incremental: true });
  svg.fire('pointermove', { clientX: 280, clientY: 210, pointerId: 1 });
  assert.ok(map.state().nodes[1].x > before);
  assert.equal(map.state().nodes[1].x, map.state().nodes[1].fx);
  map.setGraph(crowdedGraph(1), { incremental: true });
  assert.doesNotThrow(() => svg.fire('pointermove', { clientX: 290, clientY: 220, pointerId: 1 }));
});

test('ResizeObserver 更新可视比例并只适配一次，之后保留手动视野', () => {
  installDom(); let callback, observed;
  const previous = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { constructor(fn) { callback = fn; } observe(node) { observed = node; } };
  const root = new Element('div'), map = createPassMap(root), graph = crowdedGraph(67);
  try {
    map.setGraph(graph); const svg = root.children[0];
    assert.equal(observed, root);
    svg.getBoundingClientRect = () => ({ width: 900, height: 450, left: 0, top: 0 });
    callback(); assert.equal(svg.getAttribute('viewBox'), '-420 -210 840 420');
    svg.getBoundingClientRect = () => ({ width: 450, height: 900, left: 0, top: 0 });
    map.resize(); assert.equal(svg.getAttribute('viewBox'), '-105 -210 210 420');
    assert.ok(view(root).zoom <= 1);
    svg.fire('wheel', { clientX: 100, clientY: 100, deltaY: -100 });
    const manual = view(root).viewport.getAttribute('transform');
    map.setVisible(false); map.setGraph(graph, { incremental: true });
    assert.equal(view(root).viewport.getAttribute('transform'), manual);
    assert.equal(map.state().running, false);
  } finally { map.setVisible(false); globalThis.ResizeObserver = previous; }
});

test('截止只改变外观，两布局坐标、模拟能量不变；隐藏节点不可操作，增量重应用', async () => {
  const { buildTimeline, cutoffState } = await import('../src/graph/timeline.js');
  for (const layout of ['graph', 'pitch']) {
    installDom(); let clicked = 0; const root = new Element('div'), map = createPassMap(root, { onNode: () => clicked++ });
    const rows = [{ from: a, to: b, block: 100, hash: 'a', idx: 0, amount: 1 }, { from: a, to: '0x' + '3'.repeat(40), block: 200, hash: 'b', idx: 0, amount: 10 }];
    const graph = aggregate(rows, a); map.setGraph(graph); map.setLayout(layout);
    const before = map.state(), state = cutoffState(buildTimeline(rows, a, { nodes: graph.nodes }), 100);
    assert.equal(typeof map.setCutoff, 'function'); map.setCutoff(state);
    assert.deepEqual(map.state(), before);
    const layer = root.children[0].children[1], hidden = layer.children[2].children.find(n => n.getAttribute('data-node') === rows[1].to);
    assert.equal(hidden.getAttribute('opacity'), '0'); assert.equal(hidden.getAttribute('tabindex'), '-1');
    hidden.fire('click'); hidden.fire('keydown', { key: 'Enter' }); assert.equal(clicked, 0);
    layer.children[2].children[0].fire('pointerenter'); assert.equal(hidden.getAttribute('opacity'), '0');
    map.setGraph(graph, { incremental: true }); assert.equal(layer.children[2].children.find(n => n.getAttribute('data-node') === rows[1].to).getAttribute('opacity'), '0');
    map.setCutoff(null); assert.equal(layer.children[2].children[1].getAttribute('opacity'), '1');
    map.setVisible(false);
  }
});

test('新出现节点保持300ms动画类，recent短暂高亮，减少动态效果直接显示', async () => {
  const { buildTimeline, cutoffState } = await import('../src/graph/timeline.js');
  for (const reduced of [false, true]) {
    installDom(); globalThis.matchMedia = () => ({ matches: reduced });
    const root = new Element('div'), map = createPassMap(root); map.setVisible(false);
    const rows = [{ from: a, to: b, block: 100, hash: 'a', idx: 0, amount: 1 }], graph = aggregate(rows, a);
    map.setGraph(graph); const data = buildTimeline(rows, a, { nodes: graph.nodes });
    map.setCutoff(cutoffState(data, 99)); map.setCutoff(cutoffState(data, 100));
    const layer = root.children[0].children[1], node = layer.children[2].children[1], edge = layer.children[1].children[0];
    assert.equal(node.classList.contains('pass-appearing'), !reduced); assert.equal(edge.classList.contains('pass-recent'), true);
    map.setCutoff(cutoffState(data, 101));
    assert.equal(node.classList.contains('pass-appearing'), !reduced); assert.equal(edge.classList.contains('pass-recent'), false);
    assert.equal(node.getAttribute('opacity'), '1');
  }
});
