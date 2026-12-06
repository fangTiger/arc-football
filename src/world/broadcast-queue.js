const DISPLAY_MS = 6000;
const MERGE_MS = 20_000;
const LIMIT = 20;

export function createBroadcastQueue() {
  const pending = [];
  const recent = new Map();
  let current, until;

  return {
    push(entry, now) {
      const previous = recent.get(entry.place);
      if (previous && now - previous.at < MERGE_MS) {
        previous.entry = entry;
        return;
      }
      for (const [place, record] of recent) {
        if (now - record.at >= MERGE_MS && record !== current && !pending.includes(record)) recent.delete(place);
      }
      // 等待中的消息更新到最新值，队列位置保持不变。
      if (previous && pending.includes(previous)) {
        previous.entry = entry;
        return;
      }
      const record = { entry, at: now };
      recent.set(entry.place, record);
      if (pending.length === LIMIT) pending.shift();
      pending.push(record);
    },
    read(now) {
      if (current && now < until) return current.entry;
      current = pending.shift();
      if (current) {
        current.at = now;
        until = now + DISPLAY_MS;
      }
      return current?.entry ?? null;
    },
  };
}
