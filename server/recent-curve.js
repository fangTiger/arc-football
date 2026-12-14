import { RECENT_CURVE_MINUTES, RECENT_MINUTE_MS, RECENT_CURVE_VENUES } from '../src/chain/recent-contract.js';
import { TRANSFER_TOPIC, USDC } from '../src/config.js';
import { parseLog } from '../src/chain/parse.js';
import { spectacleAmount } from '../src/world/spectacle-events.js';
import { recentSources } from './recent-sources.js';

const sampleWidth = 5, sampleStride = 120, weight = sampleStride / sampleWidth;
const windowMs = RECENT_CURVE_MINUTES * RECENT_MINUTE_MS;
const checkpointMaxAge = 10 * RECENT_MINUTE_MS;
const entryLimit = 2;
const sourceFilters = Object.entries({
  ...Object.fromEntries(Object.entries(recentSources).map(([venue, source]) => [venue, source.filters])),
  stadium: [{ address: USDC, topics: [TRANSFER_TOPIC] }],
}).map(([venue, filters]) => [venue, filters.map(({ address, topics }) => ({
  addresses: address && new Set([address].flat().map(value => value.toLowerCase())),
  topics: topics?.map(topic => topic && new Set([topic].flat().map(value => value.toLowerCase()))),
}))]);
const addresses = new Set(), topics = new Set();
for (const [venue, filters] of sourceFilters) {
  if (venue === 'gallery' || venue === 'launchpad') continue;
  for (const filter of filters) {
    if (filter.addresses) for (const address of filter.addresses) addresses.add(address);
    else for (const topic of filter.topics[0]) topics.add(topic);
  }
}
const filters = [{ address: [...addresses] }, { topics: [[...topics]] }, ...recentSources.gallery.filters];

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

export function createCurve({ headAt, startAt, readLogs, now }) {
  let current, checkpoint;

  async function findStart(head, cutoff, read) {
    // 先按常见出块速度估计，再用真实区块时间收紧起点。
    const guess = await read(() => startAt(Math.max(0, head.block - 7200), head));
    if (guess.time === cutoff || !guess.block && guess.time > cutoff) return guess;
    let lo = guess.time < cutoff ? guess.block : 0;
    let hi = guess.time < cutoff ? head.block : guess.block;
    const neighbor = await read(() => startAt(guess.block + (guess.time < cutoff ? 1 : -1), head));
    if (neighbor.time === cutoff || guess.time < cutoff && neighbor.time > cutoff) return neighbor;
    if (guess.time > cutoff && neighbor.time < cutoff) return guess;
    if (neighbor.time < cutoff) lo = neighbor.block;
    else hi = neighbor.block;
    while (hi - lo > 1) {
      const mid = await read(() => startAt(Math.floor((hi + lo) / 2), head));
      if (mid.time === cutoff) return mid;
      if (mid.time < cutoff) lo = mid.block;
      else hi = mid.block;
    }
    return read(() => startAt(hi, head));
  }

  function samplingSegment(start, head, begin) {
    if (head.block - begin > 12_000) throw new RangeError('活动曲线超出采样区块预算');
    return { start, head, begin, sample: Math.floor(begin / sampleStride) * sampleStride, pages: [] };
  }

  async function scan(segment, seconds, signal, read) {
    const { start, head, begin, pages } = segment;
    const cutoff = head.time - windowMs;
    const elapsed = (head.time - start.time) / Math.max(1, head.block - start.block);
    const estimatedAt = block => Math.floor((head.time - (head.block - block) * elapsed) / 1000) * 1000;
    for (; segment.sample <= head.block; segment.sample += sampleStride) {
      const from = Math.max(begin, segment.sample), to = Math.min(head.block, segment.sample + sampleWidth - 1);
      if (from > to) continue;
      while (pages.length < filters.length) {
        const page = await read(() => readLogs(filters[pages.length], from, to, signal));
        signal.throwIfAborted();
        pages.push(page);
      }
      // 样本的所有过滤器读齐后再去重和聚合，提交前保留原秒桶。
      const rows = new Map();
      const unique = new Map(pages.flat().map(log => [log.transactionHash.toLowerCase() + ':' + Number(log.logIndex), log]));
      const logs = [...unique.values()].map(log => ({
        log, address: log.address.toLowerCase(), topics: log.topics.map(topic => topic.toLowerCase()),
      }));
      const logAt = log => {
        const timestamp = Number(log.blockTimestamp) * 1000;
        return timestamp > 0 && timestamp <= head.time ? timestamp : estimatedAt(Number(log.blockNumber));
      };
      for (const [venue, matchers] of sourceFilters) {
        const matched = logs.filter(({ address, topics }) => matchers.some(filter => matches(filter, address, topics)))
          .map(({ log }) => log);
        const source = recentSources[venue];
        const timed = new Map(matched.map(log => [Number(log.blockNumber), logAt(log)]));
        const adaptTime = block => timed.get(block) ?? estimatedAt(block);
        const add = (at, count, event) => {
          if (at < cutoff || at > head.time) return;
          // 同秒桶最多保留两条摘要，后续合并时再按分钟取前两条。
          const previous = rows.get(at) ?? seconds.get(at);
          const row = previous ? { counts: { ...previous.counts }, events: [...previous.events] } : { counts: {}, events: [] };
          if (count) row.counts[venue] = (row.counts[venue] ?? 0) + weight;
          const summary = event && summarize(venue, event, at);
          if (summary) takeLargest(row.events, summary);
          rows.set(at, row);
        };
        if (['bridge', 'mint', 'vault', 'lighthouse', 'gallery'].includes(venue)) {
          for (const event of source.adapt(matched, adaptTime, from)) {
            add(event.blockTime ?? event.at ?? adaptTime(event.block), true, event);
          }
        } else {
          for (const log of matched) add(logAt(log), true, venue === 'stadium' && transferEvent(log));
        }
      }
      for (const [time, row] of rows) seconds.set(time, row);
      pages.length = 0;
    }
  }

  return {
    get cached() { return current?.body; },
    get progress() {
      if (!checkpoint) return 0;
      const { firstSample, segment } = checkpoint;
      return Math.min(99, Math.floor(100 * (segment.sample - firstSample) / (segment.head.block - firstSample + 1)));
    },
    async refresh(signal, read) {
      const head = await read(headAt);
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
        const start = incremental ? current.head : await findStart(head, cutoff, read);
        signal.throwIfAborted();
        const segment = samplingSegment(start, head, incremental ? start.block + 1 : start.block);
        const seconds = new Map(incremental ? [...current.seconds].filter(([time]) => time >= cutoff) : []);
        checkpoint = { startedAt, originalHead: head, firstSample: segment.sample, segment, seconds };
      }
      const { seconds } = checkpoint;
      await scan(checkpoint.segment, seconds, signal, read);
      signal.throwIfAborted();
      if (head.block > checkpoint.segment.head.block) {
        // 保留已读区间的时间估算，追加续扫时链头新增长的区块。
        const start = checkpoint.segment.head;
        checkpoint.segment = samplingSegment(start, head, start.block + 1);
        await scan(checkpoint.segment, seconds, signal, read);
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
      const body = { fromMs: cutoff, toMs: head.time, generatedAt: now(), sampled: true, minutes };
      current = { head, seconds, body };
      checkpoint = undefined;
      return body;
    },
  };
}
