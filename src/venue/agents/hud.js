import { t } from '../../world/i18n-city.js';
import { shortAddress } from '../log-fields.js';
import { bulletin, field, getRows, percent, time } from '../market-hud.js';
import { agentInitial, agentSummary } from './rules.js';

export function agentRow({ kind, type, agentId, owner, at, ref, batch }) {
  const key = type ? 'agent' + type[0].toUpperCase() + type.slice(1) : kind;
  const event = t(key), id = agentId == null ? '—' : '#' + agentId;
  const short = owner ? shortAddress(owner) : '—';
  const label = [event, agentId == null ? null : id, batch ? t('agentBatch') : null].filter(Boolean).join(' · ');
  return { kind, at, ref, label, detailTitle: label,
    columns: [{ tag: 'time', value: time(at) }, { tag: 'span', value: event }, { tag: 'span', value: id }],
    fields: [field('agentEvent', event), field('agentId', id), field('agentOwner', short)],
  };
}

const primaryMetrics = ({ registrations, metadata, feedback }) => [
  field('agentRegistration', registrations), field('agentMetadata', metadata), field('agentFeedback', feedback),
];

export function agentHud({ state }) {
  const summary = agentSummary(state);
  return {
    metrics: [...primaryMetrics(summary), field('agentBatch', summary.batch)],
    actions: getRows(state.recent, agentRow),
  };
}

export function agentReport(snapshot, net) {
  const data = snapshot.data ?? agentSummary(agentInitial);
  const metrics = [...primaryMetrics(data), field('agentBatchShare', percent(data.batchShare))];
  return { ...bulletin(snapshot, net, () => t('agentsReport'), metrics,
    metrics.map(({ label, value }) => ({ heading: label, rows: [String(value)] })),
    data.registrations + data.metadata + data.feedback + data.validation, t('agentNotice')), previewOnly: true };
}
