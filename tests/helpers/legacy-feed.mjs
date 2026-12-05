import { parseLog, pickTop } from '../../src/chain/parse.js';
import { PICK } from '../../src/config.js';

/** 以旧轮询器已按 USDC 和 Transfer 过滤的日志为输入，返回新状态及两次广播的载荷。 */
export function legacyFeedReducer(state, logs, now) {
  if (!Number.isFinite(now)) throw new TypeError('旧轮询对拍需要提供观测时间');
  const seen = new Set(state?.seen);
  const evs = (Array.isArray(logs) ? logs : []).map(l => parseLog(l, now)).filter(e => e && !seen.has(e.id));
  for (const e of evs) seen.add(e.id);
  if (seen.size > 5000) {
    const keep = [...seen].slice(-2000);
    seen.clear();
    keep.forEach(id => seen.add(id));
  }
  const picked = pickTop(evs, PICK);
  const pickedIds = new Set(picked.map(e => e.id));
  return {
    transfers: evs.map(e => ({ ...e, onPitch: pickedIds.has(e.id) })),
    picked,
    state: {
      ...state, seen, lastPollCount: evs.length,
      totalRead: (state?.totalRead ?? 0) + evs.length,
      totalShown: (state?.totalShown ?? 0) + picked.length,
    },
  };
}
