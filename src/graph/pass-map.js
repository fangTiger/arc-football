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
const relationColors = { center: '#ffdf93', payee: '#ff976a', payer: '#60dbff', both: '#be9bff', other: '#6c7c91' };
const outsideColor = '#788593';
const haloRadius = center => center ? 2.15 : 1.9;

/** 两个方向各占往来金额至少四分之一才算双向，少量反向转账仍按主要方向着色。 */
export function relationOf({ center, other, sent, received }) {
  if (center) return 'center';
  if (other) return 'other';
  const total = sent.amount + received.amount;
  if (total <= 0) return 'other';
  if (Math.min(sent.amount, received.amount) >= total / 4) return 'both';
  return sent.amount > received.amount ? 'payer' : 'payee';
}

const total = n => n.sent.amount + n.received.amount;
const radius = (amount, pitch = false, dense = false) => {
  const scale = Math.log1p(amount);
  return pitch ? 7 + Math.min(3, scale * 0.2) : dense ? 8 + Math.min(7, scale * 0.5) : 11 + Math.min(10, scale * 0.9);
};
const label = n => n.other ? t('otherN', { n: n.otherCount }) : n.team == null ? t('outside') : roleShort(n.idx);
const identity = n => n.team == null ? label(n) : t('lookupSeat', { team: t('team' + n.team), n: n.idx, role: t('role_' + n.role) });
let serial = 0;

