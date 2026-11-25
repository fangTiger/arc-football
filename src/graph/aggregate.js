// 图谱数据聚合：只处理转账和地址，不依赖 DOM、three 或布局库。
import { ZERO, GRAPH_NODES_MAX, GRAPH_EXPAND_MAX, SCAN_SAMPLES } from '../config.js';
import { seat, roleOf, teamOfAddr } from '../match/rules.js';

const OTHER = 'other';
const empty = () => ({ count: 0, amount: 0 });
const amounts = new WeakMap();
const raw = e => BigInt(e.amountRaw ?? Math.round(e.amount * 1e6));
const add = (total, e) => {
  total.count += e.count ?? 1;
  const amount = (amounts.get(total) ?? 0n) + raw(e);
  amounts.set(total, amount); total.amount = Number(amount) / 1e6;
};
const involves = (e, addr) => e.from === addr || e.to === addr;
const opposite = (e, addr) => e.from === addr ? e.to : e.from;

function unique(transfers) {
  const events = new Map();
  for (const e of transfers) {
    const event = { ...e, from: e.from.toLowerCase(), to: e.to.toLowerCase() };
    events.set(e.id ?? `${e.hash}:${e.idx}`, event);
  }
  return [...events.values()].sort((a, b) => b.block - a.block || b.idx - a.idx);
}

export function kindOf(e) {
  if (e.from === ZERO) return 'throw';
  if (e.to === ZERO) return 'out';
  return teamOfAddr(e.from) === teamOfAddr(e.to) ? 'pass' : 'steal';
}

export const edgeKey = (source, target, kind) => `${source}:${target}:${kind}`;

function ranked(transfers, center) {
  const totals = new Map();
  for (const e of transfers) {
    const addr = opposite(e, center);
    if (addr !== center) totals.set(addr, (totals.get(addr) || 0n) + raw(e));
  }
  return [...totals].sort((a, b) => (a[1] === b[1] ? a[0].localeCompare(b[0]) : a[1] > b[1] ? -1 : 1)).map(([addr]) => addr);
}

function node(addr, center) {
  const outside = addr === ZERO || addr === OTHER;
  const { team, idx } = outside ? { team: null, idx: null } : seat(addr);
  return { id: addr, address: addr === OTHER ? null : addr, team, idx, role: outside ? null : roleOf(idx),
    center: addr === center, expandable: !outside, sent: empty(), received: empty() };
}

function build(transfers, center, visible, expanded = [], streamed = false) {
  const nodes = new Map(visible.map((addr) => [addr, node(addr, center)])), edges = new Map(), hidden = new Set();
  for (const e of transfers) {
    for (const addr of [e.from, e.to]) if (!nodes.has(addr)) hidden.add(addr);
  }
  if (hidden.size) {
    nodes.set(OTHER, { ...node(OTHER, center), other: true, otherCount: hidden.size });
  }
  for (const e of transfers) {
    const source = nodes.has(e.from) ? e.from : OTHER, target = nodes.has(e.to) ? e.to : OTHER;
    const kind = kindOf(e), key = edgeKey(source, target, kind);
    if (!edges.has(key)) edges.set(key, { id: key, source, target, kind, count: 0, amount: 0, transfers: [] });
    const edge = edges.get(key);
    add(edge, e); edge.transfers.push(...(e.samples ?? [e]));
    if (streamed) edge.transfers = unique(edge.transfers).slice(0, SCAN_SAMPLES);
    add(nodes.get(source).sent, e); add(nodes.get(target).received, e);
  }
  return { center, nodes: [...nodes.values()], edges: [...edges.values()],
    transfers: streamed ? unique(transfers.flatMap(e => e.samples ?? [e])).slice(0, SCAN_SAMPLES) : transfers,
    expanded: [...expanded], ...(streamed ? { records: transfers } : {}) };
}

