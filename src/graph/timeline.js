// 时间轴只处理已读明细；检查点使用整数累计，不访问 DOM、时钟或网络。
import { aggregate, edgeKey, kindOf } from './aggregate.js';

const upperBound = (blocks, block) => {
  let lo = 0, hi = blocks.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (blocks[mid] <= block) lo = mid + 1; else hi = mid; }
  return lo;
};

/** nodes 必须传当前全量图的节点；省略时以输入的完整明细聚合。 */
export function buildTimeline(rows, center, { bins = 120, nodes } = {}) {
  const addr = center.toLowerCase();
  const events = [...rows].sort((a, b) => a.block - b.block || (a.idx ?? 0) - (b.idx ?? 0));
  const ids = (nodes ?? aggregate(events, addr).nodes).map(n => n.id);
  const known = new Set(ids), firstBlock = Object.create(null), edgeSeries = Object.create(null);
  const minBlock = events[0]?.block ?? 0, maxBlock = events.at(-1)?.block ?? 0;
  const counts = Array(Math.max(1, Math.floor(bins) || 120)).fill(0), totalBlocks = [];
  // 真实对手方用于读数；其他节点的出现和金额由映射后的边累计。
  const partyFirst = new Map();
  for (const row of events) {
    const from = row.from.toLowerCase(), to = row.to.toLowerCase();
    counts[Math.min(counts.length - 1, Math.floor((row.block - minBlock) / Math.max(1, maxBlock - minBlock + 1) * counts.length))]++;
    if (from === addr || to === addr) {
      totalBlocks.push(row.block);
      const party = from === addr ? to : from;
      if (party !== addr && !partyFirst.has(party)) { partyFirst.set(party, row.block); firstBlock[party] = row.block; }
    }
    const source = known.has(from) ? from : 'other', target = known.has(to) ? to : 'other';
    if (!known.has(source) || !known.has(target)) continue;
    for (const id of [source, target]) if (firstBlock[id] == null) firstBlock[id] = row.block;
    const key = edgeKey(source, target, kindOf({ from, to }));
    if (!edgeSeries[key]) edgeSeries[key] = { source, target, blocks: [], cumAmount: [], cumCount: [] };
    const series = edgeSeries[key], raw = BigInt(row.amountRaw ?? Math.round(row.amount * 1e6));
    series.blocks.push(row.block); series.cumAmount.push((series.cumAmount.at(-1) ?? 0n) + raw); series.cumCount.push((series.cumCount.at(-1) ?? 0) + 1);
  }
  return { minBlock, maxBlock, bins: counts, firstBlock, edgeSeries, nodeIds: ids, totalBlocks, partyBlocks: [...partyFirst.values()].sort((a, b) => a - b) };
}

export function cutoffState(timeline, block, { stepBlocks = 1 } = {}) {
  const nodes = new Map(timeline.nodeIds.map(id => [id, { visible: false, amount: 0, count: 0, amountRaw: 0n }])), edges = new Map();
  for (const [key, series] of Object.entries(timeline.edgeSeries)) {
    const index = upperBound(series.blocks, block) - 1;
    const amountRaw = series.cumAmount[index] ?? 0n, count = series.cumCount[index] ?? 0;
    edges.set(key, { visible: count > 0, amount: Number(amountRaw) / 1e6, count,
      recent: index >= 0 && series.blocks[index] > block - Math.max(1, stepBlocks) });
    for (const id of [series.source, series.target]) {
      const node = nodes.get(id); node.amountRaw += amountRaw; node.count += count; node.visible ||= count > 0;
    }
  }
  for (const node of nodes.values()) { node.amount = Number(node.amountRaw) / 1e6; delete node.amountRaw; }
  return { nodes, edges, totals: { count: upperBound(timeline.totalBlocks, block), counterparties: upperBound(timeline.partyBlocks, block) } };
}
