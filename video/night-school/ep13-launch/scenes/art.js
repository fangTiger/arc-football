// 本集共用图形：传单、复印机、碎纸机、小火箭
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
export function flyer(title, col = C.pink, w = 200, rot = -3) {
  return h('div', { style: { width: w + 'px', padding: '16px 14px', background: '#fbfaf6', borderRadius: '4px', transform: `rotate(${rot}deg)`, boxShadow: '0 8px 18px rgba(0,0,0,.35)', boxSizing: 'border-box', textAlign: 'center' } },
    h('div', { style: { height: '10px', background: col, borderRadius: '3px', marginBottom: '10px' } }),
    h('div', { style: { font: `italic 700 ${Math.round(w * .13)}px var(--num)`, color: '#1d1a26', lineHeight: 1.1 } }, title),
    h('div', { style: { height: '6px', background: '#e5e0d4', margin: '10px 10px 0', borderRadius: '3px' } }), h('div', { style: { height: '6px', background: '#e5e0d4', margin: '6px 24px 0', borderRadius: '3px' } }))
}
export function copier(w = 260) {
  return h('div', { html: `<svg width="${w}" height="${w * .8}" viewBox="0 0 260 208"><rect x="10" y="40" width="240" height="150" rx="16" fill="#3a4680" stroke="#6f7aa8" stroke-width="5"/><rect x="30" y="18" width="200" height="34" rx="8" fill="#2a3266"/><rect x="40" y="70" width="70" height="40" rx="6" fill="#141a33"/><circle cx="210" cy="90" r="10" fill="${C.ok}"/><rect x="60" y="150" width="140" height="14" rx="4" fill="#141a33"/></svg>` })
}
export function shredder(w = 140) {
  return h('div', { html: `<svg width="${w}" height="${w}" viewBox="0 0 140 140"><rect x="10" y="20" width="120" height="40" rx="10" fill="#4a4558"/><rect x="26" y="34" width="88" height="8" rx="4" fill="#141a33"/>${[0, 1, 2, 3, 4, 5].map(k => `<rect x="${28 + k * 15}" y="64" width="6" height="${40 + (k % 3) * 14}" fill="#fbfaf6" opacity=".8"/>`).join('')}</svg>` })
}
