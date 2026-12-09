// 传球网络图：d3 只算坐标，SVG 负责渲染和交互。
import { forceSimulation, forceManyBody, forceLink, forceCollide, forceX, forceY, forceCenter } from 'd3-force';
import { TEAM } from '../config.js';
import { FORM } from '../render/players.js';
import { roleShort } from '../match/rules.js';
import { shortA, fmtUsd } from '../ui/format.js';
import { t } from '../i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
};
const total = n => n.sent.amount + n.received.amount;
const radius = n => 11 + Math.min(10, Math.log1p(total(n)) * 0.9);
const label = n => n.other ? t('otherN', { n: n.otherCount }) : n.team == null ? t('outside') : roleShort(n.idx);
const identity = n => n.team == null ? label(n) : t('lookupSeat', { team: t('team' + n.team), n: n.idx, role: t('role_' + n.role) });
let serial = 0;

/** 放大阵型以铺满草皮；橙队与比赛里的球员相同地镜像。 */
export function pitchTarget(n) {
  if (n.team == null) return { x: n.other ? 72 : -72, y: 185 };
  const [x, y] = FORM[n.idx], sign = n.team ? -1 : 1;
  return { x: x * 5 * sign, y: y * 5 * sign };
}

/** 在圆周处截断边，反向边沿各自方向弯向左侧；自转账画小环。 */
export function edgePath(s, t2, curved = false) {
  const dx = t2.x - s.x, dy = t2.y - s.y, d = Math.hypot(dx, dy);
  if (d < 0.01) {
    const r = s.r || 12;
    return `M${s.x - r / 2},${s.y - r} C${s.x - r * 3},${s.y - r * 4} ${s.x + r * 3},${s.y - r * 4} ${s.x + r / 2},${s.y - r}`;
  }
  const bend = curved ? Math.min(38, d * 0.22) : 0;
  const cx = (s.x + t2.x) / 2 - dy / d * bend, cy = (s.y + t2.y) / 2 + dx / d * bend;
  const ds = Math.hypot(cx - s.x, cy - s.y), dt = Math.hypot(t2.x - cx, t2.y - cy);
  const sx = s.x + (cx - s.x) / ds * (s.r || 12), sy = s.y + (cy - s.y) / ds * (s.r || 12);
  const tx = t2.x - (t2.x - cx) / dt * ((t2.r || 12) + 4), ty = t2.y - (t2.y - cy) / dt * ((t2.r || 12) + 4);
  return `M${sx},${sy} Q${cx},${cy} ${tx},${ty}`;
}

