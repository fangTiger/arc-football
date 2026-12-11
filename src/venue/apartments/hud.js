import { cameraFollow } from '../camera-follow.js';
import { ZERO } from '../../config.js';
import { t } from '../../world/i18n-city.js';
import { formatAmount, formatTokenAmount } from '../amount.js';
import { copyField, field, getRows, percent, section, time, transaction, bulletin } from '../market-hud.js';
import { shortAddress } from '../log-fields.js';
import { apartmentSummary } from './rules.js';

export function apartmentRow(action) {
  const deployed = action.type === 'deploy';
  const result = t(deployed ? 'aptMove' : action.success ? 'aptSuccess' : 'aptFailed');
  const paymaster = action.paymaster === ZERO
    ? (deployed ? [] : [field('aptPaymaster', t('aptOwn'))]) : [copyField('aptPaymaster', action.paymaster)];
  return {
    ...action, reason: undefined, detailTitle: t('marketOverview'), label: result + ' · ' + shortAddress(action.sender),
    columns: [{ value: result, className: deployed ? '' : action.success ? 'apt-success' : 'apt-failed' },
      { value: shortAddress(action.sender) }, { value: time(action.at) }],
    fields: [field('aptResult', result), copyField('aptAccount', action.sender), field('aptWindow', t('aptLocation', action)), ...paymaster],
    sections: [
      ...(deployed ? [] : [section('marketAmounts', [
        field('aptGasCost', formatTokenAmount(action.gasCost, 18, 18) + ' USDC'), field('aptGasUsed', formatAmount(Number(action.gasUsed))),
        field('aptNonce', String(action.nonce)),
      ])]),
      section('marketChain', [copyField('aptUserOp', action.userOpHash), transaction(action.ref.tx),
        ...(deployed ? [copyField('aptFactory', action.factory)] : [])]),
    ],
  };
}

export function apartmentHud({ state }) {
  const score = apartmentSummary(state), rows = getRows(state.recent, apartmentRow);
  return {
    metrics: [field('aptOperations', score.operations), field('aptActive', score.active), field('aptNew', score.newResidents),
      field('aptSponsored', score.operations ? percent(score.sponsoredRate) : '— · ' + t('venueNoSamples')), field('aptFailure', score.operations ? percent(score.failureRate) : '— · ' + t('venueNoSamples'))],
    actions: rows, describeAction: apartmentRow, ticker: rows.slice(0, 6).map(row => row.label),
    follow: { ...cameraFollow, label: t('aptFollow') },
  };
}

export function apartmentReport(snapshot, net) {
  const data = snapshot.data;
  const noSamples = '— · ' + t('venueNoSamples');
  const rate = (label, value) => ({ ...field(label, data.operations ? percent(value) : noSamples), emptyValue: noSamples });
  return bulletin(snapshot, net, t('apartmentsReport'), [
    field('aptActive', data.active), field('aptNew', data.newResidents), rate('aptSponsored', data.sponsoredRate),
    rate('aptFailure', data.failureRate),
  ], [
    { heading: t('aptResidents'), rows: [t('aptActive') + '   ' + data.active, t('aptNew') + '   ' + data.newResidents] },
    { heading: t('aptPerformance'), rows: [t('aptOperations') + '   ' + data.operations, t('aptEntryEvents') + '   ' + data.before] },
  ], data.count + data.before, t('rpDisclaimer'));
}
