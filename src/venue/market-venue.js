import { defineVenue } from './define.js';
import { t } from '../world/i18n-city.js';
import './market.css';

export async function loadMarketVenue(id, config, build, hud, summarize, report, { autoReport = false, periodTitle = 'venuePeriodTitle' } = {}) {
  const runtime = {};
  let lastRender;
  const venue = await defineVenue({
    id, ...config, period: { ...config.period, paintOnRefresh: config.period.paintOnRefresh ?? false },
    load: async () => ({ createInterior(context) {
      if (report) runtime.open = () => context.showReport(report(runtime.report, context.net));
      const interior = build({ ...context, runtime });
      runtime.stats = interior.stats;
      return {
        ...interior,
        roll(snapshot) {
          if (autoReport && !snapshot.data) return;
          runtime.report = snapshot;
          if (autoReport) runtime.open();
        },
        dispose() { interior.dispose(); runtime.stats = undefined; },
      };
    } }),
    hud: data => {
      const model = hud(data, runtime);
      return {
        ...model,
        ...(data.periodSkippedBlocks && { feedNotice: [model.feedNotice, t('marketSkippedBlocks', { n: data.periodSkippedBlocks })].filter(Boolean).join(' ') }),
        title: t(periodTitle, {
          place: t('cityPlace_' + id),
          n: 1 + Math.floor((data.period.start - new Date(data.period.start).setHours(0, 0, 0, 0)) / config.period.lengthMs),
        }),
        countdown: {
          label: t('marketRemaining'),
          read() {
            const seconds = Math.max(0, Math.ceil((data.period.end - Date.now()) / 1000));
            return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
          },
        },
        shiftReport: runtime.open && runtime.report && { label: t(id + 'Report'), open: runtime.open },
      };
    },
  })();
  const debug = window.__debug ??= {};
  const previous = debug.venue;
  debug.venue = name => {
    if (name !== id) return previous?.(name);
    const { state, period, history, liveQuery, backfill } = venue.stats();
    const place = debug.place?.();
    if (place?.current === id && !place.transition) lastRender = place.render;
    return { period, history, score: summarize(state, period), liveQuery, ...(config.backfill || backfill.snapshot ? { backfill } : {}), render: lastRender, ...runtime.stats?.() };
  };
  return venue;
}
