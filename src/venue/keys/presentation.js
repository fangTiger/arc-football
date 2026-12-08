const rowId = ({ ref }) => ref.tx + ':' + ref.logIndex;

export function projectKeyWall(rows, showing, queue) {
  const hidden = new Set(queue.filter(row => row.type !== 'recycle').map(rowId));
  if (showing && showing.type !== 'recycle') hidden.add(rowId(showing));
  // 最新的可见授权占第 0 格，暂缓的授权不占挂钩。
  const keys = rows.filter(row => !hidden.has(rowId(row))).reverse();
  return { keys, deferred: rows.length - keys.length };
}

export function keyTiming(row, queued) {
  const busy = queued > 24;
  if (row.type === 'recycle') return { grind: 0, fly: 0, total: busy ? 720 : 1650 };
  const grind = busy ? 720 : 1650;
  const fly = busy ? 350 : 800;
  return { grind, fly, total: grind + fly };
}

export function keyPhase(row, timing, elapsed) {
  if (!row || elapsed >= timing.total) return 'idle';
  if (row.type === 'recycle') return 'recycle';
  return elapsed < timing.grind ? 'grind' : 'fly';
}
