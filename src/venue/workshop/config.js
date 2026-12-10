import { rpc as readRpc, RPC_RESPONSE_LIMIT } from '../../chain/rpc.js';
import { getNetworkBucket } from '../../city/budget.js';
import { backfill as readBackfill } from '../backfill.js';
import { HOUR_MS } from '../hourly.js';
import { blockTimeAt } from '../session.js';
import { parseWorkshop, WORKSHOP_FILTER } from './filters.js';
import { localMidnight, reduceWorkshop, workshopInitial, workshopSummary } from './rules.js';

export { localMidnight };
const budget = { maxBytes: 400_000, maxRequests: 20 };
const PAGE_BLOCKS = 9000;
const hex = number => '0x' + number.toString(16);

export function configureWorkshop(net, { fill = readBackfill, rpc = readRpc, bucket = getNetworkBucket(net.key) } = {}) {
  return {
    desktopSnapshot: true,
    rules: { initialState: workshopInitial, reduce: reduceWorkshop },
    period: { lengthMs: HOUR_MS, refreshMs: 30_000, paintOnRefresh: true, snapshot: (bounds, state) => workshopSummary(state, bounds.end, bounds) },
    liveQuery: {
      filters: [WORKSHOP_FILTER], intervalMs: 15_000, fixedInterval: true, retryOversized: true,
      maxWindowBlocks: 120, animateCatchUp: false, catchUpOnBackfillError: false, blockTimestamps: true,
      backfillBudget: budget, parse: parseWorkshop,
    },
    async backfill(_, _retained, { now, fromBlock: resumeFrom, progress, signal, head, blockSeconds: observedSeconds, previous }) {
      const blockSeconds = Number.isFinite(observedSeconds) && observedSeconds > 0 ? observedSeconds : .49;
      const midnight = localMidnight(now);
      const midnightsMatch = previous?.midnight === midnight;
      const fromBlock = midnightsMatch && previous.historyFromBlock != null ? resumeFrom : undefined;
      const result = { events: [], requests: 0, bytes: 0, head, blockSeconds, midnight };
      const remaining = () => budget.maxBytes - result.bytes;
      const canRead = () => result.requests < budget.maxRequests && remaining() > 0;
      const estimate = block => blockTimeAt(block, result.head, now, blockSeconds);
      const knownHistory = midnightsMatch && previous.historyFromBlock != null && fromBlock != null;
      let beforeMidnight = false;
      function markCoverage(from) {
        result.historyFromBlock = from;
        result.coveredFromBlock = from;
        result.since = estimate(from);
      }
      const publish = stage => {
        if (!progress) return;
        progress({ ...result, stage });
        result.events = [];
      };

      async function timestamp(block) {
        if (!canRead()) throw new RangeError('工坊回填达到预算上限');
        await bucket.acquire('backfill', signal);
        signal.throwIfAborted();
        const limit = remaining();
        result.requests++;
        try {
          const header = await rpc(net.rpc, 'eth_getBlockByNumber', [hex(block), false], undefined,
            bytes => { result.bytes += Math.min(bytes, limit); }, limit, signal, { singleAttempt: true });
          const at = /^0x[\da-f]+$/i.test(header?.timestamp) ? Number(header.timestamp) * 1000 : undefined;
          if (!Number.isSafeInteger(at)) throw new TypeError('工坊区块时间无效');
          return at;
        } catch (error) {
          if (error.code === RPC_RESPONSE_LIMIT) result.bytes = budget.maxBytes;
          throw error;
        }
      }

      async function page(options) {
        const coverage = await fill({
          ...WORKSHOP_FILTER, net, signal, blockSeconds, topicsOnly: true, includeHead: true, gateAllRequests: true,
          head: result.head, maxRequests: Math.min(result.head == null ? 2 : 1, budget.maxRequests - result.requests),
          maxBytes: remaining(), strictMaxBytes: true, strictMaxRequests: true, keepEmptyOnError: true,
          pageBlocks: PAGE_BLOCKS, ...options,
        });
        result.bytes += coverage.bytes;
        result.requests += coverage.requests;
        result.head = coverage.head;
        return coverage;
      }

      async function append(page) {
        const times = new Map();
        for (const log of page.logs) {
          let at;
          if (log?.blockTimestamp == null) {
            if (!parseWorkshop(log, { now, animate: false })) continue;
            const block = Number(log.blockNumber);
            if (!times.has(block)) {
              try { times.set(block, await timestamp(block)); }
              catch (error) {
                signal.throwIfAborted();
                if (error.code !== RPC_RESPONSE_LIMIT && canRead()) throw error;
                result.truncated = true;
                times.set(block, null);
              }
            }
            at = times.get(block);
            if (at == null) continue;
          }
          const event = parseWorkshop(log, { now: at, animate: false });
          if (event) {
            result.events.push(event);
            beforeMidnight ||= event.at <= midnight;
          }
        }
      }

      try {
        const recent = await page({ minutes: 60, fromBlock, fitWindow: fromBlock == null });
        result.endBlock = recent.endBlock;
        if (recent.error) throw new Error(recent.error);
        result.truncated = recent.truncated && recent.coveredFromBlock == null;
        await append(recent);
        if (!result.truncated && recent.coveredFromBlock != null) markCoverage(recent.coveredFromBlock);
        if (knownHistory && recent.coveredFromBlock == null) {
          result.historyFromBlock = previous.historyFromBlock;
          result.since = previous.since;
        }
        let oldest = recent.coveredFromBlock;
        if (knownHistory && (oldest != null && oldest <= fromBlock || result.head < fromBlock)) {
          oldest = previous.historyFromBlock;
          result.historyFromBlock = oldest;
          result.since = previous.since;
        }
        // 优先提交最近一小时。每页回放只补档案，不排入实时动作队列。
        publish(oldest == null || result.truncated ? 'partial' : 'reading');
        if (oldest == null || result.truncated) return { ...result, stage: 'partial', truncated: true };
        if (knownHistory && oldest === previous.historyFromBlock && previous.stage === 'complete') {
          return { ...result, since: midnight, stage: 'complete' };
        }
        for (;;) {
          signal.throwIfAborted();
          if (oldest === 0 || beforeMidnight ||
              (estimate(oldest) <= midnight + blockSeconds * 1000 && await timestamp(oldest) <= midnight)) {
            result.since = midnight;
            return { ...result, stage: 'complete' };
          }
          if (!canRead()) break;
          const target = Math.ceil((now - midnight) / (blockSeconds * 1000));
          const to = oldest - 1;
          const from = Math.max(0, to - PAGE_BLOCKS + 1, estimate(oldest) > midnight + blockSeconds * 1000
            ? result.head - target : 0);
          const older = await page({ minutes: 60, beforeBlock: oldest, fromBlock: from });
          if (older.error) throw new Error(older.error);
          await append(older);
          if (older.coveredFromBlock == null || result.truncated) break;
          oldest = older.coveredFromBlock;
          markCoverage(oldest);
          if (knownHistory && oldest <= fromBlock && previous.historyFromBlock < oldest) {
            oldest = previous.historyFromBlock;
            markCoverage(oldest);
            if (previous.stage === 'complete') beforeMidnight = true;
          }
          if (!beforeMidnight) publish('reading');
        }
      } catch (error) {
        signal.throwIfAborted();
        if (error.code !== RPC_RESPONSE_LIMIT) result.error = error.message;
      }
      return { ...result, stage: 'partial', truncated: true };
    },
  };
}
