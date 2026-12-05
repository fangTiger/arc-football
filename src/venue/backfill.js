import { rpc as readRpc } from '../chain/rpc.js';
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

  async function read({ net, address, topics, minutes, maxBytes, head, blockSeconds }) {
    const addresses = [...new Set([address].flat().filter(value => typeof value === 'string')
      .map(value => value.toLowerCase()).filter(value => addressPattern.test(value) && value !== USDC_NATIVE_LOG))];
    const result = { logs: [], bytes: 0, truncated: false };
    if (!addresses.length || minutes === 0) return result;
    if (!Number.isFinite(minutes) || minutes < 0 || !Number.isFinite(maxBytes) || maxBytes <= 0) {
      throw new RangeError('回填时长和字节上限必须有效');
    }
    const tokens = bucket(net.key);
    if (head == null) {
      await tokens.acquire('backfill');
      head = await rpc(net.rpc, 'eth_blockNumber', []);
    }
    head = Number(head);
    if (!Number.isSafeInteger(head) || head < 0) throw new RangeError('回填区块高度无效');
    const seconds = Number.isFinite(blockSeconds) && blockSeconds > 0 ? blockSeconds : ESTIMATED_BLOCK_SECONDS;
    const start = Math.max(0, head + 1 - Math.ceil(minutes * 60 / seconds));
    const pages = [];
    for (let to = head; to >= start; to -= PAGE_BLOCKS) {
      const from = Math.max(start, to - PAGE_BLOCKS + 1);
      await tokens.acquire('backfill');
      let bytes;
      const logs = await rpc(net.rpc, 'eth_getLogs', [{
        address: addresses, topics, fromBlock: hex(from), toBlock: hex(to),
      }], undefined, n => { bytes = n; });
      if (!Array.isArray(logs)) throw new TypeError('回填日志响应无效');
      result.bytes += bytes ?? encoder.encode(JSON.stringify(logs)).byteLength;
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
