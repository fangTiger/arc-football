export function summarizeBazaar(state, { start, end }, { net, url } = {}) {
  const rows = state?.night.start === start ? [...state.night.pools.values()] : [];
  const { count = 0, volumeUsdc = 0, blocks = null, minutes = [], addresses } = state?.night.start === start ? state.night : {};
  const trades = rows.map(({ pool, label, count, volumeUsdc }) => ({ pool, label, count, volumeUsdc }))
    .sort((a, b) => b.count - a.count || a.pool.localeCompare(b.pool));
  const changes = rows.filter(row => row.first && row.last)
    .map(({ pool, label, first, last }) => ({ pool, label, change: last.price / first.price - 1 }))
    .sort((a, b) => b.change - a.change || a.pool.localeCompare(b.pool));
  const newStalls = rows.filter(row => row.openedAt != null)
    .map(({ pool, label, openedAt }) => ({ pool, label, openedAt }))
    .sort((a, b) => a.openedAt - b.openedAt || a.pool.localeCompare(b.pool));
  const busiest = [...minutes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  return { start, end, count, volumeUsdc, addresses: addresses?.size ?? 0, trades, changes, newStalls, blocks, url, network: net?.name,
    busiestMinute: busiest ? { at: busiest[0], count: busiest[1] } : null,
    disclaimer: '非官方数据可视化，不构成交易建议。' };
}
