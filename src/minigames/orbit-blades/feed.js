import { parseLog } from '../../chain/parse.js';
import { TRANSFER_TOPIC, USDC } from '../../config.js';
import { backfill as readBackfill } from '../../venue/backfill.js';
import { attachTransferCache, createTransferCache, ensureTransfers } from '../beat/transfers.js';

const KEEP = 600;
const FRESH_MS = 12_000;
const MAX_BYTES = 60_000;
const MAX_BLOCKS = 36;

export function shortenAddress(value) {
  if (typeof value !== 'string' || !/^0x[\da-f]{40}$/i.test(value) || /^0x0{40}$/i.test(value)) return undefined;
  return value.slice(0, 6).toLowerCase() + '…' + value.slice(-4).toLowerCase();
}

export function createOrbitFeed({ net, bus, signal, backfill = readBackfill }) {
  const mainnet = net?.key === 'mainnet';
  const controller = new AbortController();
  const readSignal = controller.signal;
  const cache = createTransferCache({ max: KEEP });
  const seen = new Set(), addressBook = new Map(), names = [];
  const pending = [];
  let lastTransfer = -Infinity, lastBus = -Infinity, running, seeded = false, cursor;
  let attempts = 0, windowSize = MAX_BLOCKS, overflow = 0;

  function rememberAddresses(list) {
    for (const { from, to } of list) {
      for (const address of [from, to]) {
        const name = shortenAddress(address);
        if (!name) continue;
        addressBook.delete(name);
        addressBook.set(name, true);
        if (addressBook.size > 48) addressBook.delete(addressBook.keys().next().value);
      }
    }
    names.length = 0;
    for (const name of addressBook.keys()) names.push(name);
    names.reverse();
  }

  function accept(now) {
    for (const { key, amount } of cache.snapshot()) {
      if (seen.has(key)) continue;
      seen.add(key);
      pending.push(amount);
      lastTransfer = now;
    }
    // 保留比缓存更长的去重窗口，以覆盖总线与后续轮询的重叠区块。
    while (seen.size > KEEP * 4) seen.delete(seen.values().next().value);
    if (pending.length > KEEP) pending.splice(0, pending.length - KEEP);
  }

  const off = mainnet ? attachTransferCache({
    on(type, handler) {
      return bus.on(type, transfers => {
        lastBus = Date.now();
        rememberAddresses(transfers);
        handler(transfers);
        accept(lastBus);
      });
    },
  }, cache) : undefined;

  async function read(options) {
    const page = await backfill({ ...options, id: 'minigame-orbit-blades', strictMaxRequests: true, keepEmptyOnError: true });
    readSignal.throwIfAborted();
    const parsed = [];
    for (const log of page.logs) {
      if (!log || log.removed || typeof log.address !== 'string' || log.address.toLowerCase() !== USDC
        || typeof log.topics?.[0] !== 'string' || log.topics[0].toLowerCase() !== TRANSFER_TOPIC) continue;
      const transfer = parseLog(log);
      if (transfer && Number.isSafeInteger(transfer.block) && Number.isSafeInteger(transfer.idx)) parsed.push(transfer);
    }
    if (parsed.length) {
      parsed.sort((a, b) => a.block - b.block || a.idx - b.idx);
      rememberAddresses(parsed);
      cache.add(parsed.map(({ id, amount, blockTime, seenAt }) => ({ key: id, amount, at: blockTime ?? seenAt })));
    }
    return page;
  }

  function poll(now = Date.now()) {
    if (!mainnet || readSignal.aborted || now - lastBus < FRESH_MS) return Promise.resolve();
    if (running) return running;
    attempts++;
    running = (async () => {
      try {
        if (!seeded) {
          await ensureTransfers({ cache, net,
            backfill: async options => {
              const page = await read(options);
              if (options.beforeBlock > 0 && page.coveredFromBlock != null) cursor = page.endBlock ?? page.head;
              return page;
            },
            now, signal: readSignal, min: 1,
          });
          seeded = true;
        } else {
          const options = { net, address: USDC, topics: [TRANSFER_TOPIC], signal: readSignal, minutes: .35,
            includeHead: true, strictMaxBytes: true, maxRequests: 1 };
          const latest = await read({ ...options, beforeBlock: 0, maxBytes: MAX_BYTES });
          const head = latest.head;
          const fromBlock = cursor == null ? Math.max(0, head - MAX_BLOCKS + 1) : cursor + 1;
          const budget = MAX_BYTES - latest.bytes;
          if (!Number.isSafeInteger(head) || fromBlock > head || budget <= 0) return;
          const count = Math.min(windowSize, head - fromBlock + 1);
          const end = fromBlock + count - 1;
          const page = await read({ ...options, head, fromBlock, beforeBlock: end + 1, pageBlocks: count, maxBytes: budget });
          if (page.coveredFromBlock === fromBlock) {
            cursor = end;
            if (page.bytes < budget / 3) windowSize = Math.min(MAX_BLOCKS, windowSize * 2);
          } else if (page.bytes >= budget) {
            if (count > 1) windowSize = Math.max(1, Math.floor(count / 2));
            // 单块已超预算时记录缺失并推进，避免此后所有新块一起卡住。
            else { overflow++; cursor = end; }
          }
        }
      } catch {
        // 请求失败时，模拟按原节奏补给，并在下一次轮询重试。
      } finally {
        if (!readSignal.aborted) accept(now);
      }
    })().finally(() => { running = undefined; });
    return running;
  }

  function dispose() {
    if (readSignal.aborted) return;
    controller.abort();
    signal?.removeEventListener('abort', dispose);
    off?.();
  }

  if (signal?.aborted) dispose();
  else signal?.addEventListener('abort', dispose, { once: true });
  return { names, poll, dispose, offline: (now = Date.now()) => now - lastTransfer > FRESH_MS,
    get attempts() { return attempts; },
    get overflow() { return overflow; },
    drain(consume, max = 18) {
      const count = Math.min(pending.length, max);
      for (let i = 0; i < count; i++) consume(pending[i]);
      if (count) pending.splice(0, count);
    },
  };
}
