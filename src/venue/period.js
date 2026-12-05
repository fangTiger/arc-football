const KEEP = 6;

export function createPeriod({ lengthMs, now = Date.now, snapshot = () => undefined }) {
  if (!Number.isSafeInteger(lengthMs) || lengthMs <= 0) throw new RangeError('周期长度必须为正整数毫秒');
  const align = time => {
    if (!Number.isFinite(time)) throw new RangeError('周期时间必须为有限毫秒数');
    return Math.floor(time / lengthMs) * lengthMs;
  };
  const bounds = start => ({ start, end: start + lengthMs });
  let start = align(now());
  const history = [];

  return {
    get current() { return bounds(start); },
    get history() { return structuredClone(history); },
    roll(time = now()) {
      const next = align(time);
      if (next <= start) return null;
      const data = structuredClone(snapshot(bounds(start)));
      // 挂起期间没有处理事件，只补齐仍会保留的空周期。
      for (let at = Math.max(start, next - KEEP * lengthMs); at < next; at += lengthMs) {
        const value = at === start ? data : undefined;
        history.push({ ...bounds(at), empty: value == null, data: value });
      }
      history.splice(0, Math.max(0, history.length - KEEP));
      start = next;
      return structuredClone(history.at(-1));
    },
  };
}
