import { t } from '../../world/i18n-city.js';
import { bulletin, copyField, field, getRows, percent, time, transaction } from '../market-hud.js';
import { agentInitial, agentSummary } from './rules.js';

export function agentRow(record, runtime) {
  const { kind, type, agentId, owner, updatedBy, clientAddress, validatorAddress, registry, at, ref, batch } = record;
  const key = type ? 'agent' + type[0].toUpperCase() + type.slice(1) : kind;
  const event = t(key), id = agentId == null ? '—' : '#' + agentId;
  const tx = ref?.tx;
  const sender = runtime?.senders.get(tx);
  const label = [event, agentId == null ? null : id, batch ? t('agentBatch') : null].filter(Boolean).join(' · ');
  return { kind, at, ref, record, label, detailTitle: label,
    columns: [{ tag: 'time', value: time(at) }, { tag: 'span', value: event }, { tag: 'span', value: id }],
    fields: [
      field('agentEvent', event), field('agentId', id),
      sender ? copyField('agentSender', sender)
        : field('agentSender', runtime?.senderLoading(tx) ? t('agentLookingUp') : '—'),
      ...(owner ? [copyField('agentOwner', owner)] : []),
      ...(updatedBy ? [copyField('agentUpdatedBy', updatedBy)] : []),
      ...(clientAddress ? [copyField('agentClient', clientAddress)] : []),
      ...(validatorAddress ? [copyField('agentValidator', validatorAddress)] : []),
      ...(registry ? [copyField('agentRegistry', registry)] : [field('agentRegistry', '—')]),
      ...(tx ? [transaction(tx)] : []),
    ],
    footer: [],
  };
}

const primaryMetrics = ({ registrations, metadata, feedback }) => [
  field('agentRegistration', registrations), field('agentMetadata', metadata), field('agentFeedback', feedback),
];

export function agentHud({ state }, { senderReader } = {}) {
  const summary = agentSummary(state);
  const describeAction = event => agentRow(event.record ?? event, senderReader);
  return {
    metrics: [...primaryMetrics(summary), field('agentBatch', summary.batch)],
    actions: getRows(state.recent, describeAction),
    describeAction,
    onSelect: event => senderReader?.sender(event.ref?.tx),
  };
}

export function agentReport(snapshot, net) {
  const data = snapshot.data ?? agentSummary(agentInitial);
  const metrics = [...primaryMetrics(data), field('agentBatchShare', percent(data.batchShare))];
  return { ...bulletin(snapshot, net, () => t('agentsReport'), metrics,
    metrics.map(({ label, value }) => ({ heading: label, rows: [String(value)] })),
    data.registrations + data.metadata + data.feedback + data.validation, t('agentNotice')), previewOnly: true };
}
