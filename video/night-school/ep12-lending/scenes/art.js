// 本集共用图形：cirBTC 硬币、当铺柜台（玻璃柜 + 规则表）、USDC 一叠
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
export const BTC = '#f2994a'
export function coin(size, label, col) {
  return h('div', { style: { width: size + 'px', height: size + 'px', borderRadius: '50%', background: col, border: `${Math.round(size * .06)}px solid rgba(255,255,255,.55)`, boxShadow: `0 0 ${Math.round(size * .2)}px ${col}`, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `italic 700 ${Math.round(size * .22)}px var(--num)`, color: '#fff' } }, label)
}
export function stack(n = 5, w = 150) {
  return h('div', { style: { display: 'flex', flexDirection: 'column-reverse', gap: '4px' } }, ...Array.from({ length: n }, () => h('div', { style: { width: w + 'px', height: '22px', borderRadius: '6px', background: C.usdc, border: '2px solid rgba(255,255,255,.6)' } })))
}
export function rules(lines, w = 360) {
  return h('div', { style: { width: w + 'px', padding: '20px 24px', background: '#fbfaf6', borderRadius: '10px', boxShadow: '0 10px 24px rgba(0,0,0,.3)', boxSizing: 'border-box' } },
    h('div', { style: { font: 'italic 700 30px var(--num)', color: '#1d1a26', marginBottom: '8px' } }, 'RULES · public'),
    ...lines.map(t => h('div', { style: { font: '600 22px/1.7 Menlo, monospace', color: '#4a4558' } }, '· ' + t)))
}
