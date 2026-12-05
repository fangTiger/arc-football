import { formatAmountDetail } from '../amount.js';
import { t } from '../../world/i18n-city.js';

const short = address => address ? address.slice(0, 8) + '…' + address.slice(-4) : '—';
const add = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const ranked = counts => [...counts].sort(([a, x], [b, y]) => y - x || String(a).localeCompare(String(b)));

export function priceDistribution(sales) {
  const counts = new Map();
  for (const { amount } of sales) add(counts, amount);
  return [...counts].sort(([a], [b]) => a - b).map(([amount, count]) => ({ amount, count }));
}

export function summarizeSales(sales, machines) {
  const customers = new Map();
  const first = new Set();
  let revenue = 0n, firstBlock, lastBlock;
  for (const sale of sales) {
    add(customers, sale.payer);
    if (sale.newCustomer) first.add(sale.payer);
    revenue += BigInt(Math.round(sale.amount * 1e6));
    if (Number.isSafeInteger(sale.block)) {
      firstBlock = Math.min(firstBlock ?? sale.block, sale.block);
      lastBlock = Math.max(lastBlock ?? sale.block, sale.block);
    }
  }
  const [address, count] = ranked(customers)[0] ?? [];
  return { attempts: sales.length, revenue: Number(revenue) / 1e6, revenueRaw: revenue, firstBlock, lastBlock,
    machines: (machines ?? []).map(({ machine, payee, sales }) => ({ machine, payee, count: sales.length }))
      .sort((a, b) => b.count - a.count || a.machine - b.machine),
    prices: priceDistribution(sales), regular: address ? { address, count } : null, newCustomers: first.size };
}

export const machineName = machine => t(machine === 3 ? 'vdMisc' : 'vdMachine', { n: machine + 1 });

export function vendingReport({ start, end, data }, net) {
  const summary = data ?? summarizeSales([]);
  return {
    title: t('vdReceipt'), period: { start, end, empty: !summary.attempts }, net,
    firstBlock: summary.firstBlock, lastBlock: summary.lastBlock, footer: { disclaimer: t('vdDisclaimer') },
    paper(ctx, { width, hero, footer }) {
      const rankedPrices = [...summary.prices].sort((a, b) => b.count - a.count || a.amount - b.amount);
      const prices = rankedPrices.slice(0, 4).map(({ amount, count }) =>
        ({ label: formatAmountDetail(amount) + ' USDC', count }));
      if (rankedPrices.length > 4) prices.push({
        label: t('vdOtherPrices'), count: rankedPrices.slice(4).reduce((sum, row) => sum + row.count, 0),
      });
      if (!prices.length) prices.push({ label: t('venueEmpty'), count: 0 });
      const h = 332 + prices.length * 23;
      const x = width / 2 - 215, y = hero.y + Math.floor((footer.y - hero.y - h) / 2), w = 430;
      const bottom = y + h;
      ctx.fillStyle = '#0005';
      ctx.fillRect(x + 8, y + 8, w, bottom - y);
      ctx.fillStyle = '#f2ead7';
      ctx.fillRect(x, y, w, bottom - y);
      ctx.beginPath();
      ctx.moveTo(x, bottom);
      for (let i = 0; i <= w; i += 10) ctx.lineTo(x + i, bottom + (i % 20 ? 6 : 0));
      ctx.lineTo(x + w, bottom);
      ctx.fill();
      ctx.fillStyle = '#604e3210';
      for (let i = 0; y + 2 + i * 8 < bottom; i++) ctx.fillRect(x + 2, y + 2 + i * 8, w - 4, 1);

      function line(left, right, at, size = 17) {
        ctx.font = size + 'px ui-monospace, "PingFang SC", monospace';
        ctx.fillStyle = '#25221e';
        ctx.textAlign = 'left';
        ctx.fillText(left, x + 26, at, 248);
        ctx.textAlign = 'right';
        ctx.fillText(right, x + w - 26, at, 177);
      }
      function rule(at) {
        ctx.strokeStyle = '#756d5e';
        ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.moveTo(x + 26, at); ctx.lineTo(x + w - 26, at); ctx.stroke();
        ctx.setLineDash([]);
      }

      line(t('vdReceipt'), '', y + 29, 27);
      rule(y + 53);
      line(t('vdRanking'), t('vdSales'), y + 75);
      const machines = summary.machines.length ? summary.machines : [0, 1, 2, 3].map(machine => ({ machine, count: 0 }));
      machines.forEach(({ machine, payee, count }, i) =>
        line(machineName(machine) + (payee ? '  ' + short(payee) : ''), String(count), y + 102 + i * 23, 15));
      rule(y + 184);
      line(t('vdPrices'), '', y + 205);
      const max = Math.max(1, ...prices.map(({ count }) => count));
      prices.forEach(({ label, count }, i) => {
        const at = y + 229 + i * 23;
        ctx.fillStyle = '#8d665947';
        ctx.fillRect(x + 237, at - 4, 125 * count / max, 8);
        line(label, count ? String(count) : '—', at, 15);
      });
      const totals = y + 220 + prices.length * 23;
      rule(totals);
      line(t('vdTopCustomer'), summary.regular ? short(summary.regular.address) + ' ×' + summary.regular.count : '—', totals + 24);
      line(t('vdNew'), String(summary.newCustomers), totals + 54);
      line(t('vdRevenue'), formatAmountDetail(summary.revenue, summary.revenueRaw) + ' USDC', totals + 91, 19);
    },
  };
}
