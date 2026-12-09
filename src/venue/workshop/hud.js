import { lang, t } from '../../world/i18n-city.js';
import { elapsedMinutes } from '../hud/quiet.js';
import { shortAddress } from '../log-fields.js';
import { bulletin, field, getRows, time } from '../market-hud.js';
import { workshopInitial, workshopSummary } from './rules.js';

const eventMetrics = data => [
  field('workshopUpgrade', data.upgrades), field('workshopEstablish', data.establishments), field('workshopHandover', data.handovers),
];

function row(event, runtime) {
  const kind = t(event.kind);
  const label = event.contracts.length > 1
    ? t('workshopLaunchCount', { n: event.contracts.length }) : kind;
  const verifiedName = runtime.names.get(event.address);
  return {
    ...event, label, detailTitle: label,
    columns: [{ tag: 'time', value: time(event.at) }, { tag: 'span', value: label },
      { tag: 'span', value: shortAddress(event.address) }],
    reason: kind, note: t('workshopNotice'), evidence: event.contracts.map(item => item.evidence),
    fields: [
      field('workshopEvent', kind), field('workshopTime', time(event.at)),
      field('workshopAddress', event.address),
      { ...field('workshopName', verifiedName ?? t(verifiedName === null ? 'workshopUnverified' : 'workshopLookup')),
        transaction: false },
      ...event.contracts.slice(1).map(item => field('workshopAddress', item.address)),
      ...(event.implementation ? [field('workshopImplementation', event.implementation)] : []),
      ...(event.owner ? [field('workshopPreviousOwner', event.previousOwner), field('workshopOwner', event.owner)] : []),
    ],
  };
}

export function workshopHud({ state, backfill }, runtime) {
  const now = Date.now();
  const score = workshopSummary(state, now);
  const since = backfill?.since == null ? undefined : new Date(Math.max(backfill.since, backfill.midnight)).toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : 'en-GB', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  return {
    metrics: [
      field('workshopTodayLaunches', score.launches), field('workshopTodayContracts', score.contracts),
      ...eventMetrics(score), field('workshopHour', score.lastHour),
      ...(Number.isFinite(state.lastLaunch) && now - state.lastEvent > 600_000
        ? [{ label: t('workshopLast', { n: elapsedMinutes(now, state.lastLaunch) }), value: '' }] : []),
    ],
    coverage: since && t(backfill.stage === 'reading' ? 'workshopReading'
      : backfill.stage === 'complete' ? 'workshopSince' : 'workshopSinceEstimate', { time: since }),
    feedEmpty: backfill?.stage === 'reading' || backfill?.stage === 'partial'
      ? t(since ? 'workshopEmptyCoverage' : 'workshopEmptyUnknown') : undefined,
    actions: getRows(state.recent, event => row(event, runtime)),
    ticker: false, preserveDrawerScroll: true,
    feedNotice: [t('workshopNotice'), (backfill?.stage === 'partial' && backfill?.status !== 'error') && t('workshopPartial')]
      .filter(Boolean).join(' '),
    describeAction: event => row(event, runtime),
    onSelect: event => runtime.lookup?.(event.address),
  };
}

export function workshopReport(snapshot, net) {
  const data = snapshot.data ?? workshopSummary(workshopInitial, snapshot.end);
  const metrics = [field('workshopReportLaunches', data.launches), field('workshopReportContracts', data.contracts), ...eventMetrics(data)];
  return { ...bulletin(snapshot, net, () => t('workshopReport'), metrics,
    metrics.map(({ label, value }) => ({ heading: label, rows: [String(value)] })),
    data.launches + data.upgrades + data.establishments + data.handovers, t('workshopNotice')), previewOnly: true };
}
