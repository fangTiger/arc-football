import { lang, t } from '../../world/i18n-city.js';
import { node, renderNode } from '../hud/nodes.js';
import { TOKENS } from '../venue-tokens.js';
import { formatSummaryAmount } from '../amount.js';
import { shortAddress } from '../log-fields.js';
import { actionRows, amount, bulletin, copyField, field, getRows, link, percent, section, time, transaction } from '../market-hud.js';
import { summarizeKeys } from './report.js';

const types = { grind: 'keysGrind', master: 'keysMaster', recycle: 'keysRecycle' };
export const roleName = role => role === '池管理器' ? t('keysPoolManager') : role === 'v3 池子' ? t('keysV3Pool') : role;
export const spenderName = entry => entry ? roleName(entry.role) ?? shortAddress(entry.address) : '—';

export function describeApproval(row) {
  const token = TOKENS[row.token];
  const expiry = row.permit2 && row.expiration ? new Date(row.expiration * 1000) : null;
  const date = expiry && Number.isFinite(+expiry) ? expiry.toLocaleString(lang() === 'zh' ? 'zh-CN' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short',
  }) : null;
  const expires = date ? date + (+expiry <= Date.now() ? ' · ' + t('keysExpired') : '') : t('keysNoTime');
  const allowance = row.type === 'master' ? t('keysInfinite') : row.type === 'recycle' ? t('keysRevoked')
    : token ? formatSummaryAmount(Number(row.amount) / 10 ** token.decimals) : t('keysUnknownDecimals');
  const detailAllowance = row.type === 'grind' && token ? amount(row.amount, token.decimals, row.tokenLabel) : allowance;
  const spender = spenderName({ role: row.role, address: row.spender });
  const label = [time(row.at), row.tokenLabel, allowance, spender].join(' · ');
  return {
    ref: row.ref, record: row, label, detailTitle: t('marketOverview'),
    columns: [
      { tag: 'time', value: time(row.at), className: 'market-row-time' },
      { tag: 'span', value: row.tokenLabel },
      { tag: 'span', value: allowance,
        className: 'market-row-' + row.type },
      { tag: 'span', value: spender },
    ],
    fields: [
      field('venueFields', t(types[row.type])),
      copyField('keysToken', row.token, { prefix: token?.symbol }),
      copyField('keysOwner', row.owner),
      copyField('keysSpender', row.spender, { prefix: roleName(row.role) }),
    ],
    sections: [
      section('marketAmounts', [field('keysAmount', detailAllowance)]),
      section('marketChain', [
        ...(row.permit2 ? [field('keysExpires', expires)] : []),
        transaction(row.ref.tx),
        { label: t('keysExplorer'), content: net => [link(t('keysToken'), new URL('/address/' + row.token, net.tx).href)] },
      ]),
    ],
    note: t('keysGuide'),
  };
}

function ranking(state, runtime, document, select) {
  const root = document.createElement('section');
  const paint = () => {
    const chosen = state.topSpenders.find(item => item.address === runtime.spender);
    const title = renderNode(document, node('h3', chosen ? spenderName(chosen) : t('keysRanking')));
    if (chosen) {
      const rows = getRows(state.recent.filter(row => row.spender === chosen.address), describeApproval);
      root.replaceChildren(title, renderNode(document, { ...node('button', t('marketBack')),
        onClick: () => { runtime.spender = null; paint(); } }),
      renderNode(document, node('p', t('keysCount') + ' · ' + chosen.count)), actionRows(document, rows, select));
      return;
    }
    const rows = state.topSpenders.map(entry => node('li', null, [{
      ...node('button', spenderName(entry) + ' · ' + entry.count), onClick: () => { runtime.spender = entry.address; paint(); },
    }]));
    root.replaceChildren(title, renderNode(document, rows.length ? { ...node('ol', null, rows), className: 'market-list' } : node('p', t('venueEmpty'))));
  };
  paint();
  return root;
}

export function keysHud({ state, period }, runtime) {
  const score = summarizeKeys(state, period);
  const rows = getRows(state.recent, describeApproval);
  return {
    metrics: [
      field('keysCount', score.made + score.recycled), field('keysUnlimited', percent(score.unlimitedRatio)),
      field('keysRecycled', score.recycled), field('keysTop', spenderName(score.topSpender)),
    ],
    actions: rows,
    ticker: rows.slice(0, 8).map(row => row.label),
    describeAction(action) {
      const row = action.record ?? action;
      return row.spender ? describeApproval(row) : action;
    },
    tabs: [{ label: t('keysRanking'), draw: (document, select) => ranking(state, runtime, document, select) }],
  };
}

export function keysReport(snapshot, net) {
  const score = snapshot.data;
  return bulletin(snapshot, net, t('keysReport'), [
    field('keysMade', score?.made ?? 0), field('keysUnlimited', percent(score?.unlimitedRatio ?? 0)),
    field('keysRecycled', score?.recycled ?? 0), field('keysRecycleRatio', percent(score?.recycledRatio ?? 0)),
  ], [
    { heading: t('keysTop'), rows: score?.topSpender ? [spenderName(score.topSpender), shortAddress(score.topSpender.address),
      t('keysCount') + ' · ' + score.topSpender.count] : ['—'] },
    { heading: t('keysInfinite'), rows: [percent(score?.unlimitedRatio ?? 0), t('keysExplorer')] },
    { heading: t('keysRecycle'), rows: [percent(score?.recycledRatio ?? 0), t('keysMade') + ' · ' + (score?.made ?? 0)] },
  ], (score?.made ?? 0) + (score?.recycled ?? 0), t('rpDisclaimer'));
}
