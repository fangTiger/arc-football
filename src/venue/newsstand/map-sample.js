import { eqnSource } from './sources/eqn.js';

const interval = 120_000;

export function createNewsMapSample(publish, source = eqnSource) {
  let visit, timer, nextAt = 0;

  async function poll(signal) {
    if (signal.aborted) return;
    const now = Date.now();
    if (now >= nextAt) {
      nextAt = now + interval;
      try {
        const { items } = await source.list({ limit: 1, signal });
        if (!signal.aborted) publish('newsstand', { time: items[0]?.time, at: now });
      } catch (error) {
        if (!signal.aborted && error.retryAt) nextAt = Math.max(nextAt, error.retryAt);
      }
    }
    if (!signal.aborted) timer = setTimeout(() => void poll(signal), Math.max(0, nextAt - Date.now()));
  }

  return {
    start() {
      if (visit) return;
      visit = new AbortController();
      void poll(visit.signal);
    },
    stop() {
      visit?.abort();
      visit = null;
      clearTimeout(timer);
    },
  };
}
