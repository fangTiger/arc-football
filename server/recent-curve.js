import { RECENT_CURVE_MINUTES, RECENT_MINUTE_MS, RECENT_CURVE_VENUES } from '../src/chain/recent-contract.js';
import { TRANSFER_TOPIC, USDC } from '../src/config.js';
import { parseLog } from '../src/chain/parse.js';
import { spectacleAmount } from '../src/world/spectacle-events.js';
import { recentSources } from './recent-sources.js';

const sampleWidth = 5, sampleStride = 120, weight = sampleStride / sampleWidth;
const windowMs = RECENT_CURVE_MINUTES * RECENT_MINUTE_MS;
const checkpointMaxAge = 10 * RECENT_MINUTE_MS;
const entryLimit = 2;
const defaultExactVenues = ['bridge', 'mint', 'vault', 'fx', 'lending', 'agents', 'workshop', 'launchpad'];
const adaptedVenues = new Set(['bridge', 'mint', 'vault', 'lighthouse', 'gallery']);
const sourceFilters = Object.entries({
  ...Object.fromEntries(Object.entries(recentSources).map(([venue, source]) => [venue, source.filters])),
  stadium: [{ address: USDC, topics: [TRANSFER_TOPIC] }],
}).map(([venue, filters]) => [venue, filters.map(({ address, topics }) => ({
  addresses: address && new Set([address].flat().map(value => value.toLowerCase())),
  topics: topics?.map(topic => topic && new Set([topic].flat().map(value => value.toLowerCase()))),
}))]);
function sampleFilters(sources, includeGallery) {
  const addresses = new Set(), topics = new Set();
  for (const [venue, filters] of sources) {
    if (venue === 'gallery' || venue === 'launchpad') continue;
    for (const filter of filters) {
      if (filter.addresses) for (const address of filter.addresses) addresses.add(address);
      else for (const topic of filter.topics[0]) topics.add(topic);
    }
  }
  return [
    ...(addresses.size ? [{ address: [...addresses] }] : []),
    ...(topics.size ? [{ topics: [[...topics]] }] : []),
    ...(includeGallery ? recentSources.gallery.filters : []),
  ];
}

function matches(filter, address, topics) {
  return (!filter.addresses || filter.addresses.has(address))
    && (!filter.topics || filter.topics.every((topic, i) => !topic || topic.has(topics[i])));
}

function takeLargest(events, event) {
  events.push(event);
  events.sort((a, b) => Number(b.tier === 'major') - Number(a.tier === 'major') || b.amount - a.amount || b.at - a.at);
  if (events.length > entryLimit) events.pop();
}

function summarize(venue, event, at) {
  const value = spectacleAmount(event, venue);
  if (!value || value.amount < value.floor) return;
  const { kind, payload } = event;
  const variant = kind === 'bridge' ? payload.direction : kind === 'vault' ? payload.type : payload.symbol === 'EURC' && kind !== 'whale' ? 'EURC' : '';
  const tier = value.amount >= value.majorFloor ? 'major' : 'medium';
  return { place: venue, kind: variant ? kind + ':' + variant : kind, amount: Math.min(1e15, Math.round(value.amount * 100) / 100), at, tier };
}

function transferEvent(log) {
  const transfer = parseLog(log, 0, 6);
  if (transfer) return { kind: 'usdc.transfer', payload: { amount: transfer.amount, symbol: 'USDC' } };
}

