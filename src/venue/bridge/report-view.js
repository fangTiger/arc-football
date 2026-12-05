import { lang, t } from '../../world/i18n-city.js';
import { buildBridgeReport } from './report.js';
import { chainName, clock, compact, drawRoutes, inboundColor, outboundColor, percent } from './routes.js';

export function bridgeReport(snapshot, net) {
  const report = buildBridgeReport(snapshot, { lang: lang(), net });
  const { routes, topIn, topOut, vehicleShare, busiestMinute } = report.data;
  return {
    ...report,
    hero(ctx, box) {
      const { x, y } = box;
      drawRoutes(ctx, { x: x + 10, y: y + 12, width: 540, height: 328, amounts: true }, routes);
      function text(value, left, top, color = '#e6f1f3', size = 16) {
        ctx.textAlign = 'left';
        ctx.fillStyle = color;
        ctx.font = `600 ${size}px system-ui`;
        ctx.fillText(value, left, top, 246);
      }
      const left = x + 571;
      for (const [index, [actions, key, color]] of [[topIn, 'bridgeTopIn', inboundColor], [topOut, 'bridgeTopOut', outboundColor]].entries()) {
        const xx = left + index * 264;
        text(t(key), xx, y + 30, color, 20);
        actions.forEach((action, i) => text(`${i + 1}. ${chainName(action.domain)} · ${compact(action.amount)} USDC`, xx, y + 61 + i * 23));
      }
      text(t('bridgeMix'), left, y + 185, '#a2bbc5', 18);
      Object.entries(vehicleShare).forEach(([kind, share], i) => {
        text(t('bridge-' + kind), left, y + 218 + i * 28);
        ctx.fillStyle = '#193844'; ctx.fillRect(left + 111, y + 213 + i * 28, 260, 9);
        ctx.fillStyle = inboundColor; ctx.fillRect(left + 111, y + 213 + i * 28, 260 * share, 9);
        text(percent(share), left + 388, y + 218 + i * 28);
      });
      const peak = busiestMinute ? clock(busiestMinute.start, true) + ' · ' + busiestMinute.trips + ' ' + t('bridgeTrips') : '—';
      text(t('bridgePeak') + ' · ' + peak, left, y + 319, '#a2bbc5');
    },
  };
}
