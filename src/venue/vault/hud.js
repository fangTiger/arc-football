import { USDC } from '../../config.js';
import { fmtInt } from '../../ui/format.js';
import { copyField as marketCopyField } from '../market-hud.js';
import { t } from '../../world/i18n-city.js';
import { formatAmountDetail } from '../amount.js';
import { cameraFollow } from '../camera-follow.js';
import { node, renderNode } from '../hud/nodes.js';
import { batchPrefix, dayNumber, domainName, drawSankey, money, short } from './report.js';
import { pairVault, summarizeVault, vaultRows } from './rules.js';

const keys = { deposit: 'vaultDeposit', withdraw: 'vaultWithdraw', batch: 'vaultBatch', credit: 'vaultCredit' };
const clock = at => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const field = (key, value) => ({ label: t(key), value });
const link = (text, href) => ({ ...node('a', text), href, external: true });
const domain = row => row.destinationDomain ?? row.sourceDomain;

function copyValue(value, text, href) {
  return { ...node('span', null, [
    { ...(href ? link(text, href) : node('code', text)), className: 'vault-code' },
    { ...node('button', t('copy')), className: 'vault-copy', async onClick({ currentTarget }) {
      try { await navigator.clipboard.writeText(value); currentTarget.textContent = t('copied'); }
      catch { currentTarget.textContent = t('copyFail'); }
    } },
  ]), className: 'vault-copy-field' };
}

function copyField(key, value, prefix) {
  if (/^0x[0-9a-f]{40}$/i.test(value)) return marketCopyField(key, value, { prefix });
  return { label: t(key), content: () => [copyValue(value, prefix ? prefix + ' · ' + short(value) : short(value))] };
}

function amountLabel(row) {
  if (row.type === 'batch') return '#' + batchPrefix(row.batchHash);
  return row.usdc ? money(row.value) : row.value.toString();
}

function describe(row, supplyRef) {
  const steps = [field('vaultType', t(keys[row.type]))];
  if (row.depositor) steps.push(copyField('vaultDepositor', row.depositor));
  if (row.sender && row.sender !== row.depositor) steps.push(copyField('vaultSender', row.sender));
  if (row.recipient || row.destinationRecipient) steps.push(copyField('vaultRecipient', row.recipient ?? row.destinationRecipient.address));
  if (domain(row) != null) steps.push(field(row.type === 'credit' ? 'vaultSource' : 'vaultDestination', domainName(domain(row))));
  if (row.batchHash) {
    steps.push(copyField('vaultHash', row.batchHash, '#' + batchPrefix(row.batchHash)),
      copyField('vaultRawTopic', row.topic2), { label: '', value: t('vaultUnverified') });
  }
  const amounts = [
    ...(row.token ? [copyField('vaultToken', row.token, row.usdc || row.token === USDC ? 'USDC' : null)] : []),
    ...(row.value != null ? [{ label: t(keys[row.type]), value: row.usdc ? formatAmountDetail(null, row.value) + ' USDC' : row.value.toString() }] : []),
    ...(row.fee != null ? [field('vaultFee', row.usdc ? formatAmountDetail(null, row.fee) + ' USDC' : row.fee.toString())] : []),
  ];
  const { tx, logIndex } = row.ref;
  const result = [
    { label: t('venueTransaction'), content: net => [copyValue(tx, short(tx) + ' · #' + logIndex, net?.tx && net.tx + tx)] },
    { label: t('block'), content: net => [net?.tx ? link('#' + fmtInt(row.block), new URL('/block/' + row.block, net.tx).href) : node('span', fmtInt(row.block))] },
    ...(row.usdc && ['credit', 'withdraw'].includes(row.type) ? [field('vaultPairs', t(supplyRef ? 'vaultPaired' : 'vaultUnpaired'))] : []),
    { label: 'Gateway', content: () => [link(t('vaultDocs'), 'https://developers.circle.com/gateway')] },
  ];
  return {
    ...row, reason: undefined, detailTitle: t('vaultSteps'), fields: steps,
    sections: [{ title: t('vaultAmounts'), fields: amounts }, { title: t('vaultResult'), fields: result }],
    note: t('vaultNote'),
    columns: [
      { tag: 'time', value: clock(row.at), className: 'vault-time' },
      { tag: 'span', value: [t(keys[row.type]), domain(row) == null ? null : domainName(domain(row))].filter(Boolean).join(' · ') },
      { tag: 'strong', value: amountLabel(row), className: 'vault-' + row.type },
    ],
  };
}

