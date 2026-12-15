import { localDay, seasonWindow } from '../calendar.js';

export const SKATER_LIMIT = 40;
export const SNOWMAN_LIMIT = 24;
export const BALL_STEP = 500;
const SNOWMAN_STEP = BALL_STEP * 3;
const WINDOW_MS = 60_000;
const addressShape = /^0x[0-9a-f]{40}$/i;
const zeroAddress = '0x' + '0'.repeat(40);

function liveTransfer(event) {
  const { kind, payload, backfilled, animate, id, hash, idx, ref } = event;
  if (kind !== 'usdc.transfer' || event.removed || backfilled || animate === false ||
      !Number.isFinite(payload?.amount) || payload.amount <= 0) return;
  const tx = hash ?? ref?.tx, index = idx ?? ref?.logIndex;
  return tx && Number.isSafeInteger(index) ? tx.toLowerCase() + ':' + index : id;
}

function readable(data) {
  return {
    transfersSeen: Number.isSafeInteger(data.transfersSeen) ? Math.max(0, data.transfersSeen) : 0,
    snowmen: Array.isArray(data.snowmen) ? data.snowmen.filter(row =>
      Number.isSafeInteger(row?.n) && row.n > 0 && typeof row.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.day)).slice(-SNOWMAN_LIMIT) : [],
  };
}

export function createParkLedger({ storage, net = 'mainnet' }) {
  const recent = new Map(), seen = new Map();
  let year;

  function selectSeason(date) {
    const next = seasonWindow(date).year;
    if (next !== year) {
      recent.clear();
      seen.clear();
      year = next;
    }
  }

  return {
    ingest({ raw = [], ranges }, wall, date) {
      selectSeason(date);
      if (!raw.length) return;
      const data = storage.get(date);
      const { snowmen, ...entry } = readable(data);
      const before = entry.transfersSeen;
      let count = before;
      const through = data.parkHeads?.[net] ?? 0;
      const range = ranges?.primary;
      for (const [key, at] of seen) {
        if (at > wall - WINDOW_MS * 2) break;
        seen.delete(key);
      }

      for (const event of raw) {
        const key = liveTransfer(event);
        if (!key || seen.has(key)) continue;
        seen.set(key, wall);
        const at = Number.isFinite(event.blockTime) ? Math.min(event.blockTime, wall) : wall;
        if (at > wall - WINDOW_MS) {
          const participants = new Set([event.payload.from, event.payload.to].filter(value =>
            typeof value === 'string' && addressShape.test(value)).map(value => value.toLowerCase()));
          participants.delete(zeroAddress);
          for (const address of participants) {
            const appearances = recent.get(address) ?? [];
            appearances.push(at);
            appearances.sort((a, b) => b - a);
            appearances.length = Math.min(appearances.length, 3);
            recent.set(address, appearances);
          }
        }
        // 重载后的首轮主轮询会向前取十块，以已处理的区间终点去重。
        if (range && event.block <= through) continue;
        count++;
        if (count % SNOWMAN_STEP === 0) snowmen.push({ day: localDay(date), n: count });
      }

      if (count !== before) {
        storage.update(date, {
          transfersSeen: count, snowmen: snowmen.slice(-SNOWMAN_LIMIT),
          ...(Number.isSafeInteger(range?.to) && range.to > through ? { parkHeads: { ...data.parkHeads, [net]: range.to } } : {}),
        });
      }
    },
    skaters(wall) {
      const active = [];
      for (const [address, appearances] of recent) {
        if (appearances[0] <= wall - WINDOW_MS) recent.delete(address);
        else active.push({ address, at: appearances[0], spinning: appearances[2] > wall - WINDOW_MS });
      }
      return active.sort((a, b) => b.at - a.at).slice(0, SKATER_LIMIT);
    },
    read(date) {
      selectSeason(date);
      const record = readable(storage.get(date));
      return { ...record, snowballs: Math.floor(record.transfersSeen / BALL_STEP) % 3 };
    },
  };
}

export function createRinkEtching() {
  let digits = null, refreshAt = 0;
  return {
    update(now, head) {
      if (now < refreshAt || !Number.isSafeInteger(head) || head <= 0) return digits;
      refreshAt = now + 10_000;
      return digits = String(head % 10_000).padStart(4, '0');
    },
  };
}
