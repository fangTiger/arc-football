import { t } from '../../world/i18n-city.js';
import { USDC } from '../../config.js';
import { formatTokenAmount } from '../amount.js';
import { node, renderNode } from '../hud/nodes.js';
import { shortAddress } from '../log-fields.js';
import { copyField, field, getRows, section, time, transaction } from '../market-hud.js';
import { TOKENS } from '../venue-tokens.js';
import { dockDetails, dockNet, dockSummary, rankDockPools } from './rules.js';

export const signedBoxes = net => net > 0 ? '+' + net : String(net).replace('-', '−');
const tokenName = token => TOKENS[token]?.symbol ?? shortAddress(token);
export const dockPairName = ({ pair, pool }) => pair ? [pair.token0, pair.token1].map(tokenName).join(' / ') : shortAddress(pool);
export const dockLegendLabels = () => [t('dockLegendAdd'), t('dockLegendRemove'), t('dockLegendDetail')];

function amounts({ pair, amount0, amount1 }, compact) {
  if (!pair || amount0 == null || amount1 == null) return '—';
  return [amount0, amount1].map((raw, i) => {
    const token = i ? pair.token1 : pair.token0;
    const decimals = pair.nativeUsdc && token === USDC ? 18 : TOKENS[token]?.decimals;
    const value = raw < 0n ? -raw : raw;
    return decimals == null ? tokenName(token) + ' · ' + (compact ? '—' : t('dockUnknownDecimals'))
      : formatTokenAmount(value, decimals, compact ? Math.min(3, decimals) : decimals) + ' ' + tokenName(token);
  }).join(' / ');
}

export function dockRow(event) {
  const label = t(event.type === 'add' ? 'dockAdd' : 'dockRemove');
  const pair = dockPairName(event), version = event.version.toUpperCase(), at = time(event.at);
  const tooltip = amounts(event, false);
  return {
    ...event, reason: undefined, label: [label, pair, version].join(' · '), detailTitle: label, tooltip,
    columns: [
      { tag: 'time', value: at, className: 'market-row-time' },
      { value: t(event.type === 'add' ? 'dockAdded' : 'dockRemoved'), className: 'dock-' + event.type },
      { value: pair, className: 'dock-pair' }, { value: version, className: 'dock-version' },
      { value: amounts(event, true), className: 'dock-amount' },
    ],
    fields: [field('dockPair', pair), field('dockVersion', version), field('dockDirection', label), field('marketAmounts', tooltip)],
    sections: [section('marketChain', [
      copyField('dockPool', event.pool), copyField('dockOwner', event.owner ?? event.sender), transaction(event.ref.tx),
    ])],
    note: t('dockNotice'),
  };
}

function drawYard(document, state, select) {
  const header = { ...node('div', null, ['dockPair', 'dockAdded', 'dockRemoved', 'dockNet'].map(key => node('span', t(key)))), className: 'dock-yard-row dock-yard-header' };
  const rows = rankDockPools(state.pools.values()).map(pool => ({
    ...node('button', null, [
      { ...node('span', dockPairName(pool.latest)), className: 'dock-pair' },
      node('span', pool.add), node('span', pool.remove),
      { ...node('span', signedBoxes(dockNet(pool))), className: dockNet(pool) < 0 ? 'dock-remove' : 'dock-add' },
    ]),
    className: 'dock-yard-row', onClick: () => select(dockRow(pool.latest)),
  }));
  return renderNode(document, node('section', null, [
    { ...node('p', t('dockNotice')), className: 'venue-feed-notice' },
    ...(rows.length ? [header, ...rows] : [node('p', t('venueEmpty'))]),
  ]));
}

export function dockHud({ state }) {
  const { add, remove, net, busiest } = dockSummary(state);
  const rows = getRows(state.recent, dockRow);
  const [addLabel, removeLabel, detailLabel] = dockLegendLabels();
  return {
    metrics: [field('dockAdd', add), field('dockRemove', remove), field('dockNet', signedBoxes(net)),
      field('dockBusiest', busiest ? dockPairName(state.pools.get(busiest).latest) : '—')],
    actions: rows, ticker: rows.slice(0, 6).map(row => row.label),
    legend: { ...node('p', null, [
      { ...node('span', addLabel + ' · '), className: 'dock-legend-add' },
      { ...node('span', removeLabel + ' · '), className: 'dock-legend-remove' },
      node('span', detailLabel),
    ]), className: 'dock-legend' },
    feedNotice: t('dockNotice'),
    describeAction(action) {
      return action.version ? dockRow(dockDetails(state, action)) : action;
    },
    tabs: [{ label: t('dockYard'), draw: (document, select) => drawYard(document, state, select) }],
  };
}
