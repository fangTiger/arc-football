import { t } from '../../world/i18n-city.js';
import { elapsedMinutes } from '../hud/quiet.js';
import { copyField, field, getRows, percent, time } from '../market-hud.js';
import { tokenLabel } from './names.js';
import { launchpadSummary } from './rules.js';

export const PAGE_SIZE = 4;

function describe(event, runtime, score, handoffField) {
  const { name, symbol } = tokenLabel(runtime.names, event.address);
  const metadata = runtime.names.get(event.address);
  const feedSymbol = metadata?.name ? metadata.symbol ?? '—' : '—';
  const at = time(event.at);
  const handoffs = score.counts.get(event.address) ?? 0;
  const sender = runtime.senders.get(event.ref.tx);
  return {
    ...event, label: name, detailTitle: name,
    columns: [{ tag: 'time', value: at }, { tag: 'span', value: name }, { tag: 'span', value: feedSymbol }],
    reason: t('launchpadEvidence'), evidence: [event.evidence],
    fields: [
      { ...field('launchpadName', name), address: false, transaction: false },
      { ...field('launchpadSymbol', symbol), address: false, transaction: false },
      copyField('launchpadAddress', event.address),
      field('launchpadTime', event.timeEstimated ? t('launchpadEstimated', { time: at }) : at),
      sender ? copyField('launchpadCreator', sender)
        : field('launchpadCreator', runtime.senderLoading(event.ref.tx) ? t('launchpadLookingUp') : '—'),
      handoffField('launchpadHandoffs', handoffs),
    ],
  };
}

function drawBoard(document, select, score, runtime, describeAction) {
  const root = document.createElement('section');
  root.className = 'launchpad-board';
  const total = Math.max(1, Math.ceil(score.ranked.length / PAGE_SIZE));
  const page = Math.min(runtime.page, total - 1);
  const list = document.createElement('ol');
  for (const event of score.ranked.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)) {
    const item = document.createElement('li'), button = document.createElement('button');
    const { name, symbol } = tokenLabel(runtime.names, event.address);
    button.type = 'button';
    button.textContent = name + ' · ' + symbol;
    const count = document.createElement('span');
    count.textContent = String(event.handoffs);
    count.setAttribute('aria-label', t('launchpadHandoffs') + ' ' + event.handoffs);
    button.append(count);
    button.addEventListener('click', () => select(describeAction(event)));
    item.append(button);
    list.append(item);
  }
  const pages = document.createElement('div');
  pages.className = 'launchpad-pages';
  const position = document.createElement('span');
  position.textContent = (page + 1) + ' / ' + total;
  function step(delta, label, text) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', t(label));
    button.textContent = text;
    button.disabled = page + delta < 0 || page + delta >= total;
    button.addEventListener('click', () => runtime.setPage(page + delta));
    return button;
  }
  pages.append(step(-1, 'launchpadPrevious', '‹'), position, step(1, 'launchpadNext', '›'));
  root.append(list, pages);
  return root;
}

export function launchpadHud({ state, backfill }, runtime) {
  const now = Date.now(), stats = runtime.transferStats?.();
  const score = launchpadSummary(state, now, stats?.coverSince);
  const pending = !stats || stats.pending || !score.today && backfill?.stage !== 'complete';
  function transferField(key, value) {
    return {
      label: t(key),
      value: pending ? t('launchpadTransferPending') : value,
    };
  }
  const coverage = backfill?.stage === 'reading' ? t('launchpadReading') : undefined;
  const describeAction = event => describe(event, runtime, score, transferField);
  const last = Number.isFinite(score.lastLaunch);
  return {
    metrics: [
      field('launchpadToday', score.today), field('launchpadHour', score.hour), transferField('launchpadActive', score.active),
      transferField('launchpadRate', percent(score.rate)),
      transferField('launchpadTop', score.top ? tokenLabel(runtime.names, score.top.address).name : '—'),
      ...(last ? [{ label: t('launchpadLast', { n: elapsedMinutes(now, score.lastLaunch) }), value: '' }] : []),
    ],
    coverage, quiet: last ? '' : undefined,
    actions: getRows(state.recent.slice(-40), describeAction), feedTab: t('launchpadFeed'), feedTitle: t('launchpadFeed'),
    tabs: [{ label: t('launchpadBoard'), draw: (document, select) => drawBoard(document, select, score, runtime, describeAction) }],
    ticker: false, preserveDrawerScroll: true,
    describeAction,
    onSelect: event => runtime.sender(event.ref.tx),
  };
}