function mapPaint(defs, presentation) {
  const id = `pass-${++serial}`;
  const gradients = new Map(), halos = new Map(), arrows = new Map();
  const colors = presentation ? ['#a4b4c5'] : new Set([...Object.values(relationColors), outsideColor, ...TEAM.map(team => team.color)]);
  for (const [i, color] of [...colors].entries()) {
    const markerId = `${id}-arrow-${i}`;
    const marker = svgEl('marker', { id: markerId, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: presentation ? 8 : 6, markerHeight: presentation ? 8 : 6,
      markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' });
    marker.append(svgEl('path', { d: 'M0,0 L10,5 L0,10 Z', fill: color })); defs.append(marker);
    arrows.set(color, `url(#${markerId})`);
    if (presentation) continue;
    const gradientId = `${id}-node-${i}`;
    const gradient = svgEl('radialGradient', { id: gradientId, cx: '36%', cy: '30%', r: '75%' });
    gradient.append(svgEl('stop', { 'stop-color': '#fff8ee', 'stop-opacity': 0.92 }),
      svgEl('stop', { offset: 0.5, 'stop-color': color }), svgEl('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0.54 }));
    defs.append(gradient); gradients.set(color, `url(#${gradientId})`);
    const haloId = `${id}-halo-${i}`;
    const halo = svgEl('radialGradient', { id: haloId });
    for (const [offset, opacity] of [[0.38, 0], [0.53, 0.66], [0.68, 0.27], [1, 0]]) {
      halo.append(svgEl('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }));
    }
    defs.append(halo); halos.set(color, `url(#${haloId})`);
  }
  const glow = svgEl('filter', { id: `${id}-glow`, 'color-interpolation-filters': 'sRGB' });
  const merge = svgEl('feMerge');
  merge.append(svgEl('feMergeNode', { in: 'halo' }), svgEl('feMergeNode', { in: 'SourceGraphic' }));
  glow.append(svgEl('feGaussianBlur', { stdDeviation: 2, result: 'halo' }), merge);
  const shade = svgEl('radialGradient', { id: `${id}-turf`, r: '70%' });
  shade.append(svgEl('stop', { offset: 0.3, 'stop-color': '#051611', 'stop-opacity': 0 }),
    svgEl('stop', { offset: 1, 'stop-color': '#020907', 'stop-opacity': 0.8 }));
  if (!presentation) defs.append(glow, shade);
  return { gradients, halos, arrows, glow: `url(#${id}-glow)`, turf: `url(#${id}-turf)` };
}

/** 放大阵型以铺满草皮；橙队与比赛里的球员相同地镜像。 */
export function pitchTarget(n) {
  if (n.team == null) return { x: n.other ? 72 : -72, y: 185 };
  const [x, y] = FORM[n.idx], sign = n.team ? -1 : 1;
  return { x: x * 5 * sign, y: y * 5 * sign };
}

/** 在圆周处截断边，反向边沿各自方向弯向左侧；自转账画小环。 */
export function edgePath(s, t2, curved = false) {
  return projectedEdge(s, t2, curved, 1);
}
function projectedEdge(s, t2, curved, spread) {
  const x = s.x * spread, endX = t2.x * spread;
  const dx = endX - x, dy = t2.y - s.y, d = Math.hypot(dx, dy);
  if (d < 0.01) {
    const r = s.r || 12;
    return `M${x - r / 2},${s.y - r} C${x - r * 3},${s.y - r * 4} ${x + r * 3},${s.y - r * 4} ${x + r / 2},${s.y - r}`;
  }
  const bend = curved ? Math.min(38, d * 0.22) : 0;
  const cx = (x + endX) / 2 - dy / d * bend, cy = (s.y + t2.y) / 2 + dx / d * bend;
  const ds = Math.hypot(cx - x, cy - s.y), dt = Math.hypot(endX - cx, t2.y - cy);
  const sx = x + (cx - x) / ds * (s.r || 12), sy = s.y + (cy - s.y) / ds * (s.r || 12);
  const tx = endX - (endX - cx) / dt * ((t2.r || 12) + 4), ty = t2.y - (t2.y - cy) / dt * ((t2.r || 12) + 4);
  return `M${sx},${sy} Q${cx},${cy} ${tx},${ty}`;
}

export function createPassMap(container, { onNode, onEdge, presentation } = {}) {
  const svg = svgEl('svg', { viewBox: '-280 -210 560 420', class: presentation ? 'pass-map pass-custom' : 'pass-map', role: 'group' });
  const defs = svgEl('defs'), paint = mapPaint(defs, presentation);
  const viewport = svgEl('g'), pitch = svgEl('g', { class: 'pass-pitch' });
  pitch.append(svgEl('rect', { x: -250, y: -160, width: 500, height: 320, fill: '#0f3d2a' }));
  for (const x of [-150, 50]) pitch.append(svgEl('rect', { x, y: -160, width: 100, height: 320, fill: '#164b35' }));
  if (!presentation) pitch.append(svgEl('rect', { x: -250, y: -160, width: 500, height: 320, fill: paint.turf }));
  const markings = svgEl('g', { class: 'pass-markings', fill: 'none', stroke: '#d8f5e8', opacity: 0.7, 'stroke-width': 1.5 });
  markings.append(svgEl('rect', { x: -250, y: -160, width: 500, height: 320 }), svgEl('path', { d: 'M0,-160V160 M-250,-90H-175V90H-250 M250,-90H175V90H250' }), svgEl('circle', { r: 45.75 }), svgEl('circle', { r: 2, fill: '#d8f5e8' }));
  pitch.append(markings);
  const edgeLayer = svgEl('g'), flowLayer = svgEl('g', { 'pointer-events': 'none', 'aria-hidden': 'true' });
  // 透明边界让仅有一条水平或垂直边时也能计算共享滤镜范围。
  const flowBounds = svgEl('rect', { x: -20, y: -20, width: 40, height: 40, fill: 'none' });
  if (!presentation) flowLayer.setAttribute('filter', paint.glow);
  const nodeLayer = svgEl('g'), fadeLayer = svgEl('g', { 'pointer-events': 'none', 'aria-hidden': 'true' }); viewport.append(pitch, edgeLayer, nodeLayer, fadeLayer); svg.append(defs, viewport);
  const legend = document.createElement('div'); legend.className = 'pass-legend'; container.append(svg, legend);
  let nodes = [], edges = [], nodeEls = [], edgeEls = [], flowEls = [], relations = new Map();
  let cutoff = null, layout = 'graph', neutral = false, visible = true, running = false;
  let hovered = null, focused = null;
  let viewWidth = 560, viewHeight = 420, spread = 1;
  let zoom = 1, pan = { x: 0, y: 0 }, drag = null, moved = false, autoFit = true, ticks = 0;
  const pointers = new Map(); let pinch = null;
  const simulation = forceSimulation([]).stop().on('tick', () => { draw(); if (++ticks % 12 === 0) fitView(); }).on('end', () => { draw(); fitView(); running = false; });
  const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const sparse = () => neutral && layout === 'graph' && nodes.length <= 8 && !presentation;
  // 宽屏只展开节点间距，节点与文字继续等比绘制。
  const graphSpread = () => sparse() ? 1 + 1.3 * Math.max(0, viewWidth / viewHeight - 1) : 1;

  function draw() {
    for (let i = 0; i < nodes.length; i++) nodeEls[i]?.setAttribute('transform', `translate(${nodes[i].x * spread},${nodes[i].y})`);
    for (const [i, e] of edges.entries()) {
      const d = projectedEdge(e.source, e.target, e.curved, spread);
      edgeEls[i].setAttribute('d', d); flowEls[i]?.setAttribute('d', d);
    }
  }
  function fitView() {
    if (!autoFit || !nodes.length) return;
    const fill = sparse();
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const n of nodes) {
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
      // 地址缩写预留半宽 36；上下同时包含描边和中心足球标记。
      const halo = fill ? n.r * haloRadius(n.center) : 0;
      const loop = fill && edges.some(e => e.source === n && e.target === n) ? n.r * 3.4 : 0;
      const halfWidth = Math.max(layout === 'graph' && n.address ? 36 : n.r + 3, n.center ? n.r + 14 : 0, halo);
      left = Math.min(left, n.x * spread - halfWidth); right = Math.max(right, n.x * spread + halfWidth);
      top = Math.min(top, n.y - Math.max(n.r + 14, halo, loop));
      bottom = Math.max(bottom, n.y + Math.max(n.r + (layout === 'graph' ? 18 : 3), halo));
    }
    if (!Number.isFinite(left)) return;
    if (layout === 'pitch') { left = Math.min(left, -251); right = Math.max(right, 251); top = Math.min(top, -161); bottom = Math.max(bottom, 161); }
    // 稀疏小图铺开到约七成，但最多放大 2 倍，避免只有两三个节点时节点和地址字号被放得过大。
    const width = fill ? viewWidth * 0.7 : viewWidth - 32, height = fill ? viewHeight * 0.7 : viewHeight - 32;
    zoom = Math.max(0.35, Math.min(fill ? 2 : presentation?.maxZoom ?? 1, width / (right - left), height / (bottom - top)));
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
    if (autoFit) spread = graphSpread();
    svg.setAttribute('data-layout', layout); svg.setAttribute('data-dense', nodes.length > 40);
    for (const n of nodes) n.r = radius(total(n), isPitch, nodes.length > 40);
    updateEdgePaint();
    simulation.force('charge', isPitch ? null : forceManyBody().strength(-180))
      .force('link', isPitch ? null : forceLink(edges).id(n => n.id).distance(sparse() ? 123 : 105).strength(0.35))
      .force('collide', forceCollide(n => n.r + (isPitch ? 2 : 12)).iterations(3))
      .force('x', forceX(n => isPitch ? pitchTarget(n).x : 0).strength(isPitch ? 0.95 : 0.035))
      .force('y', forceY(n => isPitch ? pitchTarget(n).y : 0).strength(isPitch ? 0.95 : 0.035))
      .force('center', isPitch ? null : forceCenter(0, 0));
    warm(incremental ? 0.3 : 0.85); fitView();
  }
  function highlight() {
    const candidate = hovered ?? focused;
    const id = !cutoff || cutoff.nodes.get(candidate)?.visible ? candidate : null;
    svg.setAttribute('data-node-highlight', id !== null);
    const adjacent = new Set([id]);
    edges.forEach((e, i) => {
      const shown = !cutoff || cutoff.edges.get(e.id)?.visible;
      const connected = id !== null && (e.source.id === id || e.target.id === id);
      if (shown && connected) { adjacent.add(e.source.id); adjacent.add(e.target.id); }
      const opacity = !shown ? 0 : connected ? 0.85 : id !== null || layout === 'pitch' ? 0.25 : 0.85;
      edgeEls[i].setAttribute('opacity', opacity);
      flowEls[i]?.setAttribute('opacity', layout === 'pitch' && shown && id === null ? 0.68 : opacity);
    });
    nodes.forEach((n, i) => {
      const shown = !cutoff || cutoff.nodes.get(n.id)?.visible;
      nodeEls[i].setAttribute('opacity', !shown ? 0 : id === null || adjacent.has(n.id) ? 1 : 0.25);
    });
  }
  // 截止只更新 SVG 属性，不接触模拟器、节点半径缓存或布局坐标。
  function applyCutoff() {
    nodes.forEach((n, i) => {
      const g = nodeEls[i], value = cutoff?.nodes.get(n.id), shown = !cutoff || !!value?.visible;
      const appeared = g.getAttribute('aria-hidden') === 'true' && shown;
      g.setAttribute('aria-hidden', String(!shown)); g.setAttribute('tabindex', shown ? 0 : -1);
      g.style.pointerEvents = shown ? '' : 'none';
      if (!shown || reduced()) g.classList.remove('pass-appearing');
      else if (appeared) g.classList.add('pass-appearing');
      const r = cutoff ? radius(value?.amount ?? 0, layout === 'pitch', nodes.length > 40) : n.r;
      g.children[0].setAttribute('r', r); g.children[2].setAttribute('y', r + 14);
      if (n.center) {
        g.children[4].setAttribute('x', r - 2); g.children[4].setAttribute('y', -r + 2);
      }
      if (!presentation) g.children[n.center ? 5 : 4].setAttribute('transform', `scale(${r})`);
    });
    edges.forEach((e, i) => {
      const g = edgeEls[i], value = cutoff?.edges.get(e.id), shown = !cutoff || !!value?.visible;
      g.setAttribute('aria-hidden', String(!shown)); g.setAttribute('tabindex', shown ? 0 : -1);
      g.style.pointerEvents = shown ? '' : 'none';
      const amount = cutoff ? value?.amount ?? 0 : e.amount;
      const scale = Math.log1p(amount), width = 1 + Math.min(6, scale * 0.5);
      g.setAttribute('stroke-width', width);
      const flow = flowEls[i];
      if (flow) {
        g.setAttribute('stroke-opacity', 0.46 + Math.min(0.24, scale * 0.055));
        flow.style.display = shown ? '' : 'none';
        flow.setAttribute('stroke-width', 1.35 + width * 0.52);
        flow.setAttribute('stroke-opacity', 0.73 + Math.min(0.27, scale * 0.055));
        flow.style.animationDuration = `${1.7 - Math.min(1, scale * 0.12)}s`;
      }
      g.classList.toggle('pass-recent', shown && !!value?.recent);
    });
    highlight();
  }
  function setCutoff(state) { cutoff = state; applyCutoff(); }
  function activate(e, fn) {
    const run = () => { if (e.getAttribute('aria-hidden') !== 'true') fn(); }; e.addEventListener('click', ev => { ev.stopPropagation(); if (!moved) run(); }); e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); run(); } }); }
  function setGraph(graph, { incremental = false } = {}) {
    simulation.stop(); running = false; hovered = focused = null;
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
      if (!incremental) return { ...n, x: previous?.x, y: previous?.y, r: radius(total(n)) };
      const target = layout === 'pitch' ? pitchTarget(n) : center;
      const position = previous ? Object.fromEntries(['x', 'y', 'vx', 'vy', 'fx', 'fy'].map(key => [key, previous[key]]))
        : { x: target.x + Math.cos(i * 2.4) * 10, y: target.y + Math.sin(i * 2.4) * 10, vx: 0, vy: 0,
          fx: layout === 'graph' && n.center ? 0 : null, fy: layout === 'graph' && n.center ? 0 : null };
      return { ...n, ...position, r: radius(total(n)) };
    });
    const byId = new Map(nodes.map(n => [n.id, n]));
    if (drag?.node) drag = incremental && byId.has(drag.node.id) ? { ...drag, node: byId.get(drag.node.id) } : null;
    const directions = new Set(graph.edges.map(e => `${e.source}:${e.target}`));
    edges = graph.edges.map(e => ({ ...e, source: byId.get(e.source), target: byId.get(e.target), curved: directions.has(`${e.target}:${e.source}`) }));
    if (!presentation) {
      // 展开邻居会增加节点的总金额，关系颜色只计算它和中心之间的转账。
      const direct = new Map(nodes.map(n => [n.id, { center: n.center, other: n.other, sent: { amount: 0 }, received: { amount: 0 } }]));
      for (const e of edges) {
        if (e.source.center) direct.get(e.target.id).received.amount += e.amount;
        if (e.target.center) direct.get(e.source.id).sent.amount += e.amount;
      }
      relations = new Map([...direct].map(([id, node]) => [id, relationOf(node)]));
    }
    edgeLayer.replaceChildren(); flowLayer.replaceChildren(); nodeLayer.replaceChildren();
    edgeEls = edges.map(e => {
      const p = svgEl('path', { class: 'pass-edge', fill: 'none', tabindex: 0, role: 'button' });
      p.addEventListener('pointerdown', ev => { ev.stopPropagation(); moved = false; trackPointer(ev); p.setPointerCapture(ev.pointerId); });
      p.append(svgEl('title')); activate(p, () => onEdge?.(e)); edgeLayer.append(p); return p;
    });
    if (!presentation) {
      flowEls = edges.map((_, i) => svgEl('path', { class: 'pass-flow', fill: 'none', style: `animation-delay:${-(i % 4) * 0.21}s` }));
      flowLayer.append(...flowEls, flowBounds); edgeLayer.append(flowLayer);
    }
    nodeEls = nodes.map(n => {
      const g = svgEl('g', { class: 'pass-node', tabindex: 0, role: 'button', 'data-node': n.id });
      const core = svgEl('circle', { class: 'pass-core', r: n.r, stroke: n.center ? '#fff' : '#0c1520', 'stroke-width': n.center ? 3 : 1.5 });
      g.append(core, svgEl('text', { class: 'pass-role', 'text-anchor': 'middle', dy: 3 }), svgEl('text', { class: 'pass-address', 'text-anchor': 'middle', y: n.r + 14 }), svgEl('title'));
      if (n.center) g.append(svgEl('text', { x: n.r - 2, y: -n.r + 2, class: 'pass-ball' }, '⚽'));
      if (!presentation) {
        const effects = svgEl('g', { 'aria-hidden': 'true', 'pointer-events': 'none' });
        effects.append(svgEl('circle', { r: haloRadius(n.center), class: 'pass-halo' }));
        if (n.center) for (const cls of ['pass-pulse', 'pass-pulse pass-pulse-late']) {
          effects.append(svgEl('circle', { r: 1.1, class: cls, fill: 'none', stroke: relationColors.center, 'vector-effect': 'non-scaling-stroke' }));
        }
        g.append(effects);
      }
      g.addEventListener('pointerenter', () => { hovered = n.id; highlight(); }); g.addEventListener('pointerleave', () => { hovered = null; highlight(); });
      g.addEventListener('focus', () => { focused = n.id; highlight(); }); g.addEventListener('blur', () => { focused = null; highlight(); });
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

  const teamColor = n => n.team == null ? outsideColor : TEAM[n.team].color;
  function updateEdgePaint() {
    edges.forEach((e, i) => {
      const color = presentation ? '#a4b4c5' : e.source.center ? relationColors.payee : e.target.center ? relationColors.payer
        : neutral ? relationColors[relations.get(e.source.id)] : teamColor(e.source);
      const path = edgeEls[i], steal = !neutral && e.kind === 'steal';
      path.setAttribute('stroke', color);
      path.setAttribute('marker-end', layout === 'pitch' ? 'none' : paint.arrows.get(color));
      path.setAttribute('stroke-dasharray', steal ? '6 4' : 'none');
      const flow = flowEls[i];
      if (flow) {
        flow.setAttribute('stroke', color);
        flow.setAttribute('color', color);
        flow.classList.toggle('pass-flow-steal', steal);
      }
    });
  }
  function texts() {
    svg.setAttribute('aria-label', presentation?.title ?? t(neutral ? 'lookupTransferMap' : 'passMap'));
    legend.replaceChildren();
    legend.hidden = !!presentation;
    if (!legend.hidden) {
      const items = neutral ? Object.keys(relationColors).map(key => [`legendRelation_${key}`, key])
        : [['team0', 'teal'], ['team1', 'orange'], ['legendPass', 'solid'], ['legendSteal', 'dashed'], ['outside', 'grey']];
      for (const [key, cls] of items) {
        const item = document.createElement('span');
        if (neutral) item.setAttribute('style', `--pass-swatch:${relationColors[cls]}`); else item.className = cls;
        item.textContent = t(key); legend.append(item);
      }
      const encoding = document.createElement('span'); encoding.className = 'encoding'; encoding.textContent = t(neutral ? 'legendRelationEncoding' : 'legendEncoding'); legend.append(encoding);
    }
    nodes.forEach((n, i) => {
      const g = nodeEls[i];
      const relation = relations.get(n.id), color = neutral ? relationColors[relation] : teamColor(n);
      if (neutral) g.setAttribute('data-relation', relation); else g.removeAttribute('data-relation');
      g.children[0].setAttribute('fill', presentation ? color : paint.gradients.get(color));
      if (!presentation) g.children[n.center ? 5 : 4].children[0].setAttribute('fill', paint.halos.get(n.center ? relationColors.center : color));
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
      drag.node.fx = drag.x + dx / (zoom * spread); drag.node.fy = drag.y + dy / zoom;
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
    if (autoFit && spread !== graphSpread()) { spread = graphSpread(); draw(); }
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
    setNeutral(value) { if (value !== neutral) { neutral = value; texts(); updateEdgePaint(); } },
    setLayout(value) { if (value !== layout && ['graph', 'pitch'].includes(value)) { layout = value; resetView(); forces(); applyCutoff(); } },
    setVisible(value) { visible = value; if (!visible) { simulation.stop(); running = false; } else if (nodes.length && simulation.alpha() >= simulation.alphaMin()) warm(); },
    state: () => ({ layout, running, alpha: simulation.alpha(), nodes: nodes.map(n => ({ id: n.id, x: n.x, y: n.y, vx: n.vx, vy: n.vy, fx: n.fx, fy: n.fy })), edges: edges.length }),
  };
}
