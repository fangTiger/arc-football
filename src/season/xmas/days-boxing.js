import { seasonWindow } from '../calendar.js';

const reads = new Map();

function bounds(date) {
  const { year } = seasonWindow(date);
  return [+new Date(year, 11, 25), +new Date(year, 11, 26)];
}

export async function christmasBlockCount(date, head, header) {
  if (!Number.isSafeInteger(head) || head < 1) return;
  const [start, end] = bounds(date);
  const tip = await header(head);
  if (tip?.height !== head || !(tip.at >= end)) return;
  const memo = new Map([[head, tip]]);
  async function lowerBound(at, lo = 0) {
    let hi = head;
    while (lo < hi) {
      const mid = lo + Math.floor((hi - lo) / 2);
      const block = memo.get(mid) ?? await header(mid);
      if (block?.height !== mid || !Number.isFinite(block.at)) throw new Error('缺少有效区块时间');
      memo.set(mid, block);
      if (block.at < at) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const first = await lowerBound(start);
  return await lowerBound(end, first) - first;
}

// 会话内共享同一次分析。移动日期或关节日时，不把未核实的结果写为零。
export function readBoxingDay(date, net, head, header, { storage = globalThis.sessionStorage, signal } = {}) {
  const key = 'arc-xmas-boxing:' + net + ':' + bounds(date).join(':');
  try {
    const cached = storage?.getItem(key);
    if (cached != null && /^\d+$/.test(cached) && Number.isSafeInteger(Number(cached))) return Promise.resolve(Number(cached));
  } catch { /* 会话存储不可用时继续使用内存。 */ }
  const pending = reads.get(key);
  if (!pending || pending.signal?.aborted) {
    const read = christmasBlockCount(date, head, header).catch(() => undefined).then(count => {
      if (count != null) {
        try { storage?.setItem(key, String(count)); } catch { /* 保留内存结果。 */ }
      } else if (reads.get(key)?.read === read) reads.delete(key);
      return count;
    });
    if (reads.size >= 8) reads.delete(reads.keys().next().value);
    reads.set(key, { read, signal });
  }
  return reads.get(key).read;
}
