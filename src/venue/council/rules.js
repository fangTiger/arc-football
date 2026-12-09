import { shortAddress } from '../log-fields.js';

export const SEAT_LIMIT = 24;
export const proposerLabel = proposer => proposer ? shortAddress(proposer) : '—';

export function blockInterval(first, last) {
  return first && last && last.height > first.height
    ? Math.max(0, last.at - first.at) / (1000 * (last.height - first.height)) : null;
}

export function createCouncilState() {
  const seats = new Map(), latestBySeat = new Map();
  const recent = [];
  const proposers = new Set();
  let first, last, observed, unobserved, streak, longest, counts;

  function resetPeriod() {
    first = undefined;
    observed = unobserved = streak = longest = 0;
    counts = new Map();
  }
  resetPeriod();

  function add(blocks, start = -Infinity) {
    for (const block of blocks) {
      if (last && block.height <= last.height) continue;
      proposers.add(block.proposer);
      if (!seats.has(block.proposer) && seats.size < SEAT_LIMIT) seats.set(block.proposer, seats.size);
      const previous = last;
      const gap = previous ? block.height - previous.height - 1 : 0;
      last = { ...block, interval: blockInterval(previous, block) };
      if (seats.has(block.proposer)) latestBySeat.set(block.proposer, last);
      recent.unshift(last);
      if (recent.length > 24) recent.pop();
      if (block.at < start) continue;
      if (observed) unobserved += gap;
      first ??= block;
      observed++;
      streak = streak && !gap && previous?.proposer === block.proposer ? streak + 1 : 1;
      longest = Math.max(longest, streak);
      counts.set(block.proposer, (counts.get(block.proposer) ?? 0) + 1);
    }
  }

  function summary() {
    const rows = [...counts].map(([proposer, count]) => ({ proposer, count, share: count / observed }));
    const highest = Math.max(...counts.values()), lowest = Math.min(...counts.values());
    const tied = count => rows.filter(row => row.count === count).map(row => proposerLabel(row.proposer));
    return {
      observed, unobserved, proposers: rows.length, rows, longest, average: blockInterval(first, observed ? last : null),
      most: tied(highest), least: tied(lowest), blocks: observed ? [first.height, last.height] : undefined,
    };
  }

  return { seats, latestBySeat, recent, add, summary, resetPeriod, proposerCount: () => proposers.size };
}
