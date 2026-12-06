import { lang, t } from '../world/i18n-city.js';
import { formatTokenAmount } from './amount.js';
import { node, renderNode } from './hud/nodes.js';
import { copyValue } from './hud/detail-card.js';

export const time = at => new Date(at).toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
export const field = (label, value) => ({ label: t(label), value });
export const section = (title, fields) => ({ title: t(title), fields });
export function percent(rate, signed = false) {
  const value = rate * 100;
  return (signed && value > 0 ? '+' : '') + value.toLocaleString(lang(), {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  }) + '%';
}
export const link = (value, href) => ({ ...node('a', value), href, external: true });
export const getRows = (rows, describe) => rows.slice().reverse().map(describe);
export const transaction = tx => copyField('marketTx', tx, { href: net => net.tx + tx });

export function copyField(label, value, { prefix, href } = {}) {
  const full = [prefix, value].filter(Boolean).join(' · ');
  if (/^0x[0-9a-f]{40}$/i.test(value)) return { label: t(label), value: full, address: value };
  return { label: t(label), content: net => [
    href ? link(full, href(net)) : node('code', full),
    { ...node('span', null, [copyValue(value)]), className: 'venue-detail-actions' },
  ] };
}

export function amount(raw, decimals, token) {
  if (decimals == null) return String(raw) + ' · ' + t('marketRaw');
  return formatTokenAmount(raw, decimals, decimals) + ' ' + token;
}

export function priceText(price, unit) {
  if (price == null) return '—';
  const [mantissa, exponent] = price.toExponential(5).split('e');
  const decimals = 5 - Number(exponent);
  const raw = BigInt(mantissa.replace('.', ''));
  const digits = formatTokenAmount(decimals < 0 ? raw * 10n ** BigInt(-decimals) : raw, Math.max(0, decimals));
  return digits + (unit ? ' ' + unit : '');
}

export function actionRows(document, rows, select) {
  return renderNode(document, { ...node('ul', null, rows.map(row => node('li', null, [
    { ...node('button', row.label), onClick: () => select(row) },
  ]))), className: 'market-list' });
}

export function bulletin(snapshot, net, title, metrics, columns, count, disclaimer) {
  const data = snapshot.data;
  return {
    title, net, period: { ...snapshot, empty: !count }, eventCount: count, metrics,
    firstBlock: data?.blocks?.[0], lastBlock: data?.blocks?.[1],
    footer: { disclaimer },
    hero(ctx, box) {
      const width = box.width / columns.length;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      columns.forEach(({ heading, rows }, i) => {
        const x = box.x + i * width;
        ctx.fillStyle = i % 2 ? '#29211f' : '#312420';
        ctx.fillRect(x, box.y, width - 3, box.height);
        ctx.fillStyle = '#ffdb9d';
        ctx.font = '700 22px system-ui,sans-serif';
        ctx.fillText(heading, x + 20, box.y + 35, width - 40);
        rows.slice(0, 7).forEach((row, j) => {
          ctx.fillStyle = '#f8e8d4';
          ctx.font = '600 20px system-ui,sans-serif';
          ctx.fillText(row, x + 20, box.y + 81 + 38 * j, width - 40);
        });
      });
    },
  };
}
