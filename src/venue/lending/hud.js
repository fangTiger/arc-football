import { t } from '../../world/i18n-city.js';
import { formatSummaryAmount, formatTokenAmount } from '../amount.js';
import { node, renderNode } from '../hud/nodes.js';
import { shortAddress } from '../log-fields.js';
import { bulletin, field, getRows, percent, time } from '../market-hud.js';
import { TOKENS } from '../venue-tokens.js';
import { LENDING_CONTRACT } from './filters.js';
import { annualBorrowRate, lendingSummary, marketToken, rankedMarkets, utilization } from './rules.js';

export const lendingLabel = id => id ? TOKENS[id]?.symbol ?? shortAddress(id) : '—';
export const lendingPercent = value => value == null ? '—' : percent(value);
export const lendingApr = rate => rate == null ? t('lendingAwaitingAccrual') : percent(annualBorrowRate(rate));
export const lendingDeposit = (value, symbol, language) =>
  formatSummaryAmount(value, language, { largeUnits: true }) + ' ' + symbol;
const amount = (raw, id, exact = false) => {
  if (raw == null) return '—';
  const token = TOKENS[id];
  const value = token ? formatTokenAmount(raw, token.decimals, exact ? token.decimals : undefined) : String(raw) + ' · ' + t('marketRaw');
  return id ? value + ' ' + lendingLabel(id) : value;
};
const totals = values => values?.size ? [...values].map(([id, raw]) => amount(raw, id)).join(' / ') : '—';
const abbreviate = (label, value) => ({ ...field(label, lendingLabel(value)), address: false, copy: value });

export function lendingRow(event, state) {
  const title = t(event.kind);
  const token = marketToken(event, state.markets.get(event.market)?.params);
  const value = amount(event.raw, token, true);
  return {
    ...event, label: title + ' · ' + value, detailTitle: title,
    columns: [{ tag: 'time', value: time(event.at) }, { tag: 'span', value: title }, { tag: 'span', value }],
    fields: [
      abbreviate('lendingMarketId', event.market), abbreviate('lendingActor', event.actor),
      field('lendingAmount', value), { ...field('lendingContract', LENDING_CONTRACT), address: false, copy: LENDING_CONTRACT },
    ],
    note: t('lendingNotice'),
  };
}

function drawMarkets(document, state) {
  const markets = rankedMarkets(state);
  return renderNode(document, { ...node('div', null, markets.length ? markets.map(({ id, params, status, accrual, failed }) => {
    const fields = [
      field('lendingLoan', lendingLabel(params?.loanToken)), field('lendingCollateral', lendingLabel(params?.collateralToken)),
      field('lendingDeposits', amount(status?.totalSupplyAssets, params?.loanToken)),
      field('lendingLoans', amount(status?.totalBorrowAssets, params?.loanToken)),
      field('lendingUtilization', lendingPercent(utilization(status))),
      field('lendingLltv', lendingPercent(params && Number(params.lltv) / 1e18)),
      field('lendingApr', lendingApr(accrual?.rate)),
    ];
    return node('section', null, [
      node('h4', shortAddress(id)),
      ...(!params || !status || failed ? [node('p', t('lendingLoadingMarket'))] : []),
      node('dl', null, fields.flatMap(({ label, value }) => [node('dt', label), node('dd', value)])),
    ]);
  }) : [node('p', t('lendingNoMarkets'))]), className: 'lending-markets' });
}

function scoreFields(data) {
  return [field('lendingTotalSupply', totals(data?.supply)), field('lendingTotalBorrow', totals(data?.borrow)),
    field('lendingTotalRepay', totals(data?.repay))];
}

export function lendingHud({ state }) {
  const summary = lendingSummary(state);
  return {
    metrics: [...scoreFields(summary), field('lendingNetCollateral', totals(summary.collateral)),
      field('lendingPeak', lendingPercent(summary.peak))],
    actions: getRows(state.recent, event => lendingRow(event, state)),
    ticker: false,
    tabs: [{ label: t('lendingMarkets'), draw: document => drawMarkets(document, state) }],
  };
}

export function lendingReport(snapshot, net) {
  const data = snapshot.data;
  const metrics = [...scoreFields(data), field('lendingTop', lendingLabel(data?.top)), field('lendingPeak', lendingPercent(data?.peak))];
  return { ...bulletin(snapshot, net, () => t('lendingReport'), metrics,
    metrics.map(({ label, value }) => ({ heading: label, rows: [value] })), data?.count ?? 0, t('lendingNotice')),
    previewOnly: true };
}
