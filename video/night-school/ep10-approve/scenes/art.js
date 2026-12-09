// 本集共用图形：钥匙（可发红光的万能钥匙）、额度牌、门禁卡（带沙漏）
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
export function keySVG(w = 240, col = '#ffd23f', glow = false) {
  return h('div', { html: `<svg width="${w}" height="${w * .42}" viewBox="0 0 240 100" style="${glow ? `filter:drop-shadow(0 0 14px ${C.pink})` : ''}">
    <circle cx="50" cy="50" r="38" fill="none" stroke="${col}" stroke-width="16"/><rect x="84" y="42" width="140" height="16" rx="6" fill="${col}"/>
    <rect x="180" y="58" width="14" height="24" rx="3" fill="${col}"/><rect x="206" y="58" width="14" height="32" rx="3" fill="${col}"/></svg>` })
}
export function tagEl(text, col = '#f2efe6') {
  return h('div', { style: { padding: '8px 22px', borderRadius: '12px', background: col, font: '700 34px Menlo, monospace', color: '#1d1a26', whiteSpace: 'nowrap' } }, text)
}
export function passCard(w = 230, label = 'APP PASS') {
  return h('div', { style: { width: w + 'px', height: (w * .64) + 'px', borderRadius: '18px', background: 'linear-gradient(135deg,#3ad6ff,#8f63d2)', boxShadow: '0 10px 24px rgba(0,0,0,.3)', padding: '16px 20px', boxSizing: 'border-box', color: '#fff', font: 'italic 700 26px var(--num)', position: 'relative' } },
    h('div', {}, label), h('div', { style: { font: '600 22px Menlo, monospace', marginTop: '10px', opacity: .9 } }, 'limit · expires'),
    h('div', { style: { position: 'absolute', right: '16px', bottom: '10px', fontSize: '44px' } }, '⌛'))
}
