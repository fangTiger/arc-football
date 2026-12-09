import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../chain/rpc.js';
import { isHistoricalRange } from '../chain/rpc-pool.js';
import { getNetworkBucket } from '../city/budget.js';
import { NETS, USDC_NATIVE_LOG } from '../config.js';

const PAGE_BLOCKS = 2000;
const ESTIMATED_BLOCK_SECONDS = .55;
const addressPattern = /^0x[0-9a-f]{40}$/;
const encoder = new TextEncoder();
const safeAddresses = address => [...new Set([address].flat().filter(value => typeof value === 'string')
  .map(value => value.toLowerCase()).filter(value => addressPattern.test(value) && value !== USDC_NATIVE_LOG))];
const hex = n => '0x' + n.toString(16);

/** 同一场所读取有预算的历史区块，返回最近连续覆盖的范围。 */
export function createBackfill({ rpc = readRpc, bucket = getNetworkBucket } = {}) {
  const visits = new Map();

  async function read({ net, address, topics, minutes, maxBytes, head, blockSeconds, strictMaxBytes = false, companion,
    topicsOnly = false, includeHead = false, beforeBlock = Infinity, fromBlock, signal, pageBlocks = PAGE_BLOCKS, maxPageBlocks = Infinity, maxRequests = Infinity, strictMaxRequests = false, keepPartialOnError = false, keepEmptyOnError = false, fitWindow = false, gateAllRequests = false }) {
    const addresses = safeAddresses(address);
    const result = { logs: [], bytes: 0, requests: 0, truncated: false };
    if ((!addresses.length && !(topicsOnly && address == null && topics?.length)) || minutes === 0) return result;
    if (!Number.isFinite(minutes) || minutes < 0 || !Number.isFinite(maxBytes) || maxBytes <= 0) {
      throw new RangeError('回填时长和字节上限必须有效');
    }
    if (!Number.isSafeInteger(pageBlocks) || pageBlocks < 1) throw new RangeError('回填分页块数必须为正整数');
    if (maxPageBlocks !== Infinity && (!Number.isSafeInteger(maxPageBlocks) || maxPageBlocks < 1)) {
      throw new RangeError('回填最大分页块数必须为正整数');
    }
    const tokens = bucket(net.key);
    const acquire = () => tokens.acquire('backfill', signal);
    async function request(method, params, onBytes, maxBytes, routing) {
      if (!routing?.gate) await acquire();
      signal?.throwIfAborted();
      result.requests++;
      return rpc(net.rpc, method, params, undefined, onBytes, maxBytes, signal, routing);
    }
    if (head == null) {
      head = await request('eth_blockNumber', [], bytes => { result.bytes += bytes; },
        strictMaxBytes ? maxBytes : undefined, strictMaxRequests ? { singleAttempt: true } : undefined);
    }
    head = Number(head);
    if (!Number.isSafeInteger(head) || head < 0) throw new RangeError('回填区块高度无效');
    const seconds = Number.isFinite(blockSeconds) && blockSeconds > 0 ? blockSeconds : ESTIMATED_BLOCK_SECONDS;
    if (includeHead) result.head = head;
    const end = Math.min(head, beforeBlock - 1);
    const windowStart = (fitWindow ? end : head) + 1 - Math.ceil(minutes * 60 / seconds);
    const start = Math.max(0, fitWindow ? Math.max(fromBlock ?? 0, windowStart) : fromBlock ?? windowStart);
    if (signal) Object.assign(result, { head, endBlock: end, blockSeconds: seconds, requestedFromBlock: start });
    const pages = [];
    const filters = [{ ...(addresses.length && { address: addresses }), ...(topics == null ? {} : { topics }) }];
    const extraAddresses = companion && safeAddresses(companion.address);
    const extra = companion && (extraAddresses.length || topicsOnly && companion.address == null && companion.topics?.length)
      ? { ...(extraAddresses.length && { address: extraAddresses }), ...(companion.topics && { topics: companion.topics }) }
      : null;
    if (extra) filters.push(extra);
    // 未配置请求上限的场所，补空档时也最多读取首次回填所需的页数。
    if (fromBlock != null && maxRequests === Infinity) {
      maxRequests = result.requests + Math.ceil(minutes * 60 / (seconds * pageBlocks)) * filters.length;
    }
    let width = Math.min(pageBlocks, maxPageBlocks);
    for (let to = end; to >= start && !result.truncated;) {
      const from = Math.max(start, to - width + 1), beforeBytes = result.bytes;
      const routing = isHistoricalRange(from, to, head)
        ? { immutable: true, head, ...(!gateAllRequests && net.rpc === NETS.mainnet.rpc && { gate: acquire }) } : undefined;
      const requestRouting = strictMaxRequests ? { ...routing, singleAttempt: true } : routing;
      const page = [];
      for (const filter of filters) {
        const remaining = maxBytes - result.bytes;
        if (remaining <= 0 || result.requests >= maxRequests) { result.truncated = true; break; }
        let bytes, logs;
        try {
          logs = await request('eth_getLogs', [{
            ...filter, fromBlock: hex(from), toBlock: hex(to),
          }], n => { bytes = n; }, strictMaxBytes ? remaining : undefined, requestRouting);
          if (!Array.isArray(logs)) throw new TypeError('回填日志响应无效');
        } catch (error) {
          signal?.throwIfAborted();
          if (strictMaxBytes && error.code === RPC_RESPONSE_LIMIT) {
            result.bytes = maxBytes;
          } else if (filter === extra) {
            // 证据查询失败时保留这页已读取的代币日志。
            result.bytes += Math.min(bytes ?? 0, remaining);
            result.companionFailed = true;
          } else if (keepEmptyOnError || keepPartialOnError && pages.length) {
            result.bytes += Math.min(bytes ?? 0, remaining);
            if (!pages.length) result.error = error.message;
          } else throw error;
          result.truncated = true;
          break;
        }
        const used = bytes ?? encoder.encode(JSON.stringify(logs)).byteLength;
        if (strictMaxBytes && used > remaining) {
          result.bytes = maxBytes;
          result.truncated = true;
          break;
        }
        result.bytes += used;
        page.push(...logs.filter(log => typeof log?.address !== 'string' || log.address.toLowerCase() !== USDC_NATIVE_LOG));
        if (filter === extra) result.companionFromBlock = from;
      }
      if (!result.truncated && signal) result.coveredFromBlock = from;
      if (result.bytes >= maxBytes) result.truncated = true;
      pages.push(page);
      if (fitWindow && !result.truncated) {
        // 低流量时扩大下一页，繁忙时按完整双过滤页的实测密度缩小。
        const density = (result.bytes - beforeBytes) / (to - from + 1);
        const remaining = maxBytes - result.bytes;
        width = Math.min(maxPageBlocks, Math.max(1, Math.floor(remaining * .86 / Math.max(.01, density))));
      }
      to = from - 1;
    }
    result.logs = pages.reverse().flat();
    return result;
  }

  return options => {
    const { id, net, address, topics } = options;
    const key = id ?? JSON.stringify([net.key, address, topics]);
    if (options.signal || options.fromBlock != null) return read(options);
    if (!visits.has(key)) {
      const task = read(options).catch(error => { visits.delete(key); throw error; });
      visits.set(key, task);
    }
    return visits.get(key);
  };
}

export const backfill = createBackfill();
