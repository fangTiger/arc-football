import { t } from '../../world/i18n-city.js';
import { fmtInt } from '../../ui/format.js';
import { isTxHash } from '../rules.js';
import { node } from './nodes.js';
import { createLazyTxAnatomy as createTxAnatomy } from './tx-anatomy-lazy.js';

function display(value) {
  if (value == null) return '—';
  if (typeof value !== 'object') return String(value);
  return JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) : v, 2);
}

function lookupHref(value, search) {
  if (typeof value !== 'string' || !/^0x[0-9a-f]{40}$/i.test(value)) return null;
  // 使用球场现有的 ?addr= 入口，保留当前网络和语言。
  const query = new URLSearchParams(search);
  const params = new URLSearchParams();
  for (const key of ['net', 'lang']) {
    if (query.has(key)) params.set(key, query.get(key));
  }
  params.set('addr', value);
  return '?' + params.toString();
}

export function copyValue(value) {
  return { ...node('button', t('copy')), async onClick({ currentTarget }) {
    try { await navigator.clipboard.writeText(value); currentTarget.textContent = t('copied'); }
    catch { currentTarget.textContent = t('copyFail'); }
  } };
}

function details(title, content) {
  return node('section', null, [node('h3', title), content]);
}

export function describeDetailCard(action, { net, search = globalThis.location?.search, close, select, goToPlace, anatomy, openLookup } = {}) {
  const list = fields => node('dl', null, (fields ?? []).flatMap(({ label, value, address, content, copy }) => {
    const addr = address ?? value;
    const href = address === false ? null : lookupHref(addr, search);
    const copied = copy ?? (href ? addr : null);
    const lookup = href && { ...node('a', t('venueLookup')), href, onClick: openLookup && (event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openLookup(addr);
    }) };
    const full = href && address && !String(value).includes(address) ? [value, address].filter(Boolean).join(' · ') : value;
    return [node('dt', label), node('dd', null, content?.(net) ?? [
      node(copied ? 'code' : 'span', display(full)),
      ...(copied ? [{ ...node('span', null, [copyValue(copied), ...(lookup ? [lookup] : [])]),
        className: 'venue-detail-actions' }] : []),
    ])];
  }));
  const reason = action.reason && typeof action.reason === 'object'
    ? node('dl', null, Object.entries(action.reason).flatMap(([key, value]) => [node('dt', key), node('dd', display(value))]))
    : node('p', display(action.reason));
  const evidence = action.evidence?.map(value => node('li', display(value))) ?? [];
  const related = action.related?.();
  const tx = action.ref?.tx;
  const txAnatomy = net && isTxHash(tx)
    ? anatomy ?? createTxAnatomy({ net, hash: tx, t, goToPlace, venue: true }) : null;
  const transaction = isTxHash(tx) && net?.tx
    ? { ...node('a', action.transactionLabel ?? t('venueTransaction')), href: net.tx + tx, external: true } : node('span', '—');
  const block = Number.isSafeInteger(action.block) && action.block >= 0 && net?.tx
    ? { ...node('a', t('block') + ' #' + fmtInt(action.block)), href: new URL('/block/' + action.block, net.tx).href, external: true } : null;
  const showBlock = block && !action.sections?.some(section => section.fields.some(field => field.label === t('block')));
  return {
    ...node('article', null, [
      ...(close ? [{ ...node('button', t('close')), className: 'venue-detail-close', onClick: close }] : []),
      details(action.detailTitle ?? t('venueFields'), list(action.fields)),
      ...(action.sections ?? []).map(({ title, fields, collapsed }) => collapsed
        ? node('details', null, [node('summary', title), list(fields)]) : details(title, list(fields))),
      ...(action.reason != null ? [details(t('venueReason'), reason)] : []),
      ...(action.evidence ? [details(t('venueEvidence'), evidence.length ? node('ul', null, evidence) : node('p', '—'))] : []),
      ...(action.note ? [{ ...node('p', action.note), className: 'venue-detail-note' }] : []),
      ...(action.sections || action.footer ? [] : [node('p', null, [transaction])]),
      ...(showBlock ? [node('p', null, [block])] : []),
      ...(action.footer ?? []),
      ...(related && select ? [details(related.label, {
        ...node('ul', null, related.entries.map(({ action, label }) => node('li', null, [
          { ...node('button', label), onClick: () => select(action) },
        ]))),
        label: related.label,
      })] : []),
      ...(txAnatomy ? [txAnatomy.describe()] : []),
    ]),
    className: 'venue-detail',
  };
}
