import { t } from '../../world/i18n-city.js';
import { isTxHash } from '../rules.js';
import { node } from './nodes.js';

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

function details(title, content) {
  return node('section', null, [node('h3', title), content]);
}

export function describeDetailCard(action, { net, search = globalThis.location?.search, close, select } = {}) {
  const list = fields => node('dl', null, (fields ?? []).flatMap(({ label, value, address, content }) => {
    const href = address === false ? null : lookupHref(address ?? value, search);
    return [node('dt', label), node('dd', null, content?.(net) ?? [
      node('span', display(value)), ...(href ? [{ ...node('a', t('venueLookup')), href }] : []),
    ])];
  }));
  const reason = action.reason && typeof action.reason === 'object'
    ? node('dl', null, Object.entries(action.reason).flatMap(([key, value]) => [node('dt', key), node('dd', display(value))]))
    : node('p', display(action.reason));
  const evidence = action.evidence?.map(value => node('li', display(value))) ?? [];
  const related = action.related?.();
  const tx = action.ref?.tx;
  const transaction = isTxHash(tx) && net?.tx
    ? { ...node('a', action.transactionLabel ?? t('venueTransaction')), href: net.tx + tx, external: true } : node('span', '—');
  const block = Number.isSafeInteger(action.block) && action.block >= 0 && net?.tx
    ? { ...node('a', t('block') + ' #' + action.block), href: new URL('/block/' + action.block, net.tx).href, external: true } : null;
  return {
    ...node('article', null, [
      ...(close ? [{ ...node('button', t('close')), className: 'venue-detail-close', onClick: close }] : []),
      details(action.detailTitle ?? t('venueFields'), list(action.fields)),
      ...(action.sections ?? []).map(({ title, fields }) => details(title, list(fields))),
      ...(action.reason != null ? [details(t('venueReason'), reason)] : []),
      ...(action.evidence ? [details(t('venueEvidence'), evidence.length ? node('ul', null, evidence) : node('p', '—'))] : []),
      ...(action.note ? [{ ...node('p', action.note), className: 'venue-detail-note' }] : []),
      ...(action.sections ? [] : [node('p', null, [transaction, ...(block ? [node('br'), block] : [])])]),
      ...(related && select ? [details(related.label, {
        ...node('ul', null, related.entries.map(({ action, label }) => node('li', null, [
          { ...node('button', label), onClick: () => select(action) },
        ]))),
        label: related.label,
      })] : []),
    ]),
    className: 'venue-detail',
  };
}