/** 聚合中心地址的一跳网络；溢出时为“其他”预留一个节点 */
export function aggregate(transfers, center) {
  const addr = center.toLowerCase(), events = unique(transfers.filter((e) => involves({ from: e.from.toLowerCase(), to: e.to.toLowerCase() }, addr)));
  return build(events, addr, visibleNeighbors(events, addr));
}

function visibleNeighbors(events, addr) {
  const neighbors = ranked(events, addr);
  const count = neighbors.length > GRAPH_NODES_MAX - 1 ? GRAPH_NODES_MAX - 2 : GRAPH_NODES_MAX - 1;
  const kept = neighbors.includes(ZERO) ? [ZERO, ...neighbors.filter(a => a !== ZERO).slice(0, count - 1)] : neighbors.slice(0, count);
  return [addr, ...kept];
}

/** 累计值生成精确的加权记录；样本只用于明细，不参与金额或排序计算。 */
export function aggregateTotals(snapshot, center = snapshot.center) {
  const addr = center.toLowerCase(), records = [];
  for (const p of snapshot.counterparties) {
    for (const direction of ['sent', 'received']) {
      const total = p[direction];
      if (!total.count || (p.addr === addr && direction === 'received')) continue;
      const from = direction === 'sent' ? addr : p.addr, to = direction === 'sent' ? p.addr : addr;
      records.push({ id: `total:${p.addr}:${direction}`, from, to, ...total,
        block: p.last, idx: 0, samples: p.samples.filter(e => e.from === from && e.to === to) });
    }
  }
  const graph = build(records, addr, visibleNeighbors(records, addr), [], true);
  graph.transfers = structuredClone(snapshot.recent);
  return graph;
}

/** 展开一个已有邻居；每个快照中同一邻居只展开一次，避免重复引入新邻居 */
export function mergeExpansion(graph, neighbor, transfers) {
  const addr = neighbor.toLowerCase(), existing = graph.nodes.find((n) => n.id === addr);
  if (!existing?.expandable || graph.expanded.includes(addr)) return structuredClone(graph);
  const visible = graph.nodes.filter((n) => !n.other).map((n) => n.id), known = new Set(visible);
  const events = unique(transfers.filter((e) => involves({ from: e.from.toLowerCase(), to: e.to.toLowerCase() }, addr)));
  const slots = Math.max(0, GRAPH_NODES_MAX - graph.nodes.length);
  const added = ranked(events, addr).filter((a) => !known.has(a)).slice(0, Math.min(slots, GRAPH_EXPAND_MAX));
  const allowed = new Set([...visible, ...added]);
  const knownIds = new Set((graph.records ?? []).flatMap(e => e.samples ?? [e]).map(e => e.id ?? `${e.hash}:${e.idx}`));
  const accepted = events.filter(e => allowed.has(e.from) && allowed.has(e.to)
    && (!graph.records || (!involves(e, graph.center) && !knownIds.has(e.id ?? `${e.hash}:${e.idx}`))));
  const combined = graph.records ? graph.records.concat(accepted) : unique(graph.transfers.concat(accepted));
  return build(combined, graph.center, [...visible, ...added], [...graph.expanded, addr], !!graph.records);
}

/** 汇总中心的转入、转出、对手方和足球动作；自转账在转入转出各计一次 */
export function summarize(transfers, center) {
  const addr = center.toLowerCase(), sent = empty(), received = empty(), counterparties = new Set();
  let passes = 0, steals = 0;
  const events = unique(transfers.filter((e) => involves({ from: e.from.toLowerCase(), to: e.to.toLowerCase() }, addr)));
  for (const e of events) {
    if (e.from === addr) add(sent, e);
    if (e.to === addr) add(received, e);
    const other = opposite(e, addr);
    if (other !== addr) counterparties.add(other);
    const kind = kindOf(e);
    if (kind === 'pass') passes++;
    if (kind === 'steal') steals++;
  }
  return { sent, received, counterparties: counterparties.size, passes, steals };
}