export function createPassMap(container, { onNode, onEdge, presentation } = {}) {
  const svg = svgEl('svg', { viewBox: '-280 -210 560 420', class: 'pass-map', role: 'group' });
  const defs = svgEl('defs'), markerId = `pass-arrow-${++serial}`;
  const marker = svgEl('marker', { id: markerId, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: presentation ? 8 : 5, markerHeight: presentation ? 8 : 5,
    markerUnits: presentation ? 'userSpaceOnUse' : 'strokeWidth', orient: 'auto-start-reverse' });
  marker.append(svgEl('path', { d: 'M0,0 L10,5 L0,10 Z', fill: '#a4b4c5' })); defs.append(marker);
  const viewport = svgEl('g'), pitch = svgEl('g', { class: 'pass-pitch' });
  pitch.append(svgEl('rect', { x: -250, y: -160, width: 500, height: 320, fill: '#0f3d2a' }));
  for (const x of [-150, 50]) pitch.append(svgEl('rect', { x, y: -160, width: 100, height: 320, fill: '#164b35' }));
  const markings = svgEl('g', { fill: 'none', stroke: '#d8f5e8', opacity: 0.7, 'stroke-width': 1.5 });
  markings.append(svgEl('rect', { x: -250, y: -160, width: 500, height: 320 }), svgEl('path', { d: 'M0,-160V160 M-250,-90H-175V90H-250 M250,-90H175V90H250' }), svgEl('circle', { r: 45.75 }), svgEl('circle', { r: 2, fill: '#d8f5e8' }));
  pitch.append(markings);
  const edgeLayer = svgEl('g'), nodeLayer = svgEl('g'), fadeLayer = svgEl('g', { 'pointer-events': 'none', 'aria-hidden': 'true' }); viewport.append(pitch, edgeLayer, nodeLayer, fadeLayer); svg.append(defs, viewport);
  const legend = document.createElement('div'); legend.className = 'pass-legend'; container.append(svg, legend);
  let nodes = [], edges = [], nodeEls = [], edgeEls = [], layout = 'graph', visible = true, running = false;
  let cutoff = null;
  let viewWidth = 560, viewHeight = 420;
  let zoom = 1, pan = { x: 0, y: 0 }, drag = null, moved = false, autoFit = true, ticks = 0;
  const pointers = new Map(); let pinch = null;
  const simulation = forceSimulation([]).stop().on('tick', () => { draw(); if (++ticks % 12 === 0) fitView(); }).on('end', () => { draw(); fitView(); running = false; });
  const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function draw() {
    for (let i = 0; i < nodes.length; i++) nodeEls[i]?.setAttribute('transform', `translate(${nodes[i].x},${nodes[i].y})`);
    for (let i = 0; i < edges.length; i++) edgeEls[i]?.setAttribute('d', edgePath(edges[i].source, edges[i].target, edges[i].curved));
  }
  function fitView() {
    if (!autoFit || !nodes.length) return;
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const n of nodes) {
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
      // 地址缩写预留半宽 36；上下同时包含描边和中心足球标记。
      const halfWidth = Math.max(layout === 'graph' && n.address ? 36 : n.r + 3, n.center ? n.r + 14 : 0);
      left = Math.min(left, n.x - halfWidth); right = Math.max(right, n.x + halfWidth);
      top = Math.min(top, n.y - n.r - 14); bottom = Math.max(bottom, n.y + n.r + (layout === 'graph' ? 18 : 3));
    }
    if (!Number.isFinite(left)) return;
    if (layout === 'pitch') { left = Math.min(left, -251); right = Math.max(right, 251); top = Math.min(top, -161); bottom = Math.max(bottom, 161); }
    zoom = Math.max(0.35, Math.min(presentation?.maxZoom ?? 1, (viewWidth - 32) / (right - left), (viewHeight - 32) / (bottom - top)));
    pan = { x: -(left + right) / 2 * zoom, y: -(top + bottom) / 2 * zoom }; transform();
  }
  function resetView() {
    autoFit = true; ticks = 0; zoom = 1; pan = { x: 0, y: 0 }; transform();
  }
  function warm(alpha = 0.85) {
    simulation.alpha(alpha);
    if (!visible) { simulation.stop(); running = false; return; }
    if (reduced()) {
      simulation.stop();
      for (let i = 0; i < 350 && simulation.alpha() >= simulation.alphaMin(); i++) simulation.tick();
      draw(); fitView(); running = false;
    } else { running = true; simulation.restart(); }
  }
  function forces(incremental = false) {
    if (!incremental) for (const n of nodes) { n.fx = layout === 'graph' && n.center ? 0 : null; n.fy = layout === 'graph' && n.center ? 0 : null; }
    const isPitch = layout === 'pitch'; pitch.setAttribute('visibility', isPitch ? 'visible' : 'hidden');
    svg.setAttribute('data-layout', layout); svg.setAttribute('data-dense', nodes.length > 40);
    nodes.forEach((n, i) => {
      n.r = isPitch ? 7 + Math.min(3, Math.log1p(total(n)) * 0.2) : nodes.length > 40 ? 8 + Math.min(7, Math.log1p(total(n)) * 0.5) : radius(n);
      nodeEls[i].children[0].setAttribute('r', n.r); nodeEls[i].children[2].setAttribute('y', n.r + 14);
      if (n.center) { nodeEls[i].children[4].setAttribute('x', n.r - 2); nodeEls[i].children[4].setAttribute('y', -n.r + 2); }
    });
    edgeEls.forEach(e => e.setAttribute('marker-end', isPitch ? 'none' : `url(#${markerId})`)); highlight(null);
    simulation.force('charge', isPitch ? null : forceManyBody().strength(-180))
      .force('link', isPitch ? null : forceLink(edges).id(n => n.id).distance(105).strength(0.35))
      .force('collide', forceCollide(n => n.r + (isPitch ? 2 : 12)).iterations(3))
      .force('x', forceX(n => isPitch ? pitchTarget(n).x : 0).strength(isPitch ? 0.95 : 0.035))
      .force('y', forceY(n => isPitch ? pitchTarget(n).y : 0).strength(isPitch ? 0.95 : 0.035))
      .force('center', isPitch ? null : forceCenter(0, 0));
    warm(incremental ? 0.3 : 0.85); fitView();
  }
  function highlight(id) {
    edges.forEach((e, i) => edgeEls[i].setAttribute('opacity', !id ? (layout === 'pitch' ? 0.25 : 0.85) : e.source.id === id || e.target.id === id ? 0.85 : 0.12));
    nodes.forEach((n, i) => nodeEls[i].setAttribute('opacity', !id || n.id === id || edges.some(e => (e.source.id === id && e.target.id === n.id) || (e.target.id === id && e.source.id === n.id)) ? 1 : 0.25));
    applyCutoff(false);
  }
  // 截止只更新 SVG 属性，不接触模拟器、节点半径缓存或布局坐标。
  function applyCutoff(animate = true) {
    nodes.forEach((n, i) => {
      const g = nodeEls[i], value = cutoff?.nodes.get(n.id), shown = !cutoff || !!value?.visible;
      const appeared = g.getAttribute('aria-hidden') === 'true' && shown;
      g.setAttribute('aria-hidden', String(!shown)); g.setAttribute('tabindex', shown ? 0 : -1);
      g.style.pointerEvents = shown ? '' : 'none';
      if (!shown) g.setAttribute('opacity', 0); else if (animate) g.setAttribute('opacity', 1);
      if (!shown || reduced()) g.classList.remove('pass-appearing');
      else if (appeared && animate) g.classList.add('pass-appearing');
      const amount = cutoff ? value?.amount ?? 0 : total(n);
      const r = layout === 'pitch' ? 7 + Math.min(3, Math.log1p(amount) * 0.2) : nodes.length > 40 ? 8 + Math.min(7, Math.log1p(amount) * 0.5) : 11 + Math.min(10, Math.log1p(amount) * 0.9);
      g.children[0].setAttribute('r', r); g.children[2].setAttribute('y', r + 14);
      if (n.center) { g.children[4].setAttribute('x', r - 2); g.children[4].setAttribute('y', -r + 2); }
    });
    edges.forEach((e, i) => {
      const g = edgeEls[i], value = cutoff?.edges.get(e.id), shown = !cutoff || !!value?.visible;
      g.setAttribute('aria-hidden', String(!shown)); g.setAttribute('tabindex', shown ? 0 : -1);
      g.style.pointerEvents = shown ? '' : 'none';
      if (!shown) g.setAttribute('opacity', 0); else if (animate) g.setAttribute('opacity', layout === 'pitch' ? 0.25 : 0.85);
      g.setAttribute('stroke-width', 1 + Math.min(6, Math.log1p(cutoff ? value?.amount ?? 0 : e.amount) * 0.5));
      g.classList.toggle('pass-recent', shown && !!value?.recent);
    });
  }
  function setCutoff(state) { cutoff = state; applyCutoff(); }
  function activate(e, fn) {
    const run = () => { if (e.getAttribute('aria-hidden') !== 'true') fn(); }; e.addEventListener('click', ev => { ev.stopPropagation(); if (!moved) run(); }); e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); run(); } }); }
  function setGraph(graph, { incremental = false } = {}) {
    simulation.stop(); running = false;
    if (!incremental) resetView();
    const old = new Map(nodes.map(n => [n.id, n])), incoming = new Set(graph.nodes.map(n => n.id));
    fadeLayer.replaceChildren();
    if (incremental && !reduced()) nodes.forEach((n, i) => {
      if (incoming.has(n.id)) return;
      const ghost = nodeEls[i]; ghost.setAttribute('tabindex', -1); ghost.style.pointerEvents = 'none';
      ghost.style.transition = 'opacity 250ms ease'; ghost.style.opacity = '1'; fadeLayer.append(ghost);
      ghost.getBoundingClientRect(); ghost.style.opacity = '0';
      ghost.addEventListener('transitionend', event => {
        if (event.propertyName === 'opacity') fadeLayer.replaceChildren(...[...fadeLayer.children].filter(el => el !== ghost));
      });
    });
    const center = old.get(graph.center) ?? { x: 0, y: 0 };
    nodes = graph.nodes.map((n, i) => {
      const previous = old.get(n.id);
      if (!incremental) return { ...n, x: previous?.x, y: previous?.y, r: radius(n) };
      const target = layout === 'pitch' ? pitchTarget(n) : center;
      const position = previous ? Object.fromEntries(['x', 'y', 'vx', 'vy', 'fx', 'fy'].map(key => [key, previous[key]]))
        : { x: target.x + Math.cos(i * 2.4) * 10, y: target.y + Math.sin(i * 2.4) * 10, vx: 0, vy: 0,
          fx: layout === 'graph' && n.center ? 0 : null, fy: layout === 'graph' && n.center ? 0 : null };
      return { ...n, ...position, r: radius(n) };
    });
    const byId = new Map(nodes.map(n => [n.id, n]));
    if (drag?.node) drag = incremental && byId.has(drag.node.id) ? { ...drag, node: byId.get(drag.node.id) } : null;
    const directions = new Set(graph.edges.map(e => `${e.source}:${e.target}`));
    edges = graph.edges.map(e => ({ ...e, source: byId.get(e.source), target: byId.get(e.target), curved: directions.has(`${e.target}:${e.source}`) }));
    edgeLayer.replaceChildren(); nodeLayer.replaceChildren();
    edgeEls = edges.map(e => {
      const p = svgEl('path', { class: 'pass-edge', fill: 'none', stroke: '#a4b4c5', 'stroke-width': presentation?.edgeWidth(e) ?? 1 + Math.min(6, Math.log1p(e.amount) * 0.5), 'stroke-dasharray': e.kind === 'steal' ? '6 4' : 'none', 'marker-end': `url(#${markerId})`, tabindex: 0, role: 'button' });
      p.addEventListener('pointerdown', ev => { ev.stopPropagation(); moved = false; trackPointer(ev); p.setPointerCapture(ev.pointerId); });
      p.append(svgEl('title')); activate(p, () => onEdge?.(e)); edgeLayer.append(p); return p;
    });
    nodeEls = nodes.map(n => {
      const g = svgEl('g', { class: 'pass-node', tabindex: 0, role: 'button', 'data-node': n.id });
      g.append(svgEl('circle', { r: n.r, fill: n.team == null ? '#788593' : TEAM[n.team].color, stroke: n.center ? '#fff' : '#0c1520', 'stroke-width': n.center ? 3 : 1.5 }), svgEl('text', { class: 'pass-role', 'text-anchor': 'middle', dy: 3 }), svgEl('text', { class: 'pass-address', 'text-anchor': 'middle', y: n.r + 14 }), svgEl('title'));
      if (n.center) g.append(svgEl('text', { x: n.r - 2, y: -n.r + 2, class: 'pass-ball' }, '⚽'));
      g.addEventListener('pointerenter', () => highlight(n.id)); g.addEventListener('pointerleave', () => highlight(null));
      g.addEventListener('focus', () => highlight(n.id)); g.addEventListener('blur', () => highlight(null));
      g.addEventListener('pointerdown', e => {
        if (cutoff && !cutoff.nodes.get(n.id)?.visible) return;
        e.stopPropagation(); moved = false; const p = trackPointer(e);
        drag = pointers.size === 1 ? { node: n, point: p, x: n.x, y: n.y } : null;
        g.setPointerCapture(e.pointerId);
      });
      activate(g, () => onNode?.(n)); nodeLayer.append(g); return g;
    });
    simulation.nodes(nodes); texts(); forces(incremental); draw(); applyCutoff();
  }
  let neutral = false;
  function texts() {
    svg.setAttribute('aria-label', presentation?.title ?? t(neutral ? 'lookupTransferMap' : 'passMap'));
    legend.replaceChildren();
    legend.hidden = !!presentation || neutral;
    if (!legend.hidden) {
      for (const [key, cls] of [['team0', 'teal'], ['team1', 'orange'], ['legendPass', 'solid'], ['legendSteal', 'dashed'], ['outside', 'grey']]) {
        const item = document.createElement('span'); item.className = cls; item.textContent = t(key); legend.append(item);
      }
      const encoding = document.createElement('span'); encoding.className = 'encoding'; encoding.textContent = t('legendEncoding'); legend.append(encoding);
    }
    nodes.forEach((n, i) => {
      const g = nodeEls[i];
      g.children[0].setAttribute('fill', neutral || n.team == null ? '#788593' : TEAM[n.team].color);
      g.children[1].textContent = presentation?.label(n) ?? (neutral && n.address ? '' : label(n));
      g.children[2].textContent = n.address ? shortA(n.address) : '';
      const name = n.address || label(n);
      const heading = neutral ? name : name + '\n' + identity(n);
      const tip = presentation?.node(n) ?? `${heading}\n${t('lookupSent')}: ${t('lookupCountAmount', { n: n.sent.count, amount: fmtUsd(n.sent.amount) })}\n${t('lookupReceived')}: ${t('lookupCountAmount', { n: n.received.count, amount: fmtUsd(n.received.amount) })}`;
      g.children[3].textContent = tip; g.setAttribute('aria-label', tip);
    });
    edges.forEach((e, i) => {
      const amount = t('lookupCountAmount', { n: e.count, amount: fmtUsd(e.amount) });
      const txt = presentation?.edge(e) ?? (neutral ? amount : `${t('k_' + e.kind)} · ${amount}`);
      const path = edgeEls[i];
      path.setAttribute('stroke-dasharray', !neutral && e.kind === 'steal' ? '6 4' : 'none');
      path.children[0].textContent = txt; path.setAttribute('aria-label', txt);
    });
  }
  function transform() { viewport.setAttribute('transform', `translate(${pan.x},${pan.y}) scale(${zoom})`); }
  function point(e) {
    const rect = svg.getBoundingClientRect(), scale = Math.min(rect.width / viewWidth, rect.height / viewHeight);
    return { x: (e.clientX - rect.left - rect.width / 2) / scale, y: (e.clientY - rect.top - rect.height / 2) / scale };
  }
  function zoomAt(factor, p) {
    const next = Math.max(0.35, Math.min(5, zoom * factor)), ratio = next / zoom;
    pan = { x: p.x - (p.x - pan.x) * ratio, y: p.y - (p.y - pan.y) * ratio }; zoom = next; transform();
  }
  svg.addEventListener('wheel', e => { e.preventDefault(); autoFit = false; zoomAt(Math.exp(-e.deltaY * 0.0015), point(e)); }, { passive: false });
  function trackPointer(e) {
    const p = point(e); pointers.set(e.pointerId, p);
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; autoFit = false; drag = null; moved = true; }
    return p;
  }
  svg.addEventListener('pointerdown', e => {
    moved = false; const p = trackPointer(e); svg.setPointerCapture(e.pointerId);
    drag = pointers.size === 1 ? { point: p, x: pan.x, y: pan.y } : null;
  });
  svg.addEventListener('pointermove', e => {
    const p = point(e); if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (pinch?.distance > 0) {
        zoomAt(d / pinch.distance, pinch);
        pan.x += midpoint.x - pinch.x; pan.y += midpoint.y - pinch.y; transform();
      }
      pinch = { distance: d, ...midpoint }; moved = true; return;
    }
    if (!drag) return;
    const dx = p.x - drag.point.x, dy = p.y - drag.point.y;
    if (Math.hypot(dx, dy) < 3 && !moved) return; moved = true;
    if (drag.node) {
      drag.node.fx = drag.x + dx / zoom; drag.node.fy = drag.y + dy / zoom;
      drag.node.x = drag.node.fx; drag.node.y = drag.node.fy; draw(); warm();
    } else { autoFit = false; pan = { x: drag.x + dx, y: drag.y + dy }; transform(); }
  });
  function release(e) {
    drag = null; pointers.delete(e.pointerId); pinch = null;
  }
  svg.addEventListener('pointerup', release);
  svg.addEventListener('pointercancel', e => { drag = null; pointers.delete(e.pointerId); pinch = null; });
  function resize({ fit = true } = {}) {
    const rect = svg.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    viewWidth = 420 * rect.width / rect.height; viewHeight = 420;
    svg.setAttribute('viewBox', `${-viewWidth / 2} -210 ${viewWidth} 420`);
    // 尺寸变化只适配一次，保留用户对后续模拟视野的接管状态。
    if (fit) { const previous = autoFit; autoFit = true; fitView(); autoFit = previous; }
  }
  let previousSize = '';
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    const rect = svg.getBoundingClientRect(), size = `${rect.width}:${rect.height}`;
    if (size !== previousSize) { previousSize = size; resize(); }
  }) : null;
  observer?.observe(container);
  pitch.setAttribute('visibility', 'hidden'); texts();
  return {
    setGraph, texts, resize, setCutoff,
    dispose() { observer?.disconnect(); simulation.stop(); svg.remove(); legend.remove(); },
    setNeutral(value) { if (value !== neutral) { neutral = value; texts(); } },
    setLayout(value) { if (value !== layout && ['graph', 'pitch'].includes(value)) { layout = value; resetView(); forces(); applyCutoff(); } },
    setVisible(value) { visible = value; if (!visible) { simulation.stop(); running = false; } else if (nodes.length && simulation.alpha() >= simulation.alphaMin()) warm(); },
    state: () => ({ layout, running, alpha: simulation.alpha(), nodes: nodes.map(n => ({ id: n.id, x: n.x, y: n.y, vx: n.vx, vy: n.vy, fx: n.fx, fy: n.fy })), edges: edges.length }),
  };
}
