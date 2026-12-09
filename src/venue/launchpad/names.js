import { encodeAggregate3, decodeAggregate3, MULTICALL3 } from '../../chain/multicall.js';
import { shortAddress } from '../log-fields.js';
import { createBudgetReader } from './source.js';
import { isAddress } from './filters.js';

export const METADATA_CALLS = ['0x06fdde03', '0x95d89b41', '0x313ce567'];
const decoder = new TextDecoder();
const dataWord = /^0x[0-9a-f]{64}$/i;
const batchSize = 12;

export function cleanName(value) {
  const characters = [...value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu, '').trim().normalize('NFC')];
  return characters.length > 24 ? characters.slice(0, 24).join('') + '…' : characters.join('') || undefined;
}

export function decodeName(data) {
  if (typeof data !== 'string' || !/^0x(?:[0-9a-f]{2})+$/i.test(data)) return;
  let hex = data.slice(2);
  if (hex.length !== 64) {
    if (hex.length < 128 || BigInt('0x' + hex.slice(0, 64)) !== 32n) return;
    const length = BigInt('0x' + hex.slice(64, 128));
    if (length * 2n > BigInt(hex.length - 128)) return;
    hex = hex.slice(128, 128 + Number(length) * 2);
  }
  return cleanName(decoder.decode(Uint8Array.from(hex.match(/../g) ?? [], byte => parseInt(byte, 16))));
}

export function decodeDecimals(data) {
  if (!dataWord.test(data)) return;
  const decimals = Number(data);
  return decimals <= 255 ? decimals : undefined;
}

export function tokenLabel(names, address) {
  const metadata = names.get(address), fallback = shortAddress(address);
  return { name: metadata?.name ?? fallback, symbol: metadata?.symbol ?? fallback };
}

// 名称牌与发射榜：上行只放代币名称（没有名称时用符号），下行固定放一次地址缩写，避免上下重复。
// 名称尚未读到时上行显示“读取名称中”，确认链上没有名称时显示“未命名”。
export function plateLabel(names, address, text = {}) {
  const metadata = names.get(address);
  const title = metadata?.name ?? metadata?.symbol ?? (names.has(address) ? text.unnamed : text.loading);
  return { title: title ?? shortAddress(address), address: shortAddress(address) };
}

export function createMetadataReader(net, onChange) {
  const names = new Map(), senders = new Map();
  let visit;
  function start(signal) {
    const reader = createBudgetReader({ net, signal, limits: { maxRequests: Infinity, maxBytes: Infinity }, priority: 'receipt' });
    visit = { signal, reader, queued: new Set(), requested: new Set(), senderRequests: new Set(), fetching: false };
  }
  async function flush(active) {
    if (active.fetching) return;
    active.fetching = true;
    try {
      while (active.queued.size && !active.signal.aborted) {
        const batch = [...active.queued].slice(0, batchSize);
        for (const address of batch) active.queued.delete(address);
        const calls = batch.flatMap(target => METADATA_CALLS.map(callData => ({ target, callData })));
        try {
          const data = await active.reader.read('eth_call', [{ to: MULTICALL3, data: encodeAggregate3(calls) }, 'latest'], 48_000);
          const values = decodeAggregate3(data, calls.length);
          batch.forEach((address, i) => {
            const offset = i * METADATA_CALLS.length;
            names.set(address, { name: decodeName(values[offset]), symbol: decodeName(values[offset + 1]),
              decimals: decodeDecimals(values[offset + 2]) });
          });
        } catch {
          // 读取失败：15 秒后允许这批地址重新排队，避免名称牌长期只剩地址。
          active.retryAt = Date.now() + 15_000;
          for (const address of batch) active.requested.delete(address);
        }
        if (!active.signal.aborted) onChange();
      }
    } finally {
      active.fetching = false;
    }
  }
  return {
    names, senders, start,
    queue(addresses) {
      if (!visit || visit.signal.aborted || Date.now() < (visit.retryAt ?? 0)) return;
      for (const address of addresses) {
        if (names.has(address) || visit.requested.has(address)) continue;
        visit.requested.add(address);
        visit.queued.add(address);
      }
      void flush(visit);
    },
    async sender(tx) {
      const active = visit;
      if (!active || active.signal.aborted || senders.has(tx) || active.senderRequests.has(tx)) return;
      active.senderRequests.add(tx);
      let from;
      try {
        const result = await active.reader.read('eth_getTransactionByHash', [tx], 16_000);
        if (isAddress(result?.from)) from = result.from.toLowerCase();
      } catch { /* 发币人暂不可用。 */ }
      if (active.signal.aborted) return;
      if (from) senders.set(tx, from);
      onChange();
    },
    senderLoading(tx) { return !senders.has(tx) && !visit?.senderRequests.has(tx); },
  };
}
