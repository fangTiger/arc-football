import { rpc } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { address } from '../log-fields.js';
import { isTxHash } from '../rules.js';

export function createAgentSenderReader(net, read = async (tx, signal) => {
  await getNetworkBucket(net.key).acquire('receipt', signal);
  signal.throwIfAborted();
  return rpc(net.rpc, 'eth_getTransactionByHash', [tx], undefined, undefined, undefined, signal, { singleAttempt: true });
}) {
  const senders = new Map();
  let visit;
  return {
    senders,
    start(refresh) {
      visit = { controller: new AbortController(), pending: new Set(), refresh };
    },
    stop() {
      visit?.controller.abort();
      visit = undefined;
    },
    senderLoading(tx) { return visit?.pending.has(tx) ?? false; },
    async sender(tx) {
      const active = visit;
      if (!active || !isTxHash(tx) || senders.has(tx) || active.pending.has(tx)) return;
      const { controller: { signal }, pending, refresh } = active;
      pending.add(tx);
      refresh();
      try {
        const from = address((await read(tx, signal))?.from);
        if (!signal.aborted && from) senders.set(tx, from);
      } catch {
        // 失败时保留空值，下次打开同一详情卡可重试。
      } finally {
        pending.delete(tx);
        if (!signal.aborted) refresh();
      }
    },
  };
}
