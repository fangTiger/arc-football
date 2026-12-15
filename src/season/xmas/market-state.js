import { createBazaarRules } from '../../venue/bazaar/rules.js';
import { parseSwap } from '../../venue/bazaar/swap.js';

export const marketSpillCount = level => 6 + Math.floor(level / 2);
export const pyramidSpeed = count => Math.min(2.8, count * .065);

export function createMarketReadings() {
  const rules = createBazaarRules();
  let state = rules.initialState;
  function reduce(events, now) {
    state = rules.reduce(state, { events, now }).state;
  }
  return {
    snapshot(events, at) {
      reduce(events.filter(event => event?.ref?.tx && event.pool && event.at <= at), at);
    },
    ingest({ logs = [], at, blockTo, blockSeconds }) {
      const events = logs.flatMap(log => {
        const number = Number(log.blockNumber);
        const estimate = Number.isFinite(blockTo) && blockSeconds > 0
          ? at - Math.max(0, blockTo - number) * blockSeconds * 1000 : at;
        const event = parseSwap(log, { now: estimate });
        return event ? [{ ...event, at: Math.min(event.at, at) }] : [];
      });
      reduce(events, at);
    },
    read(now) {
      reduce([], now);
      return {
        stalls: state.stalls, cluster: state.cluster,
        count: state.stalls.reduce((sum, stall) => sum + stall.brightness, state.cluster?.brightness ?? 0),
      };
    },
  };
}
