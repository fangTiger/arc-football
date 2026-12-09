// 详情卡共用完整收据和在途请求，收据只保留在内存中。
import { rpc, RPC_RESPONSE_LIMIT } from './rpc.js';
import { HASH_RE } from './parse.js';
import { getNetworkBucket } from '../city/budget.js';

const cache = new Map();
const pending = new Map();
const fees = new WeakMap();

export function getReceipt(net, hash, signal) {
  if (!HASH_RE.test(hash)) return Promise.reject(new Error('交易哈希不合法'));
  hash = hash.toLowerCase();
  const key = net.key + ':' + hash;
  const hit = cache.get(key) ?? (!signal && pending.get(key));
  if (hit) return hit;

  const request = getNetworkBucket(net.key).acquire('receipt', signal)
    .then(() => rpc(net.rpc, 'eth_getTransactionReceipt', [hash], undefined, undefined, 200_000, signal, { immutable: true }))
    .then(receipt => {
      if (!receipt) throw new Error('收据尚不可用');
      cache.set(key, request);
      if (cache.size > 200) cache.delete(cache.keys().next().value);
      return receipt;
    })
    .catch(error => {
      if (error.code === RPC_RESPONSE_LIMIT) {
        throw Object.assign(new RangeError('交易过大，请在区块浏览器查看', { cause: error }), { code: RPC_RESPONSE_LIMIT });
      }
      throw error;
    })
    .finally(() => { if (!signal) pending.delete(key); });
  if (!signal) pending.set(key, request);
  return request;
}

/** Arc 的 gas 以 18 位原生 USDC 计量。 */
export function receiptFee(receipt) {
  const wei = BigInt(receipt.gasUsed ?? '0x0') * BigInt(receipt.effectiveGasPrice ?? '0x0');
  return { fee: Number(wei) / 1e18, gasUsed: parseInt(receipt.gasUsed, 16), status: receipt.status === '0x1' };
}

export function getFee(net, hash) {
  const receipt = getReceipt(net, hash);
  if (!fees.has(receipt)) fees.set(receipt, receipt.then(receiptFee));
  return fees.get(receipt);
}

export const _receiptCacheSize = () => cache.size;
