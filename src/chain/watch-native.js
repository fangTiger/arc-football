import { TRANSFER_TOPIC, USDC_NATIVE_LOG } from '../config.js';
import { getNetworkBucket } from '../city/budget.js';
import { parseLog } from './parse.js';
import { rpc } from './rpc.js';

const interval = 6500;
const maxBlocks = 32;
const hex = number => '0x' + number.toString(16);

/** 只追踪仍在地图上关注的地址，按方向合并并串行读取最新日志。 */
export function createWatchNative(net, publish) {
  const bucket = getNetworkBucket(net.key);
  let addresses = '', cursor, head, timer, task, nextAt = 0;

  function update(entries, block) {
    const key = entries.map(row => row.address).sort().join(',');
    if (key === addresses) return;
    addresses = key;
    clearTimeout(timer);
    timer = null;
    task?.abort();
    task = null;
    cursor = head = block || null;
  }
  function schedule() {
    if (!addresses || cursor == null || head <= cursor || task || timer != null) return;
    timer = setTimeout(poll, Math.max(0, nextAt - performance.now()));
  }
  async function poll() {
    timer = null;
    const active = task = new AbortController(), end = head;
    const { signal } = active;
    const from = Math.max(cursor + 1, end - maxBlocks + 1);
    const targets = addresses.split(',').map(address => '0x' + address.slice(2).padStart(64, '0'));
    const events = new Map();
    nextAt = performance.now() + interval;
    try {
      for (const topics of [[TRANSFER_TOPIC, targets], [TRANSFER_TOPIC, null, targets]]) {
        await bucket.acquire('ambient', signal);
        const logs = await rpc(net.rpc, 'eth_getLogs', [{
          address: USDC_NATIVE_LOG, topics, fromBlock: hex(from), toBlock: hex(end),
        }], 3500, undefined, 250_000, signal);
        if (!Array.isArray(logs)) throw new TypeError('关注地址日志无效');
        for (const log of logs) {
          if (log?.removed || log?.address?.toLowerCase() !== USDC_NATIVE_LOG || log.topics?.[0]?.toLowerCase() !== TRANSFER_TOPIC) continue;
          const event = parseLog(log, Date.now(), 18);
          if (event && event.block >= from && event.block <= end) events.set(event.id, event);
        }
      }
      signal.throwIfAborted();
      publish([...events.values()], from - 1);
      cursor = end;
    } catch {
      // 实时提示只等下一批新块，网络不可用时不反复查询旧区间。
      if (task === active) cursor = end;
    }
    finally {
      if (task === active) {
        task = null;
        schedule();
      }
    }
  }
  return {
    update,
    offer(range) {
      if (!addresses || !Number.isSafeInteger(range?.to)) return;
      cursor ??= range.to;
      head = Math.max(head ?? 0, range.to);
      schedule();
    },
  };
}
