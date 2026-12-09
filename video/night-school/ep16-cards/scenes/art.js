// 本集共用图形：银行卡、对账单、信封
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
export function bankCard(w = 300) {
  return h('div', { style: { width: w + 'px', height: w * .62 + 'px', borderRadius: '18px', background: 'linear-gradient(135deg,#3ad6ff,#8f63d2)', boxShadow: '0 14px 30px rgba(0,0,0,.4)', position: 'relative' } },
    h('div', { style: { position: 'absolute', left: '9%', top: '28%', width: '16%', height: '22%', borderRadius: '6px', background: '#ffd23f' } }),
    h('div', { style: { position: 'absolute', left: '9%', bottom: '14%', font: `700 ${Math.round(w * .07)}px Menlo, monospace`, color: 'rgba(255,255,255,.9)', letterSpacing: '3px' } }, '•••• 0402'))
}
/** 对账单：rows 为 [类型, 币种, 金额] */
export function statement(rows, w = 520) {
  return h('div', { style: { width: w + 'px', padding: '22px 26px', background: '#fbfaf6', borderRadius: '10px', boxShadow: '0 12px 26px rgba(0,0,0,.35)', boxSizing: 'border-box' } },
    h('div', { style: { font: 'italic 700 30px var(--num)', color: '#1d1a26', marginBottom: '10px' } }, 'STATEMENT'),
    ...rows.map(([t, c, a]) => h('div', { style: { display: 'flex', justifyContent: 'space-between', font: '600 22px/1.9 Menlo, monospace', color: '#4a4558', borderTop: '2px dashed #e5e0d4' } }, h('span', {}, t), h('span', { style: { color: C.validator } }, c), h('span', {}, a))))
}
