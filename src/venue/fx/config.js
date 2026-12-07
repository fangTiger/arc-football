import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../../chain/rpc.js';
import { assemble } from '../../city/assemble.js';
import { getNetworkBucket } from '../../city/budget.js';
import { classify } from '../../city/classify.js';
import { REGISTRY } from '../../city/registry.js';
import { TRANSFER_TOPIC } from '../../config.js';

export const FX_BLOCK_SECONDS = .55;
const LOOKBACK = 3 * 60 * 60;
const MAX_BYTES = 80_000, MAX_REQUESTS = 12, PAGE_BLOCKS = 10_000;
const encoder = new TextEncoder();
const hex = n => '0x' + n.toString(16);
const order = (a, b) => a.block - b.block || a.idx - b.idx;

export function createFxBackfill({ rpc = readRpc, bucket = getNetworkBucket } = {}) {
  return async function read({ net, head, now = Date.now(), blockSeconds = FX_BLOCK_SECONDS, fromBlock: resumeFrom, signal }) {
    const registry = REGISTRY[net.key];
    const address = Object.keys(registry.contracts).find(key => registry.contracts[key].role === 'fx');
    const result = { events: [], requests: 0, bytes: 0, incomplete: false };
    if (!address) return { ...result, emptyReason: 'unsupported' };

    const markIncomplete = reason => {
      result.incomplete = true;
      result.incompleteReason ??= reason;
    };

    const tokens = bucket(net.key);
    let exhausted = false;
    async function request(method, params) {
      const remaining = MAX_BYTES - result.bytes;
      if (exhausted || !remaining || result.requests >= MAX_REQUESTS) {
        markIncomplete(remaining ? 'requests' : 'bytes');
        return null;
      }
      await tokens.acquire('backfill', signal);
      signal?.throwIfAborted();
      result.requests++;
      let bytes;
      try {
        const value = await rpc(net.rpc, method, params, undefined, n => { bytes = n; }, remaining, signal);
        const used = bytes ?? encoder.encode(JSON.stringify({ jsonrpc: '2.0', id: 0, result: value })).byteLength;
        result.bytes += Math.min(remaining, used);
        if (used <= remaining && (method !== 'eth_getLogs' || Array.isArray(value))) return value;
      } catch (error) {
        signal?.throwIfAborted();
        if (signal && error.code !== RPC_RESPONSE_LIMIT) throw error;
        if (error.code === RPC_RESPONSE_LIMIT) bytes = remaining;
        result.bytes += Math.min(remaining, bytes ?? 0);
      }
      exhausted = true;
      markIncomplete(result.bytes >= MAX_BYTES ? 'bytes' : 'rpc');
      return null;
    }

    if (head == null) {
      const height = await request('eth_blockNumber', []);
      head = typeof height === 'string' && /^0x[\da-f]+$/i.test(height) ? Number(height) : NaN;
    }
    if (!Number.isSafeInteger(head) || head < 0) {
      markIncomplete('head');
      return { ...result, emptyReason: result.incompleteReason };
    }
    blockSeconds = Number.isFinite(blockSeconds) && blockSeconds > 0 ? blockSeconds : FX_BLOCK_SECONDS;
    const cutoff = now - LOOKBACK * 1000;
    const fromBlock = Math.max(0, resumeFrom ?? head + 1 - Math.ceil(LOOKBACK / blockSeconds));
    if (signal) Object.assign(result, { head, blockSeconds });
    const events = new Map();
    function classifyLogs(logs) {
      return (logs ?? []).filter(log => !log?.removed).map(log => classify(log, registry)).filter(Boolean)
        .map(event => ({ ...event, backfilled: true,
          blockTime: event.blockTime ?? now - (head - event.block) * blockSeconds * 1000 }))
        .filter(event => resumeFrom != null || event.blockTime >= cutoff);
    }
    function append(batch) {
      for (const event of batch) events.set(event.id, event);
    }

    const addressTopic = '0x' + address.slice(2).padStart(64, '0');
    const assets = Object.keys(registry.contracts).filter(key => ['usdc', 'eurc'].includes(registry.contracts[key].role));
    const query = (address, from, to, topics) => request('eth_getLogs', [{
      address, fromBlock: hex(from), toBlock: hex(to), ...(topics && { topics }),
    }]);
    const fundingPages = [];
    // 先读完生命周期。补资金腿时，每页分别查询转入与转出，再按交易哈希筛选。
    for (let to = head; to >= fromBlock && !exhausted; to -= PAGE_BLOCKS) {
      const from = Math.max(fromBlock, to - PAGE_BLOCKS + 1);
      const logs = await query(address, from, to);
      if (!logs) break;
      const steps = classifyLogs(logs);
      append(steps);
      const funding = steps.filter(event => event.kind !== 'fx.step1').sort(order);
      fundingPages.push({ from, funding });
    }
    for (const { from, funding } of fundingPages) {
      if (!funding.length) {
        if (signal) result.coveredFromBlock = from;
        continue;
      }
      if (exhausted) break;
      if (result.requests + 2 > MAX_REQUESTS) { markIncomplete('requests'); break; }
      const hashes = new Set(funding.map(event => event.hash));
      for (const topics of [[TRANSFER_TOPIC, addressTopic], [TRANSFER_TOPIC, null, addressTopic]]) {
        const logs = await query(assets, funding[0].block, funding.at(-1).block, topics);
        if (!logs) break;
        append(classifyLogs(logs).filter(event => hashes.has(event.hash)));
      }
      if (exhausted) break;
      if (signal) result.coveredFromBlock = from;
    }
    const raw = [...events.values()].sort(order);
    result.events = [...raw, ...assemble(raw).events.filter(e => e.kind === 'fx.settle')
      .map(event => ({ ...event, backfilled: true }))].sort(order);
    if (!result.events.some(event => event.kind.startsWith('fx.'))) {
      result.emptyReason = result.incompleteReason ?? 'noLogs';
    }
    return result;
  };
}
