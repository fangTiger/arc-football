import { bus } from '../bus.js';
import { t as translate } from '../i18n.js';
import { node, renderNode } from '../venue/hud/nodes.js';

export const isHexAddress = value => typeof value === 'string' && /^0x[0-9a-f]{40}$/i.test(value);
const isHexHash = value => typeof value === 'string' && /^0x[0-9a-f]{64}$/i.test(value);

export function shortHex(value) {
  const end = isHexAddress(value) ? 6 : isHexHash(value) ? 8 : 0;
  return end ? value.slice(0, end) + '…' + value.slice(-4) : value;
}

export function shortHexText(text) {
  return text.replace(/\b0x(?:[0-9a-f]{64}|[0-9a-f]{40})(?![0-9a-f])/gi, shortHex);
}

export function describeHexText(tag, full, className) {
  const original = full == null ? undefined : String(full);
  const text = original == null ? original : shortHexText(original);
  return { ...node(tag, text), className, ...(text !== original && { title: original }) };
}

const shapes = {
  copy: [
    ['rect', { x: 3, y: 3, width: 10, height: 10, rx: 2 }],
    ['rect', { x: 9, y: 9, width: 12, height: 12, rx: 2, fill: 'var(--hex-icon-fill, #0b101c)' }],
  ],
  copied: [['polyline', { points: '4 12 9 17 20 6' }]],
  copyFail: [['path', { d: 'm6 6 12 12M18 6 6 18' }]],
  lookup: [
    ['circle', { cx: 10, cy: 10, r: 6 }],
    ['path', { d: 'm15 15 5 5' }],
  ],
};

function icon(name) {
  return {
    tag: 'svg', namespace: 'http://www.w3.org/2000/svg',
    attrs: { viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor',
      'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
    children: shapes[name].map(([tag, attrs]) => ({ tag, attrs })),
  };
}

function copyButton(value, labelKey, t) {
  const label = t(labelKey);
  let attempt = 0, feedback;
  function paint(button, name, label) {
    button.replaceChildren(renderNode(button.ownerDocument ?? globalThis.document, icon(name)));
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  return {
    ...node('button', null, [icon('copy')]), className: 'hex-icon', label, title: label,
    async onClick({ currentTarget: button }) {
      const latest = ++attempt;
      clearTimeout(feedback);
      let status;
      try { await navigator.clipboard.writeText(value); status = 'copied'; }
      catch { status = 'copyFail'; }
      if (latest !== attempt) return;
      paint(button, status, t(status));
      feedback = setTimeout(() => paint(button, 'copy', t(labelKey)), 1500);
    },
  };
}

export function lookupAddress(value) {
  bus.emit('lookup:open', value);
}

function lookupButton(value, search, open, t) {
  // 保留网络、语言和 ?addr= 深链接。修饰键仍可用浏览器打开链接。
  const current = new URLSearchParams(search);
  const params = new URLSearchParams();
  for (const key of ['net', 'lang']) {
    if (current.has(key)) params.set(key, current.get(key));
  }
  params.set('addr', value);
  const label = t('lookupEntry');
  return {
    ...node('a', null, [icon('lookup')]), href: '?' + params, className: 'hex-icon', label, title: label,
    attrs: { 'data-lookup': value },
    onClick: open && (event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(value);
    }),
  };
}

export function describeHexChip(value, {
  net, href, transaction = true, lookup = false, openLookup, search = globalThis.location?.search,
  t = translate, className, valueAttrs,
} = {}) {
  const hash = isHexHash(value), address = isHexAddress(value);
  const url = href ?? (hash && transaction && net?.tx ? net.tx + value : undefined);
  const label = address ? 'copyAddress' : hash ? (transaction ? 'copyTxHash' : 'copyHex') : 'copy';
  return {
    ...node('span', null, [
      { ...node(url ? 'a' : 'code', shortHex(value)), className: 'hex-value', href: url, external: Boolean(url),
        title: value, attrs: valueAttrs },
      ...(typeof value === 'string' && value ? [copyButton(value, label, t)] : []),
      ...(address && lookup ? [lookupButton(value, search, openLookup, t)] : []),
    ]), className: className ? 'hex-chip ' + className : 'hex-chip',
  };
}

export function renderHexChip(document, value, options) {
  return renderNode(document, describeHexChip(value, options));
}
