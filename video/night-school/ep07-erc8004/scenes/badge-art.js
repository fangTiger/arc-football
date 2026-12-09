// 工牌图形：挂绳 + 卡面（编号、名字），全片统一用这个形状表示 ERC-8004 身份
import { h } from '../../src/core.js'
export function badgeCard(w = 220, { id = '#8004', name = 'AGENT', col = '#3ad6ff', dim = false } = {}) {
  const hh = Math.round(w * 1.35)
  return h('div', { style: { position: 'relative', width: w + 'px', height: hh + 'px', opacity: dim ? .55 : 1 } },
    h('div', { style: { position: 'absolute', left: '50%', top: '0', width: '8px', height: (w * .28) + 'px', marginLeft: '-4px', background: col, borderRadius: '4px' } }),
    h('div', { style: { position: 'absolute', left: '0', top: (w * .22) + 'px', width: w + 'px', height: (hh - w * .22) + 'px', borderRadius: (w * .1) + 'px', background: '#fbfaf6', boxShadow: '0 12px 30px rgba(0,0,0,.3)', overflow: 'hidden' } },
      h('div', { style: { height: (w * .22) + 'px', background: col } }),
      h('div', { style: { width: (w * .38) + 'px', height: (w * .38) + 'px', margin: (w * .1) + 'px auto 0', borderRadius: '50%', background: '#d8d3c8' } }),
      h('div', { style: { textAlign: 'center', marginTop: (w * .06) + 'px', font: `italic 700 ${Math.round(w * .13)}px var(--num)`, color: '#1d1a26' } }, name),
      h('div', { style: { textAlign: 'center', font: `600 ${Math.round(w * .1)}px Menlo, monospace`, color: '#6b6577' } }, id)))
}
