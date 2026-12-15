import { localDay } from '../calendar.js';

const hour = 3_600_000;
export const treeFreshMs = 180_000;
const expiry = (rows, at, window) => {
  for (const [key, row] of rows) if (row.at <= at - window) rows.delete(key);
};

export function createTreeLedger() {
  const observed = new Map(), historical = new Map(), fresh = new Map();
  let count = 0, today = 0, day;
  function resetDay(at) {
    const next = localDay(new Date(at));
    if (next !== day) { day = next; today = 0; }
  }
  return {
    add(event, now) {
      const { id, kind, payload } = event;
      if (kind !== 'usdc.transfer' || !id || !Number.isFinite(payload?.amount) || payload.amount <= 0 ||
          observed.has(id) || event.backfilled) return;
      const row = { amount: payload.amount, from: payload.from, hash: event.hash ?? event.ref?.tx,
        at: Math.min(event.blockTime || now, now), received: now, index: count++, block: event.block, payload };
      observed.set(id, row);
      fresh.set(row.index, { ...row, at: now });
      resetDay(now);
      today++;
      return row;
    },
    snapshot(events) {
      for (const event of events) {
        const { payload } = event;
        const at = event.blockTime ?? event.at;
        if (!(event.kind === 'usdc.transfer' || event.kind === 'whale' && payload?.symbol === 'USDC') ||
            !Number.isFinite(payload?.amount) || payload.amount <= 0 || !Number.isFinite(at)) continue;
        const hash = event.hash ?? event.ref?.tx;
        historical.set(event.id ?? [hash, event.idx, at, payload.amount].join(':'), { amount: payload.amount, at, hash, block: event.block, payload });
      }
    },
    freshLights: () => fresh.values(),
    read(now) {
      resetDay(now);
      expiry(observed, now, hour);
      expiry(historical, now, hour);
      expiry(fresh, now, treeFreshMs);
      let largest;
      for (const rows of [observed, historical]) {
        for (const row of rows.values()) if (row.at <= now && row.amount > (largest?.amount ?? 0)) largest = row;
      }
      return { count, today, fresh: fresh.size, largest };
    },
  };
}
