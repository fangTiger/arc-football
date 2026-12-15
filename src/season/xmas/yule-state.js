const WINDOW = 10_000;
const MAX_LOGS = 8;
const MAX_KEYS = 8192;

export function createHearth() {
  const seen = new Set(), transfers = [], logs = [];
  let head, headAt = -Infinity, online = true;
  function prune(now) {
    while (transfers.length && now - transfers[0] > WINDOW) transfers.shift();
  }
  return {
    ingest(events, now) {
      prune(now);
      const effects = [];
      for (const event of events) {
        const { kind, payload, hash, idx, block } = event;
        if (event.replay || event.animate === false || event.removed || !/^0x[\da-f]{64}$/i.test(hash) ||
            !Number.isSafeInteger(idx) || !Number.isSafeInteger(block) || payload?.symbol !== 'USDC' ||
            typeof payload.amountRaw !== 'bigint' || payload.amountRaw <= 0n ||
            !['usdc.transfer', 'burn'].includes(kind)) continue;
        const key = hash.toLowerCase() + ':' + idx + ':' + kind;
        if (seen.has(key)) continue;
        seen.add(key);
        if (seen.size > MAX_KEYS) seen.delete(seen.values().next().value);
        const entry = { ...event, key, large: payload.amountRaw >= 100_000_000_000n, observedAt: now };
        if (kind === 'burn') {
          logs.push(entry);
          if (logs.length > MAX_LOGS) logs.shift();
        } else {
          if (transfers.length >= MAX_KEYS) transfers.shift();
          transfers.push(now);
        }
        effects.push(entry);
      }
      return effects;
    },
    block(status, now) {
      online = status.rpcOk !== false;
      if (Number.isSafeInteger(status.head) && (head == null || status.head > head)) {
        head = status.head;
        headAt = now;
      }
    },
    read(now) {
      prune(now);
      const embers = !online || head != null && now - headAt > WINDOW;
      return { head, embers, count: transfers.length, logs: logs.slice(), height: embers ? .08 : .13 + Math.min(.87, Math.log1p(transfers.length) / 5) };
    },
  };
}
