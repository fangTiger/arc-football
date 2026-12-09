// 本集共用图形：铜钥匙、智能门锁（人脸识别屏 + 紧急联系人 + 规则面板）、纸条
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
export function brassKey(w = 220) {
  return h('div', { html: `<svg width="${w}" height="${w * .42}" viewBox="0 0 240 100"><circle cx="50" cy="50" r="38" fill="none" stroke="#c99a12" stroke-width="16"/><rect x="84" y="42" width="140" height="16" rx="6" fill="#c99a12"/><rect x="180" y="58" width="14" height="24" rx="3" fill="#c99a12"/><rect x="206" y="58" width="14" height="32" rx="3" fill="#c99a12"/></svg>` })
}
export function smartLock(w = 260) {
  return h('div', { html: `<svg width="${w}" height="${w * 1.5}" viewBox="0 0 200 300"><rect x="10" y="10" width="180" height="280" rx="26" fill="#2a3266" stroke="${C.cyan}" stroke-width="6"/>
    <rect x="34" y="34" width="132" height="100" rx="14" fill="#141a33"/><circle cx="100" cy="76" r="22" fill="none" stroke="${C.cyan}" stroke-width="5"/><path d="M70 124 q30 -30 60 0" fill="none" stroke="${C.cyan}" stroke-width="5"/>
    ${[0, 1, 2].map(r => [0, 1, 2].map(c => `<circle cx="${62 + c * 38}" cy="${168 + r * 34}" r="12" fill="#3a4680"/>`).join('')).join('')}
    <circle cx="100" cy="268" r="8" fill="${C.ok}"/></svg>` })
}
export function note(text, w = 200) {
  return h('div', { style: { width: w + 'px', padding: '14px 16px', background: '#fff6c9', borderRadius: '6px', boxShadow: '0 8px 18px rgba(0,0,0,.3)', font: 'italic 700 24px var(--num)', color: '#2b2340', transform: 'rotate(-3deg)', boxSizing: 'border-box' } }, text)
}
