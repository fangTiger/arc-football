import { HEX_RE, parseLog } from '../../chain/parse.js';
import { TRANSFER_TOPIC, USDC } from '../../config.js';

const ESTIMATED_BLOCK_SECONDS = 0.55;
const isQuantity = value => typeof value === 'string' && value.length > 2 && HEX_RE.test(value);
const isPositive = value => Number.isFinite(value) && value > 0;

export function createTransferCache({ max = 600 } = {}) {
  if (!Number.isSafeInteger(max) || max < 0) throw new RangeError('转账缓存容量必须是非负整数');
  const entries = new Map();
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
      for (const entry of ordered.slice(Math.max(0, ordered.length - max))) entries.set(entry.key, entry);
    },
    snapshot() { return [...entries.values()].map(entry => ({ ...entry })); },
    get size() { return entries.size; },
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

export async function ensureTransfers({ cache, backfill, net, signal, now, head, blockSeconds, beforeBlock, min = 120 }) {
  const snapshot = (source = 'bus', requests = 0, bytes = 0) => {
    // 缓存已用标识稳定排序，去重标识留在会话缓存。
    const transfers = cache.snapshot().map(({ at, amount }) => ({ at, amount }));
    return { transfers, requests, bytes, source, short: transfers.length < min };
  };
  if (cache.size >= min || signal?.aborted) return snapshot();

  const seconds = isPositive(blockSeconds) ? blockSeconds : ESTIMATED_BLOCK_SECONDS;
  const pageBlocks = Math.ceil(35 / seconds);
  const windowBlocks = pageBlocks * 2;
  // 已知覆盖起点时，两页窗口以覆盖起点之前为终点，时间估算仍使用链头。
  const fromBlock = beforeBlock == null ? undefined : Math.max(0, Math.min(beforeBlock, (head ?? Infinity) + 1) - windowBlocks);
  // 每次开局读取当前窗口，避免回填服务按场所标识复用旧响应。
  signal ??= new AbortController().signal;
  try {
    const result = await backfill({
      id: 'minigame-beat', net, address: USDC, topics: [TRANSFER_TOPIC],
      minutes: windowBlocks * seconds / 60, pageBlocks, beforeBlock, fromBlock,
      maxBytes: 60_000, strictMaxBytes: true, maxRequests: 2, includeHead: true, signal, head, blockSeconds: seconds,
    });
    if (signal.aborted) return snapshot();

    const latest = Number(result.head ?? head);
    if (Number.isSafeInteger(latest) && latest >= 0 && Number.isFinite(now)) {
      const transfers = result.logs.map(log => parseBackfillTransfer(log, now, latest, result.blockSeconds ?? seconds)).filter(Boolean);
      cache.add(transfers);
    }
    return snapshot('bus+backfill', result.requests, result.bytes);
  } catch {
    return snapshot();
  }
}
