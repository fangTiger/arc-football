import { sceneDressing, lines } from './stage.js';
import { rallyPrices } from './events.js';
import { TOKENS } from '../../../venue/venue-tokens.js';
import { shortAddress } from '../../../venue/log-fields.js';
import { lang } from '../../../i18n.js';
import { getSeasonState } from '../../state.js';

const seasons = new Map();

export function mount(context) {
  const initial = context.state.date;
  const year = initial.getFullYear() - Number(initial.getMonth() === 0);
  const starts = +new Date(year, 11, 24);
  const network = context.net.key, previous = seasons.get(network);
  const prices = previous?.year === year ? previous.prices : new Map();
  if (previous?.year !== year) seasons.set(network, { year, prices });
  function capture(row) {
    if (!(row.price > 0) || !row.key || row.at < starts) return;
    const at = row.at, label = (TOKENS[row.base]?.symbol ?? shortAddress(row.base)) + '/' + row.unit;
    const points = prices.get(row.key) ?? [];
    const point = { at, price: row.price, label };
    if (points.length < 2) points.push(point);
    else {
      if (at < points[0].at) points[0] = point;
      if (at >= points[1].at) points[1] = point;
    }
    points.sort((a, b) => a.at - b.at);
    prices.set(row.key, points);
    if (prices.size > 128) prices.delete(prices.keys().next().value);
  }
  const dressing = sceneDressing('exchange', {
    at: [3.14, 7.55, -3.5], scale: 1.45, width: 4.85, arrangement: 'window',
    models: [['candle', { key: 'buy', color: '#f2bd71' }], ['candle', { key: 'sell', color: '#8fc5dc' }]],
    variant: (_, row) => row.direction === 'sell' ? 'sell' : 'buy',
    actionAt: [0, 1.05, .53],
    sign: ['圣诞老人行情观察', 'Santa Claus Rally Watch'], signHeight: 1.9, signAt: [0, 3.04, .05],
    showSign: ({ date }) => date.getMonth() === 11 && date.getDate() >= 24 || date.getMonth() === 0 && date.getDate() <= 5,
    lines: ({ state }) => {
      const zh = lang() === 'zh';
      // 样例日期可以与实际链上观测时间不同，价格只来自被选区间中的成交。
      const rows = rallyPrices(prices, getSeasonState().date).sort((a, b) => (state?.pairs?.get(b.key)?.volume ?? 0) -
        (state?.pairs?.get(a.key)?.volume ?? 0)).slice(0, 3);
      return [
        ...rows.map(({ label, change }) => lines(label + '  ' + (change >= 0 ? '+' : '') + (100 * change).toFixed(2) + '%',
          change >= 0 ? '#efbf7e' : '#9fc9e2')),
        lines(zh ? '以最早观测价为基准 · 不构成建议' : 'From first observed price · Seasonal nickname, not advice.'),
      ];
    },
  })(context);
  const data = dressing.data;
  dressing.data = (actions, snapshot) => {
    for (const row of snapshot.state?.basis?.values() ?? []) capture(row);
    for (const row of snapshot.state?.recent ?? []) capture(row);
    actions.forEach(capture);
    data(actions, snapshot);
  };
  return dressing;
}
