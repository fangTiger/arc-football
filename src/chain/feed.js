// 链上轮询器：每 3 秒最多看最近 30 个区块，挑最大的 3 笔上场，其余进看台；不重叠、有超时
import { rpc } from './rpc.js';
import { parseLog, pickTop, RollingStats, BlockClock } from './parse.js';
import { USDC, TRANSFER_TOPIC, POLL_MS, MAX_BLOCKS, PICK, STATS_WINDOW_MS } from '../config.js';
import { bus } from '../bus.js';

export function createFeed(net) {
  const st = { lastBlock: 0, head: 0, rpcOk: true, inFlight: false, skipped: 0, lastPollCount: 0, totalRead: 0, totalShown: 0, error: '' };
  const stats = new RollingStats(STATS_WINDOW_MS), clock = new BlockClock();
  const seen = new Set(); // 防止区块范围重叠时重复（只保留最近的 id）
  let timer = 0;

  async function poll() {
    if (st.inFlight) { st.skipped++; return; } // 上一次还没回来：跳过，避免重复读取
    st.inFlight = true;
    try {
      const head = parseInt(await rpc(net.rpc, 'eth_blockNumber', []), 16);
      clock.observe(head);
      st.head = head;
      const from = Math.max(st.lastBlock ? st.lastBlock + 1 : head - 10, head - MAX_BLOCKS + 1);
      if (head >= from) {
        const logs = await rpc(net.rpc, 'eth_getLogs', [{ fromBlock: '0x' + from.toString(16), toBlock: '0x' + head.toString(16), address: USDC, topics: [TRANSFER_TOPIC] }]);
        const now = Date.now();
        const evs = (Array.isArray(logs) ? logs : []).map((l) => parseLog(l, now)).filter((e) => e && !seen.has(e.id));
        for (const e of evs) seen.add(e.id);
        if (seen.size > 5000) { const keep = [...seen].slice(-2000); seen.clear(); keep.forEach((k) => seen.add(k)); }
        st.lastPollCount = evs.length; st.totalRead += evs.length;
        stats.add(evs);
        const picked = pickTop(evs, PICK), pickedIds = new Set(picked.map((e) => e.id));
        st.totalShown += picked.length;
        bus.emit('transfers', evs.map((e) => ({ ...e, onPitch: pickedIds.has(e.id) })));
        if (picked.length) bus.emit('picked', picked);
        st.lastBlock = head;
      }
      st.rpcOk = true; st.error = '';
    } catch (e) {
      st.rpcOk = false; st.error = e.message; console.warn('读取链上数据失败：', e.message);
    } finally {
      st.inFlight = false;
      bus.emit('feed:status', status());
    }
  }

  function status() {
    return { ...st, net, blockTime: clock.seconds(), window: stats.snapshot() };
  }
  return {
    start() { poll(); timer = setInterval(poll, POLL_MS); },
    stop() { clearInterval(timer); },
    poll, status, state: st,
  };
}