function flowTab(document, score) {
  const panel = document.createElement('section');
  const canvas = document.createElement('canvas');
  canvas.className = 'vault-flow';
  canvas.width = 1120;
  canvas.height = 760;
  canvas.setAttribute('role', 'img');
  const directions = [score.sources, score.destinations].map(map => [...map]
    .map(([domain, raw]) => domainName(domain) + ' ' + money(raw)).join(', ')).join(' → ');
  canvas.setAttribute('aria-label', t('vaultFlow') + ' · ' + directions);
  drawSankey(canvas.getContext('2d'), { x: 0, y: 0, width: 1120, height: 760 }, score.sources, score.destinations, { compact: true });
  panel.append(canvas);
  return panel;
}

function pairTab(document, pairs, net, select) {
  if (!pairs.length) return renderNode(document, node('p', t('venueEmpty')));
  const table = renderNode(document, { ...node('table', null, [
    node('thead', null, [node('tr', null, [t('cityPlace_vault'), t('cityPlace_mint'), t('vaultResult')].map(label => node('th', label)))]),
    node('tbody', null, pairs.slice().reverse().map(({ row, supplyRef }) => node('tr', null, [
      node('td', null, [{ ...node('button', t(keys[row.type]) + ' · ' + amountLabel(row)), onClick: () => select(describe(row, supplyRef)) }]),
      node('td', null, supplyRef ? [
        node('span', t(row.type === 'credit' ? 'vaultMint' : 'vaultBurn') + ' · #' + supplyRef.logIndex),
        net?.tx ? link(short(supplyRef.tx), net.tx + supplyRef.tx) : node('span', short(supplyRef.tx)),
      ] : [node('span', '—')]),
      { ...node('td', t(supplyRef ? 'vaultPaired' : 'vaultUnpaired')), className: supplyRef ? 'vault-credit' : 'vault-withdraw' },
    ]))),
  ]), className: 'vault-pairs' });
  return table;
}

export function vaultHud({ state, period, backfill }, runtime, net) {
  const score = summarizeVault(state, period);
  const ledger = vaultRows(state);
  const visible = ledger.slice(-48).reverse();
  const pairs = pairVault(state, ledger);
  const links = new Map(pairs.map(({ row, supplyRef }) => [row.ref.tx + ':' + row.ref.logIndex, supplyRef]));
  const decorate = row => describe(row, links.get(row.ref.tx + ':' + row.ref.logIndex));
  const metrics = [
    field('vaultIn', money(score.depositRaw)), field('vaultOut', money(score.withdrawRaw)),
    field('vaultNet', money(score.netRaw)), field('vaultHot', domainName(score.hottest)), field('vaultBatches', score.batches),
  ];
  return {
    title: t('venuePeriodTitle', { place: t('cityPlace_vault'), n: dayNumber(period.start) }),
    metrics,
    countdown: { label: t('vaultLeft'), read: () => {
      const seconds = Math.max(0, Math.ceil((period.end - Date.now()) / 1000));
      return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    } },
    feedTitle: t('vaultFeed'),
    feedNotice: backfill.status === 'loading' ? t('vaultLoading') : backfill.status === 'error' ? t('vaultBackfillError')
      : backfill.truncated ? t('vaultLimited') : !ledger.length && backfill.emptyReason === 'noLogs' ? t('vaultNoRecent') : undefined,
    actions: visible.map(decorate),
    ticker: visible.slice(0, 7).map(row =>
      [t(keys[row.type]), amountLabel(row), domain(row) == null ? null : domainName(domain(row))].filter(Boolean).join(' · ')),
    describeAction: decorate,
    follow: cameraFollow,
    tabs: [
      { label: t('vaultFlow'), draw: document => flowTab(document, score) },
      { label: t('vaultPairs'), draw: (document, select) => pairTab(document, pairs, net, select) },
    ],
    shiftReport: runtime.report && { label: t('vaultRollover'), open: runtime.report },
  };
}