export function createCurve({ headAt, startAt, readLogs, now, exactVenues = defaultExactVenues }) {
  let current, checkpoint;
  const exact = [...new Set(exactVenues)].filter(venue => Object.hasOwn(recentSources, venue));
  const sampled = sourceFilters.filter(([venue]) => !exact.includes(venue));
  const filters = sampleFilters(sampled, !exact.includes('gallery'));
  const exactSources = exact.map(venue => sourceFilters.find(([place]) => place === venue));

  async function findStart(head, cutoff, read, signal) {
    const readStart = block => read(provider => startAt(block, head, provider, signal));
    // 求首个达到起点时间的区块，保留同一秒内的所有区块。
    const guess = await readStart(Math.max(0, head.block - 7200));
    if (!guess.block && guess.time >= cutoff) return guess;
    const beforeCutoff = guess.time < cutoff;
    const neighbor = await readStart(guess.block + (beforeCutoff ? 1 : -1));
    if (beforeCutoff && neighbor.time >= cutoff) return neighbor;
    if (!beforeCutoff && neighbor.time < cutoff) return guess;
    let lo = beforeCutoff ? neighbor.block : -1;
    let hi = beforeCutoff ? head : neighbor;
    while (hi.block - lo > 1) {
      const mid = await readStart(Math.floor((hi.block + lo) / 2));
      if (mid.time < cutoff) lo = mid.block;
      else hi = mid;
    }
    return hi;
  }

  function samplingSegment(start, head, begin) {
    if (head.block - begin > 12_000) throw new RangeError('活动曲线超出采样区块预算');
    return { start, head, begin, sample: Math.floor(begin / sampleStride) * sampleStride, pages: [],
      exactIndex: 0, ranges: [] };
  }

  function aggregate(segment, seconds, pages, sources, from, scale) {
    const { start, head } = segment;
    const cutoff = head.time - windowMs;
    const elapsed = (head.time - start.time) / Math.max(1, head.block - start.block);
    const estimatedAt = block => Math.floor((head.time - (head.block - block) * elapsed) / 1000) * 1000;
    const logAt = log => {
      const timestamp = Number(log.blockTimestamp) * 1000;
      return timestamp > 0 && timestamp <= head.time ? timestamp : estimatedAt(Number(log.blockNumber));
    };
    const unique = new Map(pages.flat().map(log => [log.transactionHash.toLowerCase() + ':' + Number(log.logIndex), log]));
    const logs = [...unique.values()].map(log => ({
      log, address: log.address.toLowerCase(), topics: log.topics.map(topic => topic.toLowerCase()),
    }));
    const rows = new Map();
    for (const [venue, matchers] of sources) {
      const matched = logs.filter(({ address, topics }) => matchers.some(filter => matches(filter, address, topics)))
        .map(({ log }) => log);
      const add = (at, event) => {
        if (at < cutoff || at > head.time) return;
        if (!rows.has(at)) {
          const previous = seconds.get(at);
          rows.set(at, { counts: { ...previous?.counts }, events: [...(previous?.events ?? [])] });
        }
        const row = rows.get(at);
        row.counts[venue] = (row.counts[venue] ?? 0) + scale;
        // 同秒保留两条，最终再按分钟取前两条。
        const summary = event && summarize(venue, event, at);
        if (summary) takeLargest(row.events, summary);
      };
      if (adaptedVenues.has(venue)) {
        const timed = new Map(matched.map(log => [Number(log.blockNumber), logAt(log)]));
        const adaptTime = block => timed.get(block) ?? estimatedAt(block);
        for (const event of recentSources[venue].adapt(matched, adaptTime, from)) {
          add(event.blockTime ?? event.at ?? adaptTime(event.block), event);
        }
      } else {
        for (const log of matched) add(logAt(log), venue === 'stadium' && transferEvent(log));
      }
    }
    for (const [time, row] of rows) seconds.set(time, row);
  }

  async function scan(segment, seconds, signal, read, parallel) {
    const { head, begin, pages, ranges } = segment;
    for (; segment.sample <= head.block; segment.sample += sampleStride) {
      const from = Math.max(begin, segment.sample), to = Math.min(head.block, segment.sample + sampleWidth - 1);
      if (from > to) continue;
      async function take(filter, index) {
        if (pages[index]) return;
        const page = await read(provider => readLogs(filter, from, to, signal, provider));
        signal.throwIfAborted();
        pages[index] = page;
      }
      if (parallel) {
        const settled = await Promise.allSettled(filters.map(take));
        const failed = settled.find(result => result.status === 'rejected');
        if (failed) throw failed.reason;
      } else {
        for (const [index, filter] of filters.entries()) await take(filter, index);
      }
      aggregate(segment, seconds, pages, sampled, from, weight);
      pages.length = 0;
    }

    for (; segment.exactIndex < exactSources.length; segment.exactIndex++) {
      const source = exactSources[segment.exactIndex];
      const { filters } = recentSources[source[0]];
      if (!ranges.length) ranges.push({ from: begin, to: head.block, pages: [] });
      while (ranges.length) {
        const { from, to, pages } = ranges.at(-1);
        try {
          while (pages.length < filters.length) {
            const page = await read(provider => readLogs(filters[pages.length], from, to, signal, provider), from < to);
            signal.throwIfAborted();
            pages.push(page);
          }
        } catch (error) {
          signal.throwIfAborted();
          if (from === to || error.code === 'CURVE_TIME_BUDGET') throw error;
          const mid = Math.floor((from + to) / 2);
          // 栈顶先处理左半段，成功的子区间提交后不会在续扫时重读。
          ranges.pop();
          ranges.push({ from: mid + 1, to, pages: [] }, { from, to: mid, pages: [] });
          continue;
        }
        aggregate(segment, seconds, pages, [source], from, 1);
        ranges.pop();
      }
    }
  }

  return {
    get cached() { return current?.body; },
    get progress() {
      if (!checkpoint) return 0;
      const { firstSample, segment } = checkpoint;
      return Math.min(99, Math.floor(100 * (segment.sample - firstSample) / (segment.head.block - firstSample + 1)));
    },
    async refresh(signal, read, parallel = false) {
      const head = await read(provider => headAt(provider, signal));
      signal.throwIfAborted();
      if (checkpoint && (now() - checkpoint.startedAt > checkpointMaxAge
          || head.block < checkpoint.segment.head.block || head.time < checkpoint.segment.head.time
          || head.time - checkpoint.originalHead.time > windowMs / 2)) checkpoint = undefined;
      if (current?.head.block === head.block) {
        return current.body = { ...current.body, generatedAt: now() };
      }

      const cutoff = head.time - windowMs;
      if (!checkpoint) {
        const startedAt = now();
        const incremental = current && current.head.block < head.block && current.head.time > cutoff;
        const start = incremental ? current.head : await findStart(head, cutoff, read, signal);
        signal.throwIfAborted();
        const segment = samplingSegment(start, head, incremental ? start.block + 1 : start.block);
        const seconds = new Map(incremental ? [...current.seconds].filter(([time]) => time >= cutoff) : []);
        checkpoint = { startedAt, originalHead: head, firstSample: segment.sample, segment, seconds };
      }
      const { seconds } = checkpoint;
      await scan(checkpoint.segment, seconds, signal, read, parallel);
      signal.throwIfAborted();
      if (head.block > checkpoint.segment.head.block) {
        // 保留已读区间的时间估算，追加续扫时链头新增长的区块。
        const start = checkpoint.segment.head;
        checkpoint.segment = samplingSegment(start, head, start.block + 1);
        await scan(checkpoint.segment, seconds, signal, read, parallel);
      }
      signal.throwIfAborted();
      const minutes = Array.from({ length: RECENT_CURVE_MINUTES }, () => ({ counts: {}, events: [] }));
      for (const [at, row] of seconds) {
        if (at < cutoff) {
          seconds.delete(at);
          continue;
        }
        const minute = minutes[Math.min(minutes.length - 1, Math.floor((at - cutoff) / RECENT_MINUTE_MS))];
        for (const venue of RECENT_CURVE_VENUES) {
          const count = row.counts[venue];
          if (count) minute.counts[venue] = Math.min(65535, (minute.counts[venue] ?? 0) + count);
        }
        for (const event of row.events) takeLargest(minute.events, event);
      }
      const body = { fromMs: cutoff, toMs: head.time, generatedAt: now(), sampled: true, ...(exact.length && { exact }), minutes };
      current = { head, seconds, body };
      checkpoint = undefined;
      return body;
    },
  };
}
