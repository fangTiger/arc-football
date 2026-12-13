const DISPLAY_MS = 6000;
const LIMIT = 20;

export function createBroadcastQueue() {
  const pending = [];
  let current, until, latest;

  function show(record, now) {
    current = latest = record;
    until = now + DISPLAY_MS;
  }

  return {
    canHighlight(entry, now) {
      return !current?.priority || now >= until || entry.tier === 'major' && current.priority === 'medium';
    },
    highlight(entry, now) {
      const index = pending.findIndex(record => record.entry.place === entry.place);
      if (index >= 0) pending.splice(index, 1);
      show({ entry, at: now, priority: entry.tier }, now);
    },
    clearHighlight() { if (current?.priority) current = null; },
    push(entry, now) {
      const previous = !current?.priority && current?.entry.place === entry.place && now < until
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
      if (current) show(current, now);
      return current?.entry ?? null;
    },
    latest(now) {
      return latest && now - latest.at < 600_000 ? latest : null;
    },
  };
}
