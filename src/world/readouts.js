import { allEpisodes, isReleased } from '../cinema/catalog.js';
import { arcadeCounts } from '../venue/arcade/catalog.js';
import { STATS_WINDOW_MS } from '../config.js';
import { lang, newsTime, t } from './i18n-city-common.js';
import { districtHeat, hoverNumbers } from './data.js';

export const stats = () => t('cityStats');
export const name = id => t('cityPlace_' + (id === 'center' ? 'stadium' : id));
export const count = value => value.toLocaleString(lang() === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 2 });
const blockValue = feed => feed?.blockTime > 0 ? feed.blockTime.toFixed(2) : '';
export const blockSeconds = feed => {
  const value = blockValue(feed);
  return value ? value + ' s' : stats();
};

export function placeSummary(place, data, now = Date.now()) {
  const { id, status } = place;
  if (data.rewind) return t('cityRewindCount', { n: count(data.rewind.counts[id] ?? 0) });
  if (status === 'planned') return t('cityStatus_planned');
  const key = 'cityNow_' + id;
  if (id === 'cinema') return t(key, {
    n: count(allEpisodes.length), released: count(allEpisodes.filter(ep => isReleased(ep)).length),
  });
  if (id === 'arcade') { const { n, booths } = arcadeCounts(); return t(key, { n: count(n), booths: count(booths) }); }
  const sample = data.samples?.[id];
  if (id === 'lending') return sample ? t(key, { n: count(sample.utilization * 100) }) : t('cityLendingFirstVisit');
  if (id === 'workshop' || id === 'launchpad') return t(key);
  if (id === 'council') return sample ? t(key, { n: count(sample.proposers) }) : '';
  if (id === 'newsstand') return sample?.time != null
    ? t(key, { time: newsTime(sample.time) }) : t('cityFirstSample');
  if (id === 'exchange') return sample?.perMinute != null
    ? t(key, { n: count(sample.perMinute) }) : t('cityFirstSample');
  if (sample) return t(key, { n: count(sample.count), blocks: count(sample.blocks) });
  if (['bazaar', 'keys', 'gold', 'dock', 'apartments', 'post', 'gallery', 'agents'].includes(id)) return t('cityFirstSample');
  if (id === 'stadium') return Number.isFinite(data.feed?.window?.count) && data.feed.lastBlock
    ? t(key, { n: count(data.feed.window.count) }) : stats();
  if (id === 'vault') return data.feed?.lastBlock
    ? t(key, { n: count(data.status?.counts?.vault ?? 0) }) : stats();
  const numbers = hoverNumbers(id, data, now);
  if (!numbers) return stats();
  if (id === 'clock') return t(key, { height: count(numbers.head) });
  if (id === 'fx') {
    if (!('rate' in numbers)) return stats();
    const rate = numbers.rate.toLocaleString('en-US', { maximumFractionDigits: 5 });
    if (numbers.minutes == null) return t(key, { rate, ago: '' }).replace(/ · $/, '');
    const ago = numbers.minutes === 0 ? t('cityJustNow') : t('cityAgo', { n: numbers.minutes });
    return t(key, { rate, ago });
  }
  if (id === 'mint') return t(key, { a: (numbers.mint ?? 0).toFixed(1), b: (numbers.burn ?? 0).toFixed(1) });
  const rate = numbers[{ bridge: 'bridge', lighthouse: 'whale', vending: 'x402' }[id]];
  return Number.isFinite(rate) ? t(key, { n: rate.toFixed(1) }) : stats();
}

export function pulseLabel(openedAt, now) {
  const elapsed = Math.max(0, now - openedAt);
  if (elapsed >= STATS_WINDOW_MS) return t('cityWindowFull');
  const n = Math.floor(elapsed / 60_000);
  return t(n === 0 ? 'cityWindowNow' : 'cityWindowMinutes', { n });
}

export const pulseKeys = ['cityPulseVolume', 'cityEvents', 'cityHottest', 'cityBlockTime', 'cityBridgeTransfers'];

const missing = { value: '—', muted: true };

function pulseVolume(volume) {
  const digits = volume && Math.abs(volume) < .01 ? { maximumSignificantDigits: 2 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return volume.toLocaleString(lang(), digits);
}

export function pulseValues({ feed, status, heatMap, heat = {} }) {
  const ranked = Object.entries((heatMap ?? districtHeat(heat)).districts).filter(([id]) => id !== 'civic')
    .sort((a, b) => b[1] - a[1]);
  const hottest = status?.windowEvents > 0 && ranked.find(([, ratio]) => ratio >= 1);
  const quiet = feed?.lastBlock || status?.windowEvents ? { value: t('cityQuiet'), muted: true } : missing;
  const volume = feed?.window?.volume;
  const events = status?.windowEvents;
  const block = blockValue(feed);
  const bridge = hoverNumbers('bridge', { heat, feed })?.bridge;
  return [
    feed?.lastBlock && Number.isFinite(volume) ? { value: pulseVolume(volume), unit: 'USDC' } : missing,
    feed?.lastBlock && Number.isFinite(events)
      ? { value: count(events), unit: t('cityEventUnit', { plural: events === 1 ? '' : 's' }) } : missing,
    hottest ? { value: hottest[0] === 'market' && lang() === 'en' ? 'Market' : name(hottest[0]),
      unit: hottest[1].toFixed(2) + '×', district: hottest[0] } : quiet,
    block ? { value: block, unit: 's' } : missing,
    Number.isFinite(bridge) ? { value: bridge.toFixed(1), unit: t('cityBridgeUnit') } : missing,
  ];
}
