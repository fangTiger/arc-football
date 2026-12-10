import { backfill } from '../backfill.js';
import { HOUR_MS } from '../hourly.js';
import { GALLERY_FILTERS, galleryMapSample, parseMint } from './filters.js';
import { galleryInitial, gallerySummary, reduceGallery } from './rules.js';

const history = { minutes: 20, maxBytes: 120_000, maxRequests: 6, strictMaxBytes: true, strictMaxRequests: true,
  pageBlocks: 200, maxPageBlocks: 500, keepPartialOnError: true, fitWindow: true, topicsOnly: true, includeHead: true };
const targetedHistory = { ...history, minutes: 120, maxBytes: 80_000, maxRequests: 4, topicsOnly: false,
  // 定向补读只含 ERC-721 铸造，数据稀疏：每页 4000 块，4 次请求即可覆盖约 2 小时（公共节点单次上限 1 万块）。
  keepEmptyOnError: true, pageBlocks: 4000, maxPageBlocks: 4000 };
const SERIES_LIMIT = 20;

function historicalEvents(logs, { head, blockSeconds }, now) {
  return logs.map(log => parseMint(log, {
    now: now - (head - Number(log.blockNumber)) * blockSeconds * 1000,
    animate: false,
  })).filter(Boolean);
}

export function configureGallery(net, fill = backfill) {
  const liveSeries = new Map();
  const readSeries = (address, beforeBlock, { head, blockSeconds }, signal) => (
    address.length && Number.isSafeInteger(beforeBlock) && beforeBlock > 0
      ? fill({ net, ...GALLERY_FILTERS[0], ...targetedHistory, address, signal, head, blockSeconds, beforeBlock })
      : { logs: [], bytes: 0, requests: 0, truncated: false }
  );
  return {
    desktopSnapshot(events, { coverage, defer }) {
      for (const { series, block } of events) {
        liveSeries.delete(series);
        liveSeries.set(series, block);
        if (liveSeries.size > SERIES_LIMIT) liveSeries.delete(liveSeries.keys().next().value);
      }
      if (liveSeries.size && coverage.fromBlock > 0) defer('series', async signal => {
        const window = { head: coverage.toBlock, blockSeconds: .5 };
        const { logs } = await readSeries([...liveSeries.keys()], coverage.fromBlock, window, signal);
        return historicalEvents(logs, window, coverage.toMs);
      });
      return events;
    },
    rules: { initialState: galleryInitial, reduce: reduceGallery },
    period: { lengthMs: HOUR_MS, snapshot: (_, state) => gallerySummary(state) },
    liveQuery: {
      filters: GALLERY_FILTERS, intervalMs: 15_000, maxWindowBlocks: 120, retryOversized: true,
      animateCatchUp: false, backfillBudget: history,
      parse(log, context) {
        const event = parseMint(log, context);
        if (event) {
          liveSeries.delete(event.series);
          liveSeries.set(event.series, event.block);
          if (liveSeries.size > SERIES_LIMIT) liveSeries.delete(liveSeries.keys().next().value);
        }
        return event;
      },
    },
    async backfill(_, _retained, options) {
      const filter = GALLERY_FILTERS[0];
      const signal = options.signal ?? new AbortController().signal;
      const { logs, ...coverage } = await fill({ net, ...filter, ...history, ...options, signal });
      const events = historicalEvents(logs, coverage, options.now);
      const candidates = [...events.map(({ series, block }) => [series, block]), ...liveSeries];
      candidates.sort((a, b) => b[1] - a[1]);
      const address = [...new Set(candidates.map(([series]) => series))].slice(0, SERIES_LIMIT);
      const discovery = { ...coverage, events: events.length };
      const beforeBlock = coverage.coveredFromBlock ?? coverage.endBlock + 1;
      const targeted = await readSeries(address, beforeBlock, coverage, signal);
      const { logs: oldLogs, ...targetedStats } = targeted;
      const oldEvents = historicalEvents(oldLogs, coverage, options.now);
      // 定向查询只能补展品，不能扩大所有系列的完整统计区间。
      return { ...coverage, bytes: discovery.bytes + targetedStats.bytes, requests: discovery.requests + targetedStats.requests,
        events: [...oldEvents, ...events], stages: { discovery, targeted: { ...targetedStats, events: oldEvents.length } } };
    },
    mapSample: galleryMapSample,
  };
}
