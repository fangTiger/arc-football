import './i18n.js';
import { lookupAddress, renderHexChip } from '../../ui/hex-chip.js';
import { lang, t } from '../../world/i18n-city.js';
import { formatAmountDetail, formatSummaryAmount } from '../amount.js';
import { cameraFollow } from '../camera-follow.js';
import { describeFeedList } from '../hud/feed-list.js';
import { node, renderNode } from '../hud/nodes.js';
import { machineName, priceDistribution, summarizeSales } from './report.js';
import { machineFor } from './rules.js';

const clock = at => new Date(at).toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : 'en-GB', { hourCycle: 'h23' });
const compact = amount => formatSummaryAmount(amount) + ' USDC';
const money = (amount, raw) => formatAmountDetail(amount, raw) + ' USDC';
const field = (key, value, address) => ({ label: t(key), value, address });

export function describeSale(action, runner, machine = action.machine) {
  const amount = money(action.amount, action.amountRaw);
  const title = action.regular ? t('vdRegular', { n: action.visits }) : t('vdDetail');
  return {
    ...action, detailTitle: title, note: t('vdNote'), reason: t('vdReason'),
    label: [clock(action.at), machineName(machine), compact(action.amount)].join(' · '),
    columns: [{ tag: 'time', value: clock(action.at) }, { tag: 'span', value: machineName(machine) },
      { tag: 'strong', value: compact(action.amount) }],
    fields: [field('vdPayer', action.payer), field('vdPayee', action.payee), field('vdAmount', amount),
      { ...field('vdNonce', action.nonce, false), transaction: false }, field('vdRunner', runner ?? t('vdGeneric')),
      field('vdTx', action.ref.tx, false), ...(action.priceTag ? [field('vdPrice', amount)] : [])],
    transactionLabel: t('venueTransaction'),
  };
}

function drawMachines(document, state, runtime, describe, select) {
  const shell = document.createElement('section');
  shell.className = 'vd-machine-details';
  const nav = document.createElement('nav');
  nav.className = 'venue-tabs';
  const body = document.createElement('div');
  shell.append(nav, body);

  function show(machine) {
    runtime.machine = machine;
    const { payee, recent } = state.machines[machine];
    const customers = new Map();
    for (const sale of recent) customers.set(sale.payer, sale.regular || customers.get(sale.payer));
    const regulars = [...customers.values()].filter(Boolean).length;
    const prices = priceDistribution(recent);
    const max = Math.max(1, ...prices.map(({ count }) => count));
    const chart = node('ul', null, prices.map(({ amount, count }) => node('li', null, [
      node('span', compact(amount)), node('span', String(count)),
      node('meter'),
    ])));
    const histogram = renderNode(document, { ...chart, className: 'vd-prices' });
    [...histogram.querySelectorAll('meter')].forEach((meter, index) => {
      meter.max = max;
      meter.value = prices[index].count;
      meter.setAttribute('aria-label', money(prices[index].amount));
    });
    body.replaceChildren(
      renderNode(document, node('h3', machineName(machine))),
      ...(payee ? [renderHexChip(document, payee, { lookup: true, openLookup: lookupAddress, className: 'vd-address' })] : []),
      renderNode(document, node('h4', t('vdPrices'))),
      prices.length ? histogram : renderNode(document, node('p', '—')),
      renderNode(document, node('h4', t('vdComposition'))),
      renderNode(document, node('p', t('vdRegulars') + ' ' + regulars + ' · ' + t('vdOthers') + ' ' + (customers.size - regulars))),
      renderNode(document, describeFeedList(recent.slice(-15).reverse().map(describe), select, t('vdRecent'))),
    );
    [...nav.children].forEach((button, index) => button.setAttribute('aria-pressed', String(index === machine)));
  }

  state.machines.forEach(({ machine }) => nav.append(renderNode(document, {
    ...node('button', machine === 3 ? t('vdMisc') : String(machine + 1)), onClick: () => show(machine),
    label: machineName(machine),
  })));
  show(runtime.machine ?? 0);
  return shell;
}

export function vendingHud({ state, period, backfill }, runtime, runners) {
  const { machines, sales, recent, assignment } = state;
  const describeAction = action => describeSale(action, runners.peek(action.ref.tx),
    action.at < state.start ? action.machine : machineFor(action.payee, assignment));
  const actions = recent.slice(-40).reverse().map(describeAction);
  const summary = summarizeSales(sales, machines);
  const count = sales.length;
  const visits = new Set(sales.map(({ payer }) => payer));
  const status = backfill.status === 'loading' ? t('vdLoading')
    : backfill.status === 'error' ? t('vdError')
    : !backfill.incomplete && !recent.length && backfill.emptyReason ? t('vdNoSales') : '';
  return {
    title: t('venuePeriodTitle', { place: t('cityPlace_vending'), n: new Date(period.start).getHours() + 1 }),
    actions, describeAction,
    feedTitle: t('vdFeed'), feedNotice: status,
    metrics: [
      field('vdSales', count), field('vdRevenue', compact(summary.revenue)),
      field('vdCustomers', visits.size), field('vdHot', count ? machineName(summary.machines[0].machine) : '—'),
      field('vdInterval', count > 1 ? t('vdSeconds', { n: ((sales.at(-1).at - sales[0].at) / (count - 1) / 1000).toFixed(1) }) : '—'),
    ],
    countdown: { label: t('vdRemaining'), read() {
      const seconds = Math.max(0, Math.ceil((period.end - Date.now()) / 1000));
      return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    } },
    ticker: actions.slice(0, 4).map(sale => sale.label),
    tabs: [{ label: t('vdMachines'), draw: (document, select) => drawMachines(document, state, runtime, describeAction, select) }],
    follow: cameraFollow,
    shiftReport: runtime.report && { ...runtime.report, label: t('vdRoll') },
    onSelect: action => {
      const read = runners.read(action.ref.tx);
      if (runners.peek(action.ref.tx) === undefined) void read.then(() => runtime.refresh?.());
    },
  };
}
