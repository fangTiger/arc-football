// 手续费按需读取：只有打开详情卡时才查一次收据，结果按交易哈希缓存
import { rpc } from './rpc.js';
import { getNetworkBucket } from '../city/budget.js';

const cache = new Map();
/** 返回手续费（USDC，number）；Arc 的 gas 用原生 USDC（18 位小数）支付 */
export function getFee(net, hash) {
  if (!/^0x[0-9a-f]{64}$/.test(hash)) return Promise.reject(new Error('交易哈希不合法'));
  if (!cache.has(hash)) {
    const p = getNetworkBucket(net.key).acquire('receipt')
      .then(() => rpc(net.rpc, 'eth_getTransactionReceipt', [hash]))
      .then((r) => {
        if (!r) throw new Error('收据尚不可用');
        const wei = BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice ?? '0x0');
        return { fee: Number(wei) / 1e18, gasUsed: parseInt(r.gasUsed, 16), status: r.status === '0x1' };
      });
    p.catch(() => cache.delete(hash)); // 失败不缓存，下次再试
    cache.set(hash, p);
  }
  return cache.get(hash);
}
export const _receiptCacheSize = () => cache.size;
