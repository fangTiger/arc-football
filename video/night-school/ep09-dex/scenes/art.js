// 本集共用图形：夜市自助摊位（遮阳棚 + 两筐货 + 价签），筐里货的多少可按 0–1 调
import { h } from '../../src/core.js'
import { C } from '../../src/ui.js'
export const BTC = '#f2994a'
export function stall(w = 560) {
  const el = h('div', { style: { position: 'relative', width: w + 'px', height: (w * .78) + 'px' } })
  const k = w / 560
  el.innerHTML = `<svg width="${w}" height="${w * .78}" viewBox="0 0 560 436">
    <path d="M20 90 L540 90 L500 20 L60 20 Z" fill="#ff4fa3"/>${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<path d="M${40 + i * 62} 90 q31 40 62 0" fill="${i % 2 ? '#ff4fa3' : '#f2efe6'}"/>`).join('')}
    <rect x="60" y="90" width="12" height="300" fill="#6f5a3a"/><rect x="488" y="90" width="12" height="300" fill="#6f5a3a"/>
    <rect x="30" y="300" width="500" height="40" rx="8" fill="#8a6a44"/><rect x="50" y="340" width="460" height="80" fill="#6f5a3a"/>
    <g class="bA"><path d="M90 300 L110 220 L250 220 L270 300 Z" fill="#c9a06a"/></g><g class="bB"><path d="M290 300 L310 220 L450 220 L470 300 Z" fill="#c9a06a"/></g></svg>`
  const pile = (x, col, label) => {
    const p = h('div', { style: { position: 'absolute', left: (x * k) + 'px', bottom: (136 * k) + 'px', width: (150 * k) + 'px', display: 'flex', flexWrap: 'wrap-reverse', justifyContent: 'center', gap: (4 * k) + 'px' } },
      ...Array.from({ length: 12 }, () => h('div', { style: { width: (30 * k) + 'px', height: (30 * k) + 'px', borderRadius: '50%', background: col, border: `${2 * k}px solid rgba(255,255,255,.6)` } })))
    const lab = h('div', { style: { position: 'absolute', left: (x * k) + 'px', top: (352 * k) + 'px', width: (150 * k) + 'px', textAlign: 'center', font: `italic 700 ${Math.round(30 * k)}px var(--num)`, color: '#f2efe6' } }, label)
    el.append(p, lab); return p
  }
  el.pA = pile(105, C.usdc, 'USDC'); el.pB = pile(305, BTC, 'cirBTC')
  el.tag = h('div', { style: { position: 'absolute', left: '50%', top: (112 * k) + 'px', transform: 'translateX(-50%)', padding: `${6 * k}px ${18 * k}px`, borderRadius: (10 * k) + 'px', background: '#f2efe6', font: `700 ${Math.round(30 * k)}px Menlo, monospace`, color: '#1d1a26', whiteSpace: 'nowrap' } }, 'price: —')
  el.append(el.tag)
  // 设置两筐货的多少（0–1）
  el.fill = (a, b) => { [...el.pA.children].forEach((c, i) => c.style.opacity = i < Math.round(a * 12) ? 1 : .08); [...el.pB.children].forEach((c, i) => c.style.opacity = i < Math.round(b * 12) ? 1 : .08) }
  return el
}
