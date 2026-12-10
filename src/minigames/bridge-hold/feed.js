import { attachTransferCache, createTransferCache, ensureTransfers } from '../beat/transfers.js';
import { backfill } from '../../venue/backfill.js';

const POLL = 12_000;
const FRESH = 42_000;

export function startFeed(ctx, onWhale) {
  if (ctx.net?.key !== 'mainnet' || ctx.signal.aborted) {
    return { get rate() { return undefined; }, get count() { return 0; }, dispose() {} };
  }
  const cache = createTransferCache({ max: 160 });
  const controller = new AbortController();
  const { signal } = controller;
  let count = 0, latest = 0, rate, lastBus = -Infinity, timer;
  const off = attachTransferCache(ctx.bus, cache);
  // 实时流先进入缓存，后续监听器可以读取完整快照。
  const offInspect = ctx.bus.on('transfers', () => {
    lastBus = Date.now();
    inspect(cache);
  });

  function inspect(source) {
    const sample = source.snapshot();
    if (!sample.length) return;
    const now = Date.now();
    count = sample.length;
    latest = sample.at(-1).at;
    rate = source.rate;
    for (const entry of sample) {
      if (now - entry.at <= FRESH) onWhale(entry);
    }
  }

  async function poll() {
    if (signal.aborted) return;
    try {
      if (!document.hidden && Date.now() - lastBus >= POLL) {
        // 每次以临时窗口查询新链头，让最近样本可以过期。
        const busAtStart = lastBus;
        const page = createTransferCache({ max: 160 });
        await ensureTransfers({ cache: page, backfill: options => backfill({
          ...options, id: 'minigame-bridge-hold', strictMaxRequests: true,
        }), net: ctx.net, signal, now: Date.now() });
        if (!signal.aborted && lastBus === busAtStart) inspect(page);
      }
    } finally {
      if (!signal.aborted) timer = setTimeout(poll, POLL);
    }
  }

  function dispose() {
    if (signal.aborted) return;
    controller.abort();
    clearTimeout(timer);
    off();
    offInspect();
    ctx.signal.removeEventListener('abort', dispose);
  }

  ctx.signal.addEventListener('abort', dispose, { once: true });
  timer = setTimeout(poll, 0);
  return { get rate() { return Date.now() - latest <= FRESH ? rate : undefined; }, get count() { return count; }, dispose };
}
