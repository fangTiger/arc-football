import { watchPlace } from './footprint.js';

const cooldown = 30_000;
export function createWatchAlerts(net) {
  const last = new Map();
  return (entries, transfers, now, previousBlock) => {
    if (!Number.isSafeInteger(previousBlock)) return [];
    const pending = new Map(entries.map(entry => [entry.address, entry]));
    for (const address of last.keys()) if (!pending.has(address)) last.delete(address);
    for (const [address, at] of last) if (now - at < cooldown) pending.delete(address);
    const alerts = [];
    for (const event of [...transfers].sort((a, b) => b.block - a.block || (b.idx ?? 0) - (a.idx ?? 0))) {
      if (!pending.size) break;
      if (event.block <= previousBlock) continue;
      const from = pending.get(event.from), to = pending.get(event.to);
      for (const entry of new Set([to, from])) {
        if (!entry) continue;
        pending.delete(entry.address);
        last.set(entry.address, now);
        const direction = entry === to ? 'received' : 'sent';
        const place = watchPlace(entry === to ? event.from : event.to, entry.address, net);
        alerts.push({ ...entry, direction, place, event });
      }
    }
    return alerts;
  };
}
