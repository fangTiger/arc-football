import { eqnSource } from './sources/eqn.js';
import { matchesNews, mergeNews, searchNews } from './search.js';

const pollMs = 30_000;
const empty = () => ({ items: [], latest: [], matches: [], channels: null, next: null, query: '', status: 'idle', fresh: [] });

export function createNewsFeed({ source = eqnSource, onChange, now = Date.now }) {
  let state = empty();
  const seen = new Set();
  let active = false, controller, timer, loaded = false, paged = false;
  let filters = { query: '', channel: '', coin: '' };

  function update(changes) {
    state = { ...state, ...changes };
    onChange(state);
  }

  function schedule(delay, mode) {
    clearTimeout(timer);
    timer = setTimeout(() => void load(mode), delay);
  }

  async function load(mode) {
    if (!active) return;
    clearTimeout(timer);
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    const { query, channel, coin } = filters;
    const before = mode === 'more' ? state.next : undefined;
    const refresh = mode === 'refresh';
    const browseAll = !query && !channel && !coin;
    const options = { ...filters, before, signal };
    let retry;
    if (!refresh) update({ status: 'loading', fresh: [] });
    try {
      const page = query ? await searchNews(source, options, before ? 1 : 3)
        : await source.list(refresh ? { signal, limit: 20 } : { ...options, limit: 20 });
      if (signal.aborted) return;
      const newest = !query && !before && (browseAll || refresh);
      const fresh = newest && loaded ? page.items.filter(item => !seen.has(item.id)) : [];
      if (newest) {
        for (const item of page.items) seen.add(item.id);
        loaded = true;
      }
      if (before) paged = true;
      const incoming = refresh && !browseAll ? page.items.filter(item =>
        (!channel || item.channels.includes(channel)) && (!coin || item.coins.includes(coin))) : page.items;
      const items = before ? mergeNews(state.items, incoming)
        : refresh && (paged || !browseAll) ? mergeNews(incoming, state.items) : incoming;
      update({
        items, latest: newest ? page.items.slice(0, 5) : state.latest, fresh,
        matches: query ? (before ? items.filter(item => matchesNews(item, query)) : page.matches) : [],
        next: refresh && (paged || !browseAll) ? state.next : page.next === before ? null : page.next,
        status: 'ready',
      });
      if (!state.channels) {
        const channels = await source.channels({ signal });
        if (!signal.aborted) update({ channels, fresh: [] });
      }
    } catch (error) {
      if (signal.aborted) return;
      retry = error.retryAt;
      update({ status: error.status === 429 ? 'limited' : 'error', fresh: [] });
    } finally {
      if (!signal.aborted) {
        if (retry != null) schedule(Math.max(0, retry - now()), mode);
        else if (!query) schedule(pollMs, mode === 'latest' && state.status === 'error' ? mode : 'refresh');
      }
    }
  }

  return {
    start() {
      if (active) return;
      active = true;
      filters = { query: '', channel: '', coin: '' };
      state = empty();
      seen.clear();
      loaded = paged = false;
      void load('latest');
    },
    filter(next, delay = 0) {
      if (!active) return;
      controller?.abort();
      filters = { query: next.query.trim(), channel: next.channel, coin: next.coin.trim().toUpperCase() };
      paged = false;
      update({ query: filters.query, items: [], matches: [], next: null, fresh: [], status: 'loading' });
      schedule(delay, 'latest');
    },
    more() {
      if (active && state.next && state.status !== 'loading') void load('more');
    },
    stop() {
      active = false;
      clearTimeout(timer);
      controller?.abort();
      seen.clear();
      state = empty();
    },
    stats: () => ({ items: state.items.length, status: state.status,
      matches: { returned: state.items.length, exact: state.matches.length } }),
  };
}
