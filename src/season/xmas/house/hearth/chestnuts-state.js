// 刀痕用两位表示。起点和终点须跨过栗心，方向相反的两道斜线合成十字。
export function scoreCut(mask, x, y, u, v) {
  const dx = u - x, dy = v - y, length = Math.hypot(dx, dy);
  if (length < .39 || Math.min(Math.abs(dx), Math.abs(dy)) < length * .31 ||
      (x - .5) * (u - .5) > 0 || (y - .5) * (v - .5) > 0 ||
      Math.abs((x - .5) * dy - (y - .5) * dx) > .18 * length) return mask;
  return mask | (dx * dy > 0 ? 1 : 2);
}

export const goldenAt = 43, burntAt = 53, maxHeat = 58;
export const practiceBatch = stats => !stats.batches;
export function tossAt(seconds) {
  const slot = [9, 20, 31].findIndex(start => seconds >= start && seconds < start + 5);
  return slot < 0 ? 0 : 1 << slot;
}

export function roastResults(cuts, seconds, tosses) {
  return cuts.map((mask, i) => {
    if (mask !== 3 && seconds >= 4) return 'burst';
    if (seconds < goldenAt) return 'raw';
    // 每一轮的锅底热区移到下一对。错过这一轮，贴铁的两颗会烤焦。
    return seconds < burntAt && (tosses & 1 << Math.floor(i / 2)) ? 'golden' : 'burnt';
  });
}

export function recordBatch(stats, results) {
  const golden = practiceBatch(stats) ? 0 : results.filter(r => r === 'golden').length;
  return { batches: stats.batches + 1, bestGolden: Math.max(stats.bestGolden, golden) };
}
