import { t } from '../../world/i18n-city.js';
import { fmtInt } from '../../ui/format.js';
import { isTxHash } from '../rules.js';
import { node } from './nodes.js';
import { describeHexChip, describeHexText, isHexAddress, shortHex } from '../../ui/hex-chip.js';
import { createLazyTxAnatomy as createTxAnatomy } from './tx-anatomy-lazy.js';

function display(value) {
  if (value == null) return '—';
  if (typeof value !== 'object') return String(value);
  return JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) : v, 2);
}

function details(title, content) {
  return node('section', null, [describeHexText('h3', title), content]);
}

export function describeDetailCard(action, { net, search = globalThis.location?.search, close, select, goToPlace, anatomy, openLookup } = {}) {
  const list = fields => node('dl', null, (fields ?? []).flatMap(({ label, value, address, content, copy, transaction }) => {
    const title = describeHexText('dt', label);
    if (['From', 'To', '付款方', '收款方'].includes(label)) title.attrs = { 'data-gift-address': '' };
    const custom = content?.(net);
    if (custom) return [title, node('dd', null, custom)];
    const full = display(value);
    const copied = isHexAddress(address) ? address : copy ?? (shortHex(full) !== full ? full : null);
    if (typeof copied !== 'string' || !copied) return [title, node('dd', null, [describeHexText('span', full)])];
    const lookup = address !== false && isHexAddress(copied);
    const chip = describeHexChip(copied, { net, transaction, lookup, openLookup, search });
    const offset = full.indexOf(copied);
    let parts = [chip];
    if (offset >= 0) {
      const before = full.slice(0, offset), after = full.slice(offset + copied.length);
      if (before) parts.unshift(describeHexText('span', before));
      if (after) parts.push(describeHexText('span', after));
    } else if (value != null && full !== shortHex(copied)) {
      parts.unshift(describeHexText('span', full + ' · '));
    }
    return [title, node('dd', null, parts)];
  }));
  const reason = action.reason && typeof action.reason === 'object'
    ? node('dl', null, Object.entries(action.reason).flatMap(([key, value]) => [
      describeHexText('dt', key), describeHexText('dd', display(value)),
    ]))
    : describeHexText('p', display(action.reason));
  const evidence = action.evidence?.map(value => describeHexText('li', display(value))) ?? [];
  const related = action.related?.();
  const tx = action.ref?.tx;
  const txAnatomy = net && isTxHash(tx)
    ? anatomy ?? createTxAnatomy({ net, hash: tx, t, goToPlace, venue: true }) : null;
  const transaction = isTxHash(tx) ? [
    ...(action.transactionLabel && action.transactionLabel !== tx ? [describeHexText('span', action.transactionLabel + ' · ')] : []),
    describeHexChip(tx, { net }),
  ] : [node('span', '—')];
  const block = Number.isSafeInteger(action.block) && action.block >= 0 && net?.tx
    ? { ...node('a', t('block') + ' #' + fmtInt(action.block)), href: new URL('/block/' + action.block, net.tx).href, external: true } : null;
  const showBlock = block && !action.sections?.some(section => section.fields.some(field => field.label === t('block')));
  return {
    ...node('article', null, [
      ...(close ? [{ ...node('button', t('close')), className: 'venue-detail-close', onClick: close }] : []),
      details(action.detailTitle ?? t('venueFields'), list(action.fields)),
      ...(action.sections ?? []).map(({ title, fields, collapsed }) => collapsed
        ? node('details', null, [describeHexText('summary', title), list(fields)]) : details(title, list(fields))),
      ...(action.reason != null ? [details(t('venueReason'), reason)] : []),
      ...(action.evidence ? [details(t('venueEvidence'), evidence.length ? node('ul', null, evidence) : node('p', '—'))] : []),
      ...(action.seasonNote ? [describeHexText('p', action.seasonNote, 'xmas-detail-note')] : []),
      ...(action.note ? [describeHexText('p', action.note, 'venue-detail-note')] : []),
      ...(action.sections || action.footer ? [] : [node('p', null, transaction)]),
      ...(showBlock ? [node('p', null, [block])] : []),
      ...(action.footer ?? []),
      ...(related && select ? [details(related.label, {
        ...node('ul', null, related.entries.map(({ action, label }) => node('li', null, [
          { ...describeHexText('button', label), onClick: () => select(action) },
        ]))),
        label: related.label,
      })] : []),
      ...(txAnatomy ? [txAnatomy.describe()] : []),
    ]),
    className: 'venue-detail',
    attrs: {
      ...(isTxHash(tx) && { 'data-season': 'xmas' }),
      ...(globalThis.window?.__debug?.promoDescribe && { 'data-promo-event': JSON.stringify(globalThis.window.__debug.promoDescribe(action)) }),
    },
  };
}
