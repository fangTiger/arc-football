// 极简事件总线：数据层 → 比赛引擎 → 渲染/UI 单向流动
const map = new Map();
const retainedKinds = new Set(['whale', 'x402', 'mint', 'burn', 'bridge', 'fx.settle', 'supply.reason', 'vault']);
const MAX_EVENTS = 3000, HISTORY_MS = 60 * 60_000;
const ring = [];
let first = 0, count = 0;

function discardOldest() {
  ring[first] = undefined;
  first = (first + 1) % MAX_EVENTS;
  count--;
}

function expire(now) {
  while (count && ring[first].at <= now - HISTORY_MS) discardOldest();
}

export const bus = {
  on(type, fn) { if (!map.has(type)) map.set(type, new Set()); map.get(type).add(fn); return () => map.get(type).delete(fn); },
  emit(type, payload) {
    if (type === 'city:events') {
      const at = Date.now();
      expire(at);
      for (const event of payload?.compound ?? []) {
        if (!retainedKinds.has(event.kind)) continue;
        if (count === MAX_EVENTS) discardOldest();
        ring[(first + count++) % MAX_EVENTS] = { at, event: { ...event } };
      }
    }
    for (const fn of map.get(type) ?? []) { try { fn(payload); } catch (e) { console.error(`事件处理出错：${type}`, e); } }
  },
  // sinceMs 是页面接收事件的绝对毫秒时间；结果按链上顺序回放。
  history({ kinds, sinceMs = -Infinity } = {}) {
    expire(Date.now());
    const selected = kinds && new Set(kinds);
    const events = [];
    for (let i = 0; i < count; i++) {
      const { at, event } = ring[(first + i) % MAX_EVENTS];
      if (at >= sinceMs && (!selected || selected.has(event.kind))) events.push({ ...event });
    }
    return events.sort((a, b) => (a.block ?? Infinity) - (b.block ?? Infinity)
      || (a.idx ?? a.ref?.logIndex ?? 0) - (b.idx ?? b.ref?.logIndex ?? 0));
  },
};
