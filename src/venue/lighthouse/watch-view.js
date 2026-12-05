import { lang, t } from '../../world/i18n-city.js';
import { beamColors } from './beam.js';
import { destination, dollars } from './hud.js';
import { buildWatchReport } from './report.js';

export function buildWatchReportView(snapshot, net) {
  const report = buildWatchReport(snapshot, { net, lang: lang() });
  const { timeline, topThree, newWhales, destinations } = report.data;
  return {
    ...report,
    metrics: [
      { label: t('lhVolume'), value: timeline.length },
      { label: t('lhTotal'), value: dollars(timeline.reduce((total, action) => total + action.amountUsd, 0)) },
      { label: t('lhNew'), value: newWhales.length },
    ],
    hero(ctx, { x, y, width, height }) {
      function text(value, dx, dy, max, size = 21, color = '#eef5f7') {
        ctx.fillStyle = color;
        ctx.font = size + 'px system-ui, sans-serif';
        ctx.fillText(value, x + dx, y + dy, max);
      }
      ctx.textAlign = 'left';
      text(t('lhTimeline'), 29, 35, 590, 24);
      const lineX = x + 101, lineWidth = 506;
      const rows = { blue: 79, white: 105, gold: 131 };
      for (const [tier, label] of [['blue', 'lhBlue'], ['white', 'lhWhite'], ['gold', 'lhGold']]) {
        text(t(label), 29, rows[tier], 65, 15, beamColors[tier]);
        ctx.fillStyle = '#44536a';
        ctx.fillRect(lineX, y + rows[tier], lineWidth, 1);
      }
      timeline.forEach(action => {
        const at = Math.min(1, Math.max(0, (action.at - snapshot.start) / (snapshot.end - snapshot.start)));
        ctx.fillStyle = beamColors[action.tier];
        ctx.fillRect(lineX + lineWidth * at, y + rows[action.tier] - 8, 3, 16);
      });
      text('00′', 101, 161, 50, 15, '#a2b4bd');
      text('60′', 580, 161, 50, 15, '#a2b4bd');
      text(t('lhDestinations'), 29, 201, 590, 24);
      text(Object.entries(destinations).map(([place, n]) => destination(place) + ' × ' + n).join('  ·  '),
        29, 241, 594, 19, '#a2b4bd');
      text(t('lhNew'), 29, 291, 594, 23);
      text(newWhales.map(whale => '#' + whale.number).join('  ·  ') || '—', 29, 323, 594, 19, '#a2b4bd');
      ctx.fillStyle = '#364558';
      ctx.fillRect(x + 640, y + 20, 1, height - 40);
      text(t('lhTop'), 680, 35, width - 705, 24);
      topThree.forEach((action, i) => {
        text(dollars(action.amountUsd), 680, 98 + 98 * i, width - 705, 29, beamColors[action.tier]);
        text(destination(action.landing.place), 680, 133 + 98 * i, width - 705, 19, '#a2b4bd');
      });
    },
  };
}
