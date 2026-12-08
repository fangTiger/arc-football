function matcher(query) {
  const terms = query.trim().split(/\s+/u).filter(Boolean).map(word => {
    if (!/\p{Script=Latin}/u.test(word)) return item => item.text.zh?.includes(word);
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp('(?:^|[^\\p{Script=Latin}\\p{Nd}])' + escaped + '(?=$|[^\\p{Script=Latin}\\p{Nd}])', 'iu');
    const ticker = /^[A-Z]{2,10}$/.test(word);
    return item => pattern.test(item.text.en ?? '') || pattern.test(item.text.zh ?? '') ||
      (ticker && item.coins.includes(word));
  });
  return item => terms.every(matches => matches(item));
}

export const matchesNews = (item, query) => matcher(query)(item);

export function mergeNews(...pages) {
  const items = new Map();
  for (const page of pages) for (const item of page) if (!items.has(item.id)) items.set(item.id, item);
  return [...items.values()];
}

export async function searchNews(source, options, maxPages = 3) {
  const matches = matcher(options.query);
  let items = [], exact = [], before = options.before;
  for (let page = 0; page < maxPages; page++) {
    options.signal?.throwIfAborted();
    const result = await source.list({ ...options, before, limit: 50 });
    items = mergeNews(items, result.items);
    exact = items.filter(matches);
    const previous = before;
    before = result.next === previous ? null : result.next;
    if (!before || exact.length >= 10) break;
  }
  return { items, matches: exact, next: before };
}
