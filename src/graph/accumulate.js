// 流式累计：汇总不限笔数，精简明细与图谱样本有上限，去重集合只保留最近两段。
import { ZERO, SCAN_SAMPLES, LEDGER_MAX } from '../config.js';
import { filterRows, sortRows, pageRows } from '../ui/ledger.js';
import { teamOfAddr } from '../match/rules.js';
const empty = () => ({ count: 0, amountRaw: 0n });
const latest = events => events.sort((a, b) => b.block - a.block || b.idx - a.idx).slice(0, SCAN_SAMPLES);
const plain = value => JSON.parse(JSON.stringify(value, (_, v) => typeof v === 'bigint' ? v.toString() : v));
const output = total => ({ count: total.count, amount: Number(total.amountRaw) / 1e6, amountRaw: total.amountRaw.toString() });

/** 不读取网络、时钟或 DOM；每次 add 对应一个完整区段。 */
export function createAccumulator(center, { ledgerMax = LEDGER_MAX } = {}) {
  const addr = center.toLowerCase(), parties = new Map(), ids = [];
  const totals = { sent: empty(), received: empty(), count: 0, passes: 0, steals: 0, throws: 0, outs: 0 };
  const range = { fromBlock: null, toBlock: null, fromTime: null, toTime: null, fromTimeBlock: null, toTimeBlock: null };
  let recent = [], rows = [], ledgerDropped = 0, version = 0, cached = null;
  const add = (total, raw) => { total.count++; total.amountRaw += raw; };
  return {
    add(transfers) {
      const seen = new Set(ids.flatMap(s => [...s])), current = new Set();
      for (const input of transfers) {
        const e = { ...input, from: input.from.toLowerCase(), to: input.to.toLowerCase() };
        if (e.from !== addr && e.to !== addr) continue;
        const id = e.id ?? `${e.hash}:${e.idx}`;
        current.add(id);
        if (seen.has(id)) continue;
        seen.add(id);
        const raw = BigInt(e.amountRaw ?? Math.round(e.amount * 1e6));
        const other = e.from === addr ? e.to : e.from;
        if (!parties.has(other)) parties.set(other, { addr: other, sent: empty(), received: empty(), first: e.block, last: e.block, samples: [] });
        const p = parties.get(other);
        if (e.from === addr) { add(totals.sent, raw); add(p.sent, raw); }
        if (e.to === addr) { add(totals.received, raw); add(p.received, raw); }
        totals.count++;
        const row = { hash: e.hash, idx: e.idx ?? 0, block: e.block, from: e.from, to: e.to, amountRaw: raw, kind: ['native', 'erc20'].includes(e.kind) ? e.kind : undefined, blockTime: e.blockTime };
        // 新到旧二分插入，同区块按序号排列，相同键保持到达顺序。
        let lo = 0, hi = rows.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1, item = rows[mid];
          if (item.block > row.block || (item.block === row.block && item.idx >= row.idx)) lo = mid + 1; else hi = mid;
        }
        rows.splice(lo, 0, Object.freeze(row));
        if (rows.length > ledgerMax) { rows.pop(); ledgerDropped++; }
        version++; cached = null;
        totals[e.from === ZERO ? 'throws' : e.to === ZERO ? 'outs' : teamOfAddr(e.from) === teamOfAddr(e.to) ? 'passes' : 'steals']++;
        p.first = Math.min(p.first, e.block); p.last = Math.max(p.last, e.block);
        p.samples = latest(p.samples.concat(e)); recent = latest(recent.concat(e));
        range.fromBlock = Math.min(range.fromBlock ?? e.block, e.block);
        range.toBlock = Math.max(range.toBlock ?? e.block, e.block);
        if (Number.isFinite(e.blockTime)) {
          if (range.fromTime == null || e.blockTime < range.fromTime) { range.fromTime = e.blockTime; range.fromTimeBlock = e.block; }
          if (range.toTime == null || e.blockTime > range.toTime) { range.toTime = e.blockTime; range.toTimeBlock = e.block; }
        }
      }
      ids.push(current); if (ids.length > 2) ids.shift();
    },
    ledger({ dir = 'all', party = null, minAmount = 0, sort = 'time-desc', maxBlock = null, page = 1, size } = {}) {
      const key = JSON.stringify([dir, party, minAmount, sort, maxBlock]);
      if (!cached || cached.key !== key) {
        const filtered = filterRows(rows, { center: addr, dir, party, minAmount, maxBlock });
        cached = { key, rows: sort === 'time-desc' ? filtered : sortRows(filtered, sort) };
      }
      const view = pageRows(cached.rows, page, size);
      return { ...view, rows: view.rows.map(row => ({ ...row })), dropped: ledgerDropped };
    },
    // 复用降序存储，反向遍历不复制整表；行已冻结，调用方无法改写累计器。
    orderedRows: () => ({ *[Symbol.iterator]() { for (let i = rows.length - 1; i >= 0; i--) yield rows[i]; } }),
    ledgerStats: () => ({ retained: rows.length, dropped: ledgerDropped, version }),
    snapshot() {
      return plain({ center: addr, counterparties: [...parties.values()].map(p => ({ ...p, sent: output(p.sent), received: output(p.received) })),
        recent, totals: { ...totals, sent: output(totals.sent), received: output(totals.received) }, range });
    },
    stats: () => ({ ...totals, sent: output(totals.sent), received: output(totals.received), counterparties: [...parties.keys()].filter(a => a !== addr).length }),
  };
}
