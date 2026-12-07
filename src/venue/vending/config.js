import { assemble } from '../../city/assemble.js';
import { getNetworkBucket } from '../../city/budget.js';
import { classify } from '../../city/classify.js';
import { REGISTRY } from '../../city/registry.js';
import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../../chain/rpc.js';
import { USDC, TRANSFER_TOPIC } from '../../config.js';
import { ADDRESS, PERIOD_MS } from './rules.js';

const MAX_BYTES = 80_000;
const MAX_REQUESTS = 6;
const BLOCK_MS = 550;
const encoder = new TextEncoder();
const hex = n => '0x' + n.toString(16);

export function createVendingBackfill({ rpc = readRpc, bucket = getNetworkBucket, now = Date.now } = {}) {
  return async function read({ net, history = [], head: observedHead, fromBlock, blockSeconds = BLOCK_MS / 1000, now: requestedAt, signal }) {
    const registry = REGISTRY[net.key];
    const authTopic = Object.keys(registry.events).find(topic => registry.events[topic] === 'AuthorizationUsed');
    const result = { events: [], requests: 0, bytes: 0, incomplete: false };
    const started = requestedAt ?? now(), cutoff = started - PERIOD_MS;
    const blockMs = blockSeconds * 1000;
    const earliest = (signal ? [] : history).filter(event => Number.isSafeInteger(event.block)).reduce((first, event) =>
      !first || event.block < first.block ? event : first, null);
    const tokens = bucket(net.key);

    async function request(method, params) {
      const remaining = MAX_BYTES - result.bytes;
      if (result.requests >= MAX_REQUESTS || remaining <= 0) {
        result.incomplete = true;
        return;
      }
      await tokens.acquire('backfill', signal);
      signal?.throwIfAborted();
      result.requests++;
      let bytes;
      try {
        const value = await rpc(net.rpc, method, params, undefined, n => { bytes = n; }, remaining, signal);
        bytes ??= encoder.encode(JSON.stringify(value ?? null)).byteLength;
        result.bytes += Math.min(remaining, bytes);
        if (bytes <= remaining && (method !== 'eth_getLogs' || Array.isArray(value))) return value;
      } catch (error) {
        signal?.throwIfAborted();
        if (signal && error.code !== RPC_RESPONSE_LIMIT) throw error;
        result.bytes += error.code === RPC_RESPONSE_LIMIT ? remaining : Math.min(remaining, bytes ?? 0);
      }
      result.incomplete = true;
    }

    const head = earliest ? earliest.block - 1 : observedHead ?? Number(await request('eth_blockNumber', []));
    const anchor = earliest?.blockTime ?? earliest?.seenAt ?? started;
    const from = Math.max(0, fromBlock ?? head + 1 - Math.ceil((anchor - cutoff) / blockMs));
    if (Number.isSafeInteger(head) && head >= from) {
      const filter = { address: USDC, fromBlock: hex(from), toBlock: hex(head) };
      const readLogs = topics => request('eth_getLogs', [{ ...filter, topics }]);
      const classifyLogs = logs => (logs ?? []).filter(log => !log?.removed).map(log => classify(log, registry))
        .filter(event => event && (fromBlock != null || (event.blockTime ?? anchor - (head - event.block) * blockMs) >= cutoff));
      const authorizations = classifyLogs(await readLogs([authTopic])).filter(event => event.kind === 'usdc.auth');
      const payers = [...new Set(authorizations.map(({ payload }) => '0x' + payload.authorizer.slice(2).padStart(64, '0')))];
      for (let i = 0; i < payers.length && !result.incomplete; i += 10) {
        const group = payers.slice(i, i + 10);
        const transfers = classifyLogs(await readLogs([TRANSFER_TOPIC, group])).filter(event => event.kind === 'usdc.transfer');
        const selected = new Set(group.map(topic => '0x' + topic.slice(-40)));
        const paired = assemble([...authorizations.filter(event => selected.has(event.payload.authorizer)), ...transfers]).events;
        result.events.push(...paired.filter(({ kind }) => kind === 'x402').map(event => ({
          ...event, blockTime: event.blockTime ?? anchor - (head - event.block) * blockMs, backfilled: true,
        })));
      }
    } else if (!Number.isSafeInteger(head)) result.incomplete = true;
    if (signal && Number.isSafeInteger(head)) Object.assign(result, { head, blockSeconds,
      ...(!result.incomplete && { coveredFromBlock: from }) });
    if (!result.events.length) result.emptyReason = result.incomplete ? 'limit' : 'noSales';
    return result;
  };
}

export function createRunnerCache(net, { rpc = readRpc, bucket = getNetworkBucket } = {}) {
  const cache = new Map(), pending = new Map();
  return {
    get size() { return cache.size; },
    peek: hash => cache.get(hash),
    read(hash) {
      if (cache.has(hash)) {
        const from = cache.get(hash);
        cache.delete(hash);
        cache.set(hash, from);
        return Promise.resolve(from);
      }
      if (pending.has(hash)) return pending.get(hash);
      const read = Promise.resolve().then(async () => {
        await bucket(net.key).acquire('receipt');
        const tx = await rpc(net.rpc, 'eth_getTransactionByHash', [hash]);
        return ADDRESS.test(tx?.from) ? tx.from.toLowerCase() : null;
      }).catch(() => null).then(from => {
        cache.set(hash, from);
        if (cache.size > 200) cache.delete(cache.keys().next().value);
        return from;
      }).finally(() => pending.delete(hash));
      pending.set(hash, read);
      return read;
    },
  };
}
