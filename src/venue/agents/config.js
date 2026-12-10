import { backfill } from '../backfill.js';
import { HOUR_MS } from '../hourly.js';
import { AGENT_FILTERS, AGENT_REGISTRIES, AGENT_TOPICS, agentsMapSample, parseAgent } from './filters.js';
import { agentInitial, agentSummary, reduceAgents } from './rules.js';

const history = {
  minutes: 30, maxBytes: 80_000, maxRequests: 4, strictMaxBytes: true, strictMaxRequests: true,
  pageBlocks: 1200, maxPageBlocks: 4000, keepEmptyOnError: true, fitWindow: true, includeHead: true,
};

function replay(logs, { head, blockSeconds }, now) {
  return logs.map(log => parseAgent(log, {
    now: now - (head - Number(log.blockNumber)) * blockSeconds * 1000, animate: false,
  })).filter(Boolean);
}

export function configureAgents(net, fill = backfill) {
  async function readArchives(coverage, now, signal, maxBytes, maxRequests) {
    const { logs, ...stats } = await fill({
      ...history, net, signal, address: AGENT_REGISTRIES.identity, topics: [AGENT_TOPICS.Registered],
      head: coverage.head, blockSeconds: coverage.blockSeconds, beforeBlock: coverage.coveredFromBlock,
      minutes: 90, pageBlocks: 2000, maxBytes, maxRequests,
    });
    const events = replay(logs, coverage, now).map(event => ({ ...event, archiveOnly: true }));
    return { events, stats };
  }

  return {
    desktopSnapshot(events, { coverage, defer }) {
      if (coverage.fromBlock > 0 && events.filter(event => event.kind === 'agentRegistration').length < 10) {
        defer('registrations', async signal => (await readArchives({
          head: coverage.toBlock, coveredFromBlock: coverage.fromBlock, blockSeconds: .5,
        }, coverage.toMs, signal, history.maxBytes, history.maxRequests)).events);
      }
      return events;
    },
    rules: { initialState: agentInitial, reduce: reduceAgents },
    period: { lengthMs: HOUR_MS, snapshot: (_, state) => agentSummary(state) },
    liveQuery: {
      filters: AGENT_FILTERS, intervalMs: 15_000, maxWindowBlocks: 120, retryOversized: true,
      animateCatchUp: false, catchUpOnBackfillError: false, fixedInterval: true, backfillBudget: history, blockTimestamps: true, parse: parseAgent,
    },
    async backfill(_, _retained, options) {
      const signal = options.signal ?? new AbortController().signal;
      const { logs, ...coverage } = await fill({ net, ...AGENT_FILTERS[0], ...history, ...options, signal });
      const recent = replay(logs, coverage, options.now);
      const events = [...recent];
      const stages = { recent: { ...coverage, events: recent.length } };
      const remainingBytes = history.maxBytes - coverage.bytes;
      const remainingRequests = history.maxRequests - coverage.requests;
      // 补读只增加档案，覆盖范围仍以三张注册表都查过的区块为准。
      if (!coverage.truncated && options.fromBlock == null && coverage.coveredFromBlock > 0 &&
          remainingBytes >= 2_000 && remainingRequests > 0 &&
          recent.filter(event => event.kind === 'agentRegistration').length < 10) {
        const { events: archives, stats } = await readArchives(coverage, options.now, signal, remainingBytes, remainingRequests);
        events.unshift(...archives);
        stages.supplement = { ...stats, events: archives.length };
      }
      return { ...coverage, events, stages, bytes: coverage.bytes + (stages.supplement?.bytes ?? 0),
        requests: coverage.requests + (stages.supplement?.requests ?? 0) };
    },
    mapSample: agentsMapSample,
  };
}
