import { t } from '../../world/i18n-city.js';
import { bulletin, field, percent, time } from '../market-hud.js';
import { node, renderNode } from '../hud/nodes.js';
import { proposerLabel } from './rules.js';
import { describeHexChip, lookupAddress } from '../../ui/hex-chip.js';

export const intervalText = value => value == null ? '—' : value.toFixed(2) + ' s';

export function blockRow(selection) {
  const block = selection.record ?? selection;
  const proposer = proposerLabel(block.proposer);
  return {
    key: String(block.height), record: block, block: block.height, label: '#' + block.height + ' · ' + proposer,
    detailTitle: '#' + block.height, footer: [],
    columns: [{ tag: 'time', value: time(block.at) }, { tag: 'span', value: '#' + block.height }, { tag: 'span', value: proposer }],
    fields: [field('councilAddress', block.proposer), field('councilTime', time(block.at)),
      field('councilTransactions', block.transactions), field('councilInterval', intervalText(block.interval)),
      field('councilGasUsed', block.gasUsed.toLocaleString())],
  };
}

function seatTable(document, rows) {
  const fields = ['councilAddress', 'councilCount', 'councilShare'];
  const table = node('table', null, [
    node('thead', null, [node('tr', null, fields.map(key => node('th', t(key))))]),
    node('tbody', null, rows.map(({ proposer, count, share }) => node('tr', null, [
      node('td', null, [proposer ? describeHexChip(proposer, { lookup: true, openLookup: lookupAddress }) : node('span', '—')]), node('td', count), node('td', percent(share)),
    ]))),
  ]);
  return renderNode(document, { ...table, className: 'council-seats' });
}

const metrics = score => [
  field('councilObserved', score.observed), field('councilProposers', score.proposers),
  field('councilAverage', intervalText(score.average)), field('councilLongest', score.longest),
  field('councilUnobserved', score.unobserved),
];

export function councilHud(state, source, period, report, open) {
  const score = state.summary();
  return {
    quietPeriod: period,
    metrics: metrics(score),
    actions: state.recent.filter(block => block.at >= period.start).map(blockRow),
    previousActions: state.recent.filter(block => block.at < period.start).map(blockRow),
    describeAction: blockRow,
    feedTitle: t('councilFeed'), ticker: false, preserveDrawerScroll: true,
    feedNotice: source.error ? t('councilRetry') : ['idle', 'loading', undefined].includes(source.backfill.status)
      ? t('councilLoading') : undefined,
    tabs: [{ label: t('councilSeats'), draw: document => seatTable(document, score.rows) }],
    countdown: {
      label: t('councilRemaining'),
      read() {
        const seconds = Math.max(0, Math.ceil((period.end - Date.now()) / 1000));
        return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      },
    },
    shiftReport: report && { label: t('councilReport'), open },
  };
}

export function councilReport(snapshot, net) {
  const score = snapshot.data;
  const columns = [
    { heading: t('councilMost'), rows: score.most.length ? score.most : ['—'] },
    { heading: t('councilLeast'), rows: score.least.length ? score.least : ['—'] },
  ];
  return { ...bulletin(snapshot, net, () => t('councilReport'), metrics(score), columns,
    score.observed, t('councilNotice')), previewOnly: true };
}
