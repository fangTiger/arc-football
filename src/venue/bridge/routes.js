import '../../world/i18n-city-bridge.js';
import { lang, t } from '../../world/i18n-city.js';
import { CCTP_DOMAINS } from '../../city/registry.js';

import { formatSummaryAmount } from '../amount.js';
import { SAME_CHAIN } from './traffic.js';

export const inboundColor = '#74e8d4', outboundColor = '#ffc276';
const chineseChains = { 0: '以太坊', 1: '雪崩链' };
export const chainName = domain => domain == null ? t('bridgeUnknown')
  : domain === SAME_CHAIN ? t('bridgeSameChain')
  : (lang() === 'zh' ? chineseChains[domain] : undefined) ?? CCTP_DOMAINS[domain] ?? t('bridgeDomain', { n: domain });
export const routeName = row => row?.lane === 'other' ? t('bridgeOther') : chainName(row?.domain);
const locale = () => lang() === 'zh' ? 'zh-CN' : 'en-GB';
export const compact = formatSummaryAmount;
export const money = n => n == null ? '—' : compact(n) + ' USDC';
export const percent = n => n.toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 1 });
export const clock = (at, short = false) => new Date(at).toLocaleTimeString(locale(), {
  hour: '2-digit', minute: '2-digit', ...(short ? {} : { second: '2-digit' }), hourCycle: 'h23',
});
export const periodNumber = start => new Date(start).getHours() + 1;

export function drawRoutes(ctx, { x = 0, y = 0, width, height, amounts = false }, routes, selected) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width / 640, height / 360);
  ctx.fillStyle = '#0a1721';
  ctx.fillRect(0, 0, 640, 360);
  ctx.strokeStyle = '#16313c';
  ctx.lineWidth = 1;
  for (let i = 0; i < 640; i += 24) ctx.strokeRect(i, 0, 24, 360);
  for (let i = 0; i < 360; i += 24) ctx.strokeRect(0, i, 640, 24);
  const centerX = 320, centerY = 154;
  const max = Math.max(1, ...routes.flatMap(row => [row.in, row.out]));
  const peers = routes.filter(row => row.domain !== SAME_CHAIN);
  const own = routes.find(row => row.domain === SAME_CHAIN);
  const nodes = peers.map((row, index) => {
    const angle = -Math.PI * .79 + 2 * Math.PI * index / peers.length;
    return { row, x: centerX + Math.cos(angle) * 182, y: centerY + Math.sin(angle) * 94 };
  });
  if (own) nodes.push({ row: own, x: 320, y: 292 });
  for (const node of nodes) {
    const { row, x, y } = node;
    ctx.globalAlpha = selected === undefined || selected === row.domain ? 1 : .09;
    for (const [value, color, bend] of [[row.in, inboundColor, 12], [row.out, outboundColor, -12]]) {
      if (!value) continue;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(selected === row.domain ? 3 : 1, 13 * value / max) + (selected === row.domain ? 2 : 0);
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.quadraticCurveTo((centerX + x) / 2, (centerY + y) / 2 + bend, x, y);
      ctx.stroke();
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const node of nodes) {
    const { row, x, y } = node;
    ctx.globalAlpha = selected === undefined || selected === row.domain ? 1 : .50;
    ctx.fillStyle = '#152e3c';
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e7f5f6';
    ctx.font = `650 ${routes.length > 12 ? 20 : 26}px system-ui`;
    const align = x < 285 ? 'right' : x > 355 ? 'left' : 'center';
    ctx.textAlign = align;
    const left = x + (align === 'right' ? -10 : align === 'left' ? 10 : 0);
    const top = y + (align === 'center' ? (y < centerY ? -18 : 18) : 0);
    const label = chainName(row.domain), labelWidth = Math.min(ctx.measureText(label).width, 130);
    node.label = { x: left - (align === 'right' ? labelWidth : align === 'center' ? labelWidth / 2 : 0),
      y: top - 13, width: labelWidth, height: 26 };
    ctx.fillText(label, left, top, 130);
    if (amounts) {
      ctx.fillStyle = '#a2bbc5';
      ctx.font = '12px system-ui';
      ctx.fillText('↙ ' + compact(row.in) + '  ↗ ' + compact(row.out), left, top + (y < centerY && align === 'center' ? -14 : 14), 108);
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#132e3a';
  ctx.strokeStyle = inboundColor;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(centerX, centerY, 29, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#eef9f9';
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px system-ui';
  ctx.fillText('Arc', centerX, centerY);
  ctx.textAlign = 'left';
  ctx.font = 'bold 16px system-ui';
  ctx.fillText(t('bridgeRoutes'), 17, 22);
  [[inboundColor, 'bridgeIn'], [outboundColor, 'bridgeOut']].forEach(([color, key], index) => {
    const left = 18 + index * 120;
    ctx.fillStyle = color;
    ctx.fillRect(left, 341, 16, 3);
    ctx.fillText(t(key), left + 23, 343);
  });
  ctx.restore();
  return nodes;
}
