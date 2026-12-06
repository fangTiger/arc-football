import { formatFxRate, formatSummaryAmount } from '../venue/amount.js';
import { STATS_WINDOW_MS } from '../config.js';
import { lang, t } from './i18n-city-common.js';
import { districtHeat, hoverNumbers } from './data.js';

export const stats = () => t('cityStats');
export const name = id => t('cityPlace_' + (id === 'center' ? 'stadium' : id));
export const count = value => value.toLocaleString(lang() === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 2 });
export const blockSeconds = feed => feed?.blockTime > 0 ? feed.blockTime.toFixed(2) + ' s' : stats();

export function placeSummary(place, data, now = Date.now()) {
  if (place.status === 'planned') return t('cityVerifying');
  const sample = data.samples?.[place.id];
  if (sample) return t('citySampledCount', { n: count(sample.count), blocks: count(sample.blocks) });
  const numbers = hoverNumbers(place.id, data, now);
  if (!numbers) {
    if (place.id === 'vault' && data.feed?.lastBlock) return t('cityObserved', { n: count(data.status?.counts?.vault ?? 0) });
    return stats();
  }
  if ('head' in numbers) return '#' + count(numbers.head);
  if ('rate' in numbers) return formatFxRate(numbers.rate) +
    (numbers.minutes == null ? '' : ' · ' + (numbers.minutes === 0 ? t('cityJustNow') : t('cityAgo', { n: numbers.minutes })));
  return Object.entries(numbers).map(([kind, n]) => t('cityRate', { n: n.toFixed(1), label: t('cityRate_' + kind) })).join(' · ');
}

export function pulseLabel(key, openedAt, now) {
  if (key !== 'cityVolume' && key !== 'cityEvents') return t(key);
  const elapsed = Math.max(0, now - openedAt);
  if (elapsed >= STATS_WINDOW_MS) return t(key);
  const n = Math.floor(elapsed / 60_000);
  return t(key + 'Short', { window: t(n === 0 ? 'cityWindowNow' : n === 1 ? 'cityWindowOne' : 'cityWindowMinutes', { n }) });
}

export const pulseKeys = ['cityVolume', 'cityEvents', 'cityHottest', 'cityBlockTime', 'cityBridgeTransfers'];

export function pulseValues({ feed, status, heatMap, heat = {} }) {
  const ranked = Object.entries((heatMap ?? districtHeat(heat)).districts).filter(([id]) => id !== 'civic')
    .sort((a, b) => b[1] - a[1]);
  const hottest = status?.windowEvents > 0 && ranked.find(([, ratio]) => ratio >= 1);
  const quiet = feed?.lastBlock || status?.windowEvents ? t('cityQuiet') : stats();
  return [
    feed?.lastBlock ? formatSummaryAmount(feed.window.volume) + ' USDC' : stats(),
    feed?.lastBlock && status ? count(status.windowEvents) : stats(),
    hottest ? name(hottest[0]) + ' · ' + hottest[1].toFixed(2) + '×' : quiet,
    blockSeconds(feed),
    heat.bridge?.rate?.toFixed(1) ?? (feed?.lastBlock ? '0.0' : stats()),
  ];
}
