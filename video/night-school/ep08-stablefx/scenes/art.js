// 本集共用图形：USDC / EURC 硬币、保险箱
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
export const EUR = '#8f63d2'
export function coin(size, label, col) {
  return h('div', { style: { width: size + 'px', height: size + 'px', borderRadius: '50%', background: col, border: `${Math.round(size * .06)}px solid rgba(255,255,255,.55)`, boxShadow: `0 0 ${Math.round(size * .25)}px ${col}`, display: 'flex', alignItems: 'center', justifyContent: 'center', font: `italic 700 ${Math.round(size * .26)}px var(--num)`, color: '#fff' } }, label)
}
export function safe(w = 300) {
  const el = h('div', { style: { position: 'relative', width: w + 'px', height: (w * .9) + 'px' } })
  el.innerHTML = `<svg width="${w}" height="${w * .9}" viewBox="0 0 300 270"><rect x="10" y="10" width="280" height="240" rx="22" fill="#3a4680" stroke="#ffd23f" stroke-width="6"/>
    <rect x="34" y="34" width="232" height="192" rx="14" fill="#2a3266"/><g class="dial"><circle cx="150" cy="130" r="54" fill="#1d2444" stroke="#ffd23f" stroke-width="6"/>
    ${[0, 60, 120, 180, 240, 300].map(a => `<line x1="150" y1="130" x2="${150 + 44 * Math.cos(a * Math.PI / 180)}" y2="${130 + 44 * Math.sin(a * Math.PI / 180)}" stroke="#ffd23f" stroke-width="6" stroke-linecap="round"/>`).join('')}</g>
    <rect x="40" y="250" width="40" height="14" rx="4" fill="#3a4680"/><rect x="220" y="250" width="40" height="14" rx="4" fill="#3a4680"/></svg>`
  el.dial = el.querySelector('.dial')
  return el
}
export { C }
