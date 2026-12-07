import { latestCityQueryState } from '../../city/bus.js';
import { backfill } from '../backfill.js';
import { INTENT_FILTER, POST_FILTER, postMapSample } from './filters.js';
import { parseIntent, parsePost, postInitial, postSummary, reducePost, SHIFT_MS } from './rules.js';

export function configurePost(net) {
  const mainnet = net.key === 'mainnet';
  const backfillBudget = { minutes: 10, maxBytes: 120_000, maxRequests: 4, strictMaxBytes: true, pageBlocks: 300 };
  return {
    rules: { initialState: postInitial, reduce: reducePost },
    period: { lengthMs: SHIFT_MS, refreshMs: 1000, snapshot: (_, state) => postSummary(state) },
    liveQuery: { filters: mainnet ? [POST_FILTER] : [], intervalMs: 12_000, foregroundOnly: true, parse: (log, { now }) => parsePost(log, now) },
    boardQuery: { filters: mainnet ? [INTENT_FILTER] : [], intervalMs: 120_000, sampleBlocks: 200, foregroundOnly: true, parse: parseIntent },
    backfillBudget,
    backfill: mainnet ? async () => {
      const { head, blockSeconds } = latestCityQueryState(net.key) ?? {};
      const { logs, ...stats } = await backfill({ id: 'post', net, ...POST_FILTER, ...backfillBudget, head, blockSeconds });
      const now = Date.now();
      const events = logs.map(log => parsePost(log, now)).filter(event => event && event.at >= now - backfillBudget.minutes * 60_000);
      return { ...stats, events };
    } : undefined,
    mapSample: mainnet ? postMapSample : undefined,
  };
}
