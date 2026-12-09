// 本集共用图形：提货单（cirBTC）、带号码的门票（NFT）、金库
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
export const BTC = '#f2994a'
export function claimTicket(w = 260, label = 'cirBTC') {
  return h('div', { style: { width: w + 'px', padding: '16px 20px', background: '#fff6c9', borderRadius: '10px', border: `4px dashed ${BTC}`, boxShadow: '0 10px 22px rgba(0,0,0,.35)', boxSizing: 'border-box', textAlign: 'center' } },
    h('div', { style: { font: '600 18px Menlo, monospace', color: '#6b6577', letterSpacing: '3px' } }, 'CLAIM TICKET'),
    h('div', { style: { font: `italic 700 ${Math.round(w * .17)}px var(--num)`, color: BTC } }, label),
    h('div', { style: { font: '600 18px Menlo, monospace', color: '#4a4558' } }, '= 1 BTC in custody'))
}
export function numTicket(n, col = C.validator, w = 170, label = '') {
  return h('div', { style: { width: w + 'px', height: w * .55 + 'px', borderRadius: '10px', background: '#fbfaf6', borderLeft: `14px solid ${col}`, boxShadow: '0 8px 18px rgba(0,0,0,.35)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' } },
    h('div', { style: { font: `700 ${Math.round(w * .16)}px Menlo, monospace`, color: '#1d1a26' } }, '#' + n),
    label ? h('div', { style: { font: `italic 700 ${Math.round(w * .11)}px var(--num)`, color: col } }, label) : null)
}
export function vault(w = 240) {
  return h('div', { html: `<svg width="${w}" height="${w}" viewBox="0 0 200 200"><rect x="10" y="10" width="180" height="180" rx="20" fill="#3a4680" stroke="#c99a12" stroke-width="8"/><circle cx="100" cy="100" r="52" fill="#2a3266" stroke="#c99a12" stroke-width="6"/><circle cx="100" cy="100" r="30" fill="${BTC}"/><text x="100" y="112" text-anchor="middle" font-family="Avenir Next Condensed" font-weight="700" font-size="34" fill="#fff">₿</text></svg>` })
}
