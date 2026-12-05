import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../chain/rpc.js';
import { getNetworkBucket } from '../city/budget.js';
import { USDC_NATIVE_LOG } from '../config.js';

const PAGE_BLOCKS = 2000;
const ESTIMATED_BLOCK_SECONDS = .55;
const addressPattern = /^0x[0-9a-f]{40}$/;
const encoder = new TextEncoder();
const hex = n => '0x' + n.toString(16);

/** 同一场所复用首次回填结果；由调用方决定如何与实时事件合并。 */
export function createBackfill({ rpc = readRpc, bucket = getNetworkBucket } = {}) {
  const visits = new Map();

  async function read({ net, address, topics, minutes, maxBytes, head, blockSeconds, strictMaxBytes = false }) {
    const addresses = [...new Set([address].flat().filter(value => typeof value === 'string')
      .map(value => value.toLowerCase()).filter(value => addressPattern.test(value) && value !== USDC_NATIVE_LOG))];
    const result = { logs: [], bytes: 0, requests: 0, truncated: false };
    if (!addresses.length || minutes === 0) return result;
    if (!Number.isFinite(minutes) || minutes < 0 || !Number.isFinite(maxBytes) || maxBytes <= 0) {
      throw new RangeError('回填时长和字节上限必须有效');
    }
    const tokens = bucket(net.key);
    async function request(method, params, onBytes, maxBytes) {
      await tokens.acquire('backfill');
      result.requests++;
      return rpc(net.rpc, method, params, undefined, onBytes, maxBytes);
    }
    if (head == null) {
      head = await request('eth_blockNumber', [], bytes => { result.bytes += bytes; },
        strictMaxBytes ? maxBytes : undefined);
    }
    head = Number(head);
    if (!Number.isSafeInteger(head) || head < 0) throw new RangeError('回填区块高度无效');
    const seconds = Number.isFinite(blockSeconds) && blockSeconds > 0 ? blockSeconds : ESTIMATED_BLOCK_SECONDS;
    const start = Math.max(0, head + 1 - Math.ceil(minutes * 60 / seconds));
    const pages = [];
    for (let to = head; to >= start; to -= PAGE_BLOCKS) {
      const from = Math.max(start, to - PAGE_BLOCKS + 1);
      const remaining = maxBytes - result.bytes;
      if (remaining <= 0) { result.truncated = true; break; }
      let bytes, logs;
      try {
        logs = await request('eth_getLogs', [{
          address: addresses, topics, fromBlock: hex(from), toBlock: hex(to),
        }], n => { bytes = n; }, strictMaxBytes ? remaining : undefined);
      } catch (error) {
        if (!strictMaxBytes || error.code !== RPC_RESPONSE_LIMIT) throw error;
        result.bytes = maxBytes;
        result.truncated = true;
        break;
      }
      if (!Array.isArray(logs)) throw new TypeError('回填日志响应无效');
      const used = bytes ?? encoder.encode(JSON.stringify(logs)).byteLength;
      if (strictMaxBytes && used > remaining) {
        result.bytes = maxBytes;
        result.truncated = true;
        break;
      }
      result.bytes += used;
      pages.push(logs.filter(log => log?.address?.toLowerCase?.() !== USDC_NATIVE_LOG));
      if (result.bytes >= maxBytes) { result.truncated = true; break; }
    }
    result.logs = pages.reverse().flat();
    return result;
  }

  return options => {
    const { id, net, address, topics } = options;
    const key = id ?? JSON.stringify([net.key, address, topics]);
    if (!visits.has(key)) visits.set(key, read(options));
    return visits.get(key);
  };
}

export const backfill = createBackfill();
