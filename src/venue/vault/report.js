import { CCTP_DOMAINS } from '../../city/registry.js';
import { USDC } from '../../config.js';
import { t } from '../../world/i18n-city.js';
import { formatSummaryAmount as formatAmount } from '../amount.js';
import { rankFlows, summarizeVault } from './rules.js';

export const money = raw => formatAmount(Number(raw) / 1e6) + ' USDC';
export const domainName = domain => domain == null ? '—' : CCTP_DOMAINS[domain] ?? t('vaultDomain', { n: domain });
export const short = value => value.slice(0, 6) + '…' + value.slice(-4);
export const batchPrefix = value => value.slice(2, 8).toUpperCase();
export const dayNumber = start => new Date(start).getHours() + 1;

export function buildVaultReport(state, bounds) {
  const score = summarizeVault(state, bounds);
  return { bounds, score, sources: score.sources, destinations: score.destinations,
    firstBlock: score.rows[0]?.block, lastBlock: score.rows.at(-1)?.block };
}

function legs(map) {
  const ranked = rankFlows(map);
  const rest = ranked.slice(5);
  const result = ranked.slice(0, rest.length === 1 ? 6 : 5).map(([domain, raw]) => ({ name: domainName(domain), raw }));
  if (rest.length > 1) result.push({ name: t('vaultOther'), raw: rest.reduce((sum, [, value]) => sum + value, 0n) });
  return result;
}

export function drawSankey(ctx, { x, y, width, height }, sources, destinations, { compact = false } = {}) {
  const chartWidth = compact ? 560 : 1120;
  const scale = width / chartWidth;
  const chartHeight = height / scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const text = (value, tx, ty, color = '#ecf5f2', size = 24, align = 'left') => {
    ctx.font = '600 ' + size + 'px system-ui, "PingFang SC", sans-serif';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(value, tx, ty, compact ? 130 : 206);
  };
  ctx.fillStyle = '#111c22';
  ctx.fillRect(0, 0, chartWidth, chartHeight);
  const inset = compact ? 12 : 28, midX = chartWidth / 2;
  const rightEdge = chartWidth - inset;
  text(t('vaultSources'), inset, 30, '#aac5c5', 23);
  text(t('vaultDestinations'), rightEdge, 30, '#dac3a1', 23, 'right');
  if (!sources.size && !destinations.size) {
    text(t('venueEmpty'), midX, chartHeight / 2, '#a2b4bd', 26, 'center');
    ctx.restore();
    return;
  }

  const columns = [legs(sources), legs(destinations)];
  const totals = columns.map(entries => entries.reduce((sum, { raw }) => sum + Number(raw), 0));
  const max = Math.max(1, ...totals), center = (chartHeight + 58) / 2;
  const usable = chartHeight - 110;
  const thickness = raw => Math.max(6, Number(raw) / max * usable * .78);
  ctx.fillStyle = '#cba97b';
  const halfHub = compact ? 8 : 18;
  ctx.fillRect(midX - halfHub, 56, halfHub * 2, chartHeight - 78);
  text(t('cityPlace_vault'), midX, 29, '#ffe2af', 23, 'center');
  columns.forEach((entries, side) => {
    const left = side === 0;
    const color = left ? '#59c8c6' : '#e3af6c';
    const sideX = compact ? 146 : 246;
    const from = left ? sideX : midX + halfHub;
    const to = left ? midX - halfHub : chartWidth - sideX;
    const spread = usable / Math.max(1, entries.length);
    let edge = center - entries.reduce((sum, { raw }) => sum + thickness(raw), 0) / 2;
    for (const [index, { name, raw }] of entries.entries()) {
      const h = thickness(raw), pos = 55 + spread * (index + .5);
      const outer = Math.min(h, spread * .86);
      const [fromY, toY] = left ? [pos - outer / 2, edge] : [edge, pos - outer / 2];
      const fromHeight = left ? outer : h, toHeight = left ? h : outer;
      const mid = (from + to) / 2;
      ctx.beginPath();
      ctx.moveTo(from, fromY);
      ctx.bezierCurveTo(mid, fromY, mid, toY, to, toY);
      ctx.lineTo(to, toY + toHeight);
      ctx.bezierCurveTo(mid, toY + toHeight, mid, fromY + fromHeight, from, fromY + fromHeight);
      ctx.closePath();
      ctx.globalAlpha = .52;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillRect(left ? from - 6 : to, pos - Math.max(5, outer / 2), 6, Math.max(10, outer));
      text(name, left ? inset : rightEdge, pos - 10, '#edf5f5', 23, left ? 'left' : 'right');
      text(money(raw), left ? inset : rightEdge, pos + 14, color, 20, left ? 'left' : 'right');
      edge += h;
    }
  });
  ctx.restore();
}

export function vaultReportView(data, net) {
  const { bounds, score, firstBlock, lastBlock, sources, destinations } = data;
  const metric = (label, value) => ({ label: t(label), value });
  return {
    title: () => t('vaultReport'), period: bounds, net, firstBlock, lastBlock, eventCount: score.rows.length,
    hero: (ctx, box) => drawSankey(ctx, box, sources, destinations),
    metrics: [
      metric('vaultMaxIn', score.maxDeposit ? money(score.maxDeposit.value) : '—'),
      metric('vaultMaxOut', score.maxWithdraw ? money(score.maxWithdraw.value) : '—'),
      metric('vaultBatches', score.batches + ' · USDC ' + (score.batchTokens.get(USDC) ?? 0)), metric('vaultNonUsdc', score.nonUsdc),
    ],
    footer: { disclaimer: t('vaultNote') },
  };
}
