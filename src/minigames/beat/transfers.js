import { HEX_RE, parseLog } from '../../chain/parse.js';
import { TRANSFER_TOPIC, USDC } from '../../config.js';

const ESTIMATED_BLOCK_SECONDS = 0.55;
const MAX_BYTES = 60_000;
export const FULL_SONG_TRANSFERS = 120;
const isQuantity = value => typeof value === 'string' && value.length > 2 && HEX_RE.test(value);
const isPositive = value => Number.isFinite(value) && value > 0;

export function createTransferCache({ max = 600 } = {}) {
  if (!Number.isSafeInteger(max) || max < 0) throw new RangeError('转账缓存容量必须是非负整数');
  const entries = new Map();
  let rate;
  return {
    add(list) {
      for (const { key, at, amount } of list) {
        if (typeof key === 'string' && key && Number.isFinite(at) && isPositive(amount) && !entries.has(key)) {
          entries.set(key, { key, at, amount });
        }
      }
      const ordered = [...entries.values()].sort((a, b) => a.at - b.at
        || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      entries.clear();
      const kept = ordered.slice(Math.max(0, ordered.length - max));
      for (const entry of kept) entries.set(entry.key, entry);
      const span = kept.length >= 10 ? kept.at(-1).at - kept[0].at : 0;
      const perSecond = kept.length * 1000 / span;
      rate = isPositive(span) && isPositive(perSecond) ? perSecond : undefined;
    },
    snapshot() { return [...entries.values()].map(entry => ({ ...entry })); },
    get size() { return entries.size; },
    get rate() { return rate; },
  };
}

export function attachTransferCache(bus, cache) {
  // 球场转账事件已按 USDC 合约和 Transfer 主题过滤，并在缺少区块时间时提供轮询观测时间。
  return bus.on('transfers', transfers => {
    cache.add(transfers.map(({ id, blockTime, seenAt, amount }) => ({
      key: id, at: blockTime ?? seenAt, amount,
    })));
  });
}

function parseBackfillTransfer(log, now, head, blockSeconds) {
  if (!log || log.removed) return null;
  const { address, topics, transactionHash, data, blockNumber, logIndex } = log;
  if (typeof address !== 'string' || address.toLowerCase() !== USDC
    || !Array.isArray(topics) || topics.length < 3 || topics.some(topic => typeof topic !== 'string')
    || topics[0].toLowerCase() !== TRANSFER_TOPIC || typeof transactionHash !== 'string'
    || !isQuantity(data) || !isQuantity(blockNumber) || !isQuantity(logIndex)) return null;

  const parsed = parseLog(log, now);
  if (!parsed || !Number.isSafeInteger(parsed.idx) || !Number.isSafeInteger(parsed.block) || parsed.block > head) return null;

  const { id, block, blockTime, amountRaw } = parsed;
  const whole = amountRaw / 1_000_000n;
  const fraction = String(amountRaw % 1_000_000n).padStart(6, '0');
  return { key: id, at: blockTime ?? now - (head - block) * blockSeconds * 1000, amount: Number(`${whole}.${fraction}`) };
}

export async function ensureTransfers({
  cache, backfill, net, signal, now, head, blockSeconds, beforeBlock, min = FULL_SONG_TRANSFERS,
}) {
  let requests = 0, bytes = 0, pages = 0, overflow = false;
  const snapshot = () => {
    // 缓存已用标识稳定排序，去重标识留在会话缓存。
    const transfers = cache.snapshot().map(({ at, amount }) => ({ at, amount }));
    return { transfers, requests, bytes, pages, overflow, source: requests ? 'bus+backfill' : 'bus', short: transfers.length < min };
  };
  if (cache.size >= min || signal?.aborted) return snapshot();

  const seconds = isPositive(blockSeconds) ? blockSeconds : ESTIMATED_BLOCK_SECONDS;
  let duration = Math.max(4, Math.min(30, 22_000 / 634 / (cache.rate ?? 3)));
  // 每次开局读取当前窗口，避免回填服务按场所标识复用旧响应。
  signal ??= new AbortController().signal;
  async function read(pageBlocks, beforeBlock, fromBlock) {
    const result = await backfill({
      id: 'minigame-beat', net, address: USDC, topics: [TRANSFER_TOPIC],
      minutes: pageBlocks * seconds / 60, pageBlocks, beforeBlock, fromBlock,
      maxBytes: MAX_BYTES - bytes, strictMaxBytes: true, maxRequests: 1, includeHead: true,
      signal, head, blockSeconds: seconds,
    });
    signal.throwIfAborted();
    requests += result.requests;
    bytes += result.bytes;
    return result;
  }

  const transfers = [];
  try {
    if (head == null) {
      // 将历史窗口终点设到创世块之前，本次只查询链头。
      head = (await read(1, 0)).head;
    }
    let end = Math.min(Number(head) + 1, beforeBlock ?? Infinity);
    for (let attempt = requests; attempt < 2 && end > 0 && bytes < MAX_BYTES && duration > 0; attempt++) {
      const pageBlocks = Math.ceil(duration / seconds);
      const from = Math.max(0, end - pageBlocks);
      const page = await read(pageBlocks, end, from);
      if (page.truncated && page.coveredFromBlock == null) {
        overflow = true;
        break;
      }
      if (page.coveredFromBlock != null) pages++;
      const latest = Number(page.head ?? head);
      if (Number.isSafeInteger(latest) && latest >= 0 && Number.isFinite(now)) {
        const parsed = page.logs.map(log => parseBackfillTransfer(log, now, latest, page.blockSeconds ?? seconds)).filter(Boolean);
        transfers.push(...parsed);
      }
      if (page.coveredFromBlock == null) break;
      const coveredSeconds = (end - page.coveredFromBlock) * seconds;
      const bytesPerSecond = page.bytes / coveredSeconds;
      duration = Math.max(0, Math.min(60, (MAX_BYTES - bytes) * .75 / bytesPerSecond));
      end = page.coveredFromBlock;
    }
  } catch {
    // 读取失败时仍可用此前完整取得的页和会话缓存开局。
  }
  if (signal.aborted) {
    requests = bytes = pages = 0;
    overflow = false;
  } else if (transfers.length) cache.add(transfers);
  return snapshot();
}
