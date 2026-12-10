import { backfill } from '../backfill.js';
import { INTENT_FILTER, POST_FILTER, postMapSample } from './filters.js';
import { parseIntent, parsePost, postInitial, postSummary, reducePost, SHIFT_MS } from './rules.js';

export const POST_BACKFILL_BUDGET = Object.freeze({
  minutes: 10, maxBytes: 120_000, maxRequests: 4, strictMaxBytes: true, pageBlocks: 300,
});

export function configurePost(net) {
  const mainnet = net.key === 'mainnet';
  const backfillBudget = { ...POST_BACKFILL_BUDGET };
  return {
    snapshot: true,
    rules: { initialState: postInitial, reduce: reducePost },
    period: { lengthMs: SHIFT_MS, refreshMs: 1000, snapshot: (_, state) => postSummary(state) },
    liveQuery: { filters: mainnet ? [POST_FILTER] : [], intervalMs: 12_000, foregroundOnly: true, parse: (log, { now }) => parsePost(log, now) },
    boardQuery: { filters: mainnet ? [INTENT_FILTER] : [], intervalMs: 120_000, sampleBlocks: 200, foregroundOnly: true, parse: parseIntent },
    backfillBudget,
    backfill: mainnet ? async (_, _retained, options) => {
      const { logs, ...stats } = await backfill({ net, ...POST_FILTER, ...backfillBudget, ...options });
      return { ...stats, events: logs.map(log => parsePost(log, options.now)).filter(Boolean) };
    } : undefined,
    mapSample: mainnet ? postMapSample : undefined,
  };
}
