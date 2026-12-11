import { ZERO } from '../../config.js';
import { t } from '../../world/i18n-city.js';
import { formatSummaryAmount, formatTokenAmount } from '../amount.js';
import { shortAddress } from '../log-fields.js';
import { bulletin, copyField, field, getRows, percent, section, time, transaction } from '../market-hud.js';
import { CIRBTC_DECIMALS, formatGoldPrice, goldSummary } from './rules.js';

const labels = { mint: 'goldMint', burn: 'goldBurn', transfer: 'goldTransfer' };
const directions = { buy: 'goldBuy', sell: 'goldSell', flat: 'bazaarFlat' };
const price = value => value == null ? '—' : '1 cirBTC ≈ ' + formatGoldPrice(value) + ' USDC';

function amount(value) {
  return formatSummaryAmount(Number(value) / 10 ** CIRBTC_DECIMALS) + ' cirBTC';
}

export function goldRow(action) {
  if (action.type === 'price') {
    const direction = t(directions[action.direction] ?? directions.flat);
    const quantity = formatTokenAmount(action.amount, CIRBTC_DECIMALS, CIRBTC_DECIMALS);
    const value = quantity.replace(/\.?0+$/, '') + ' cirBTC';
    const tradePrice = formatGoldPrice(action.price) + ' USDC';
    return {
      ...action, reason: undefined, detailTitle: t('marketOverview'), label: direction + ' · ' + value, tooltip: tradePrice,
      columns: [
        { value: direction, className: 'market-row-' + action.direction }, { value },
        { tag: 'time', value: time(action.at), className: 'market-row-time' },
      ],
      fields: [field('goldDirection', direction), field('goldQuantity', quantity + ' cirBTC'), field('goldPrice', tradePrice)],
      sections: [section('marketChain', [copyField('goldPool', action.pool), transaction(action.ref.tx)])],
    };
  }
  const label = t(labels[action.type]);
  const value = amount(action.amount);
  return {
    ...action, reason: undefined, detailTitle: t('marketOverview'), label: label + ' · ' + value,
    columns: [{ value: label }, { value }, { value: time(action.at) }],
    fields: [field('goldType', label), field('marketAmounts', formatTokenAmount(action.amount, CIRBTC_DECIMALS, CIRBTC_DECIMALS) + ' cirBTC')],
    sections: [section('marketChain', [
      ...(action.from === ZERO ? [] : [copyField('goldFrom', action.from)]),
      ...(action.to === ZERO ? [] : [copyField('goldTo', action.to)]),
      transaction(action.ref.tx),
    ])],
  };
}

export function goldHud({ state }) {
  const score = goldSummary(state);
  const rows = getRows(state.recent, goldRow);
  return {
    metrics: [field('goldPrice', price(score.price)), field('goldChange', score.change == null ? '—' : percent(score.change, true)),
      field('goldTrade', score.trades), field('goldMint', score.mints), field('goldBurn', score.burns), field('goldTransfer', score.transfers)],
    actions: rows, describeAction: goldRow, ticker: rows.slice(0, 6).map(row => [row.label, row.tooltip].filter(Boolean).join(' · ')),
  };
}

export function goldReport(snapshot, net) {
  const data = snapshot.data;
  const ohlc = ['goldOpen', 'goldHigh', 'goldLow', 'goldClose'];
  return bulletin(snapshot, net, t('goldReport'), [
    field('goldMint', data.mints + ' · ' + amount(data.minted)), field('goldBurn', data.burns + ' · ' + amount(data.burned)),
    field('goldTransfer', data.transfers),
  ], [
    { heading: t('goldOHLC'), rows: [data.open, data.high, data.low, data.close].map((value, i) => t(ohlc[i]) + '   ' + price(value)) },
    { heading: t('goldTop'), rows: data.top.map(row => shortAddress(row.from) + ' → ' + shortAddress(row.to) + '   ' + amount(row.amount)) },
  ], data.count, t('rpDisclaimer') + ' · ' + t('goldAdvice'));
}
