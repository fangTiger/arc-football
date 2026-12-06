const DISPLAY_MS = 6000;
const LIMIT = 20;

export function createBroadcastQueue() {
  const pending = [];
  let current, until, latest;

  return {
    push(entry, now) {
      const previous = current?.entry.place === entry.place && now < until
        ? current : pending.find(record => record.entry.place === entry.place);
      if (previous) Object.assign(previous, { entry, at: now });
      else {
        if (pending.length === LIMIT) pending.shift();
        pending.push({ entry, at: now });
      }
    },
    read(now) {
      if (current && now < until) return current.entry;
      current = pending.shift();
      if (current) {
        latest = current;
        until = now + DISPLAY_MS;
      }
      return current?.entry ?? null;
    },
    latest(now) {
      return latest && now - latest.at < 600_000 ? latest : null;
    },
  };
}
