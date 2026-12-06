import { lang, t } from '../world/i18n-city.js';
import { formatAmount, formatTokenAmount } from './amount.js';
import { node, renderNode } from './hud/nodes.js';
import { shortAddress } from './log-fields.js';

export const time = at => new Date(at).toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
export const field = (label, value) => ({ label: t(label), value });
export const section = (title, fields) => ({ title: t(title), fields });
export function percent(rate, signed = false) {
  const value = rate * 100;
  return (signed && value > 0 ? '+' : '') + (Math.abs(value) >= 1e5 ? value.toExponential(2) : value.toFixed(1)) + '%';
}
export const link = (value, href) => ({ ...node('a', value), href, external: true });
export const getRows = (rows, describe) => rows.slice().reverse().map(describe);
export const transaction = tx => copyField('marketTx', tx, { href: net => net.tx + tx });

export function copyField(label, value, { prefix, href } = {}) {
  const short = [prefix, shortAddress(value)].filter(Boolean).join(' · ');
  return { label: t(label), content: net => [{
    ...node('span', null, [
      href ? link(short, href(net)) : node('code', short),
      { ...node('button', t('copy')), async onClick({ currentTarget }) {
        try { await navigator.clipboard.writeText(value); currentTarget.textContent = t('copied'); }
        catch { currentTarget.textContent = t('copyFail'); }
      } },
    ]), className: 'market-copy',
  }] };
}

export function amount(raw, decimals, token) {
  if (decimals == null) return String(raw) + ' · ' + t('marketRaw');
  return formatTokenAmount(raw, decimals) + ' ' + token;
}

export function priceText(price, unit) {
  if (price == null) return '—';
  const digits = price < .01 || price >= 1e8 ? price.toExponential(3)
    : price < 10 ? price.toLocaleString('en-GB', { maximumFractionDigits: 5 }) : formatAmount(price);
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
