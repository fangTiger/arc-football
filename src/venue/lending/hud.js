import { describeHexChip, isHexAddress, lookupAddress } from '../../ui/hex-chip.js';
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
export function lendingQuote(value, loanToken, digits = value < 10 ? 3 : 2) {
  const raw = BigInt(Math.round(value * 10 ** digits));
  return formatTokenAmount(raw, digits, digits) + ' ' + lendingLabel(loanToken);
}
const amount = (raw, id, exact = false) => {
  if (raw == null) return '—';
  const token = TOKENS[id];
  const value = token ? formatTokenAmount(raw, token.decimals, exact ? token.decimals : undefined) : String(raw) + ' · ' + t('marketRaw');
  return id ? value + ' ' + lendingLabel(id) : value;
};
const totals = values => values?.size ? [...values].map(([id, raw]) => amount(raw, id)).join(' / ') : '—';
const abbreviate = (label, value) => ({ ...field(label, lendingLabel(value)), address: false, transaction: false, copy: value });

export function lendingRow(event, state) {
  const title = t(event.kind);
  const market = state.markets.get(event.market);
  const token = marketToken(event, market?.params);
  const value = amount(event.raw, token, true);
  const quote = event.collateral && market?.price != null
    ? lendingQuote(Number(event.raw) / 10 ** TOKENS[token].decimals * market.price, market.params.loanToken)
    : null;
  return {
    ...event, reason: undefined, label: title + ' · ' + value, detailTitle: title,
    columns: [{ tag: 'time', value: time(event.at) }, { tag: 'span', value: title }, { tag: 'span', value }],
    fields: [
      // 操作地址和合约地址带“复制”与“查地址”，可直接打开体育场图谱；市场 id 不是地址，只复制。
      abbreviate('lendingMarketId', event.market), field('lendingActor', event.actor),
      field('lendingAmount', value),
      ...(quote ? [field('lendingCollateralValue', t('lendingApproximateValue', { value: quote }))] : []),
      field('lendingContract', LENDING_CONTRACT),
    ],
    note: t('lendingNotice'),
  };
}

const tokenField = (label, id) => field(label, TOKENS[id]?.symbol ?? id ?? '—');

function marketFields({ params, status, accrual }) {
  return [
    tokenField('lendingLoan', params?.loanToken), tokenField('lendingCollateral', params?.collateralToken),
    field('lendingDeposits', amount(status?.totalSupplyAssets, params?.loanToken)),
    field('lendingLoans', amount(status?.totalBorrowAssets, params?.loanToken)),
    field('lendingUtilization', lendingPercent(utilization(status))),
    field('lendingLltv', lendingPercent(params && Number(params.lltv) / 1e18)),
    field('lendingApr', lendingApr(accrual?.rate)),
  ];
}

function drawMarkets(document, state) {
  const rows = rankedMarkets(state).map(({ id, params, status, accrual, failed, price, priceBase }) => {
    const fields = marketFields({ params, status, accrual });
    const change = priceBase == null ? 0 : price / priceBase - 1;
    const quote = price == null ? node('dd', '—') : node('dd', null, [
      node('span', lendingQuote(price, params.loanToken)),
      { ...node('small', percent(change, true)), className: 'lending-price-change', title: t('lendingPriceChange') },
    ]);
    return node('section', null, [
      node('h4', null, [describeHexChip(id, { transaction: false })]),
      ...(!params || !status || failed ? [node('p', t('lendingLoadingMarket'))] : []),
      node('dl', null, [
        ...fields.flatMap(({ label, value }) => [node('dt', label), isHexAddress(value)
          ? node('dd', null, [describeHexChip(value, { lookup: true, openLookup: lookupAddress })]) : node('dd', value)]),
        node('dt', t('lendingCollateralPrice')), quote,
      ]),
    ]);
  });
  return renderNode(document, { ...node('div', null, [
    { ...node('p', t('lendingPriceNotice')), className: 'lending-price-notice' },
    ...(rows.length ? rows : [node('p', t('lendingNoMarkets'))]),
  ]), className: 'lending-markets' });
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
    describeAction(action) {
      if (action.ref) return lendingRow(action, state);
      const { marketId } = action;
      const market = state.markets.get(marketId);
      if (!market) return;
      const { price, params } = market;
      return {
        key: marketId, detailTitle: t('lendingMarkets') + ' · ' + shortAddress(marketId), footer: [],
        fields: [abbreviate('lendingMarketId', marketId), ...marketFields(market),
          field('lendingCollateralPrice', price == null ? '—' : lendingQuote(price, params.loanToken))],
        note: t('lendingPriceNotice'),
      };
    },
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
