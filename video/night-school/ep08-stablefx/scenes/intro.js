// 两种币 + StableFX：USDC 数字美元、EURC 欧元表亲（都由 Circle 发行）→ StableFX = Circle 在 Arc 上的换汇引擎，几家流动性提供方抢报价
// → 链下询价谈价、链上交割 → 402：给我开户！→ 只对审核过的机构开放（天鹅绒围绳 + INSTITUTIONS ONLY）
import { h, Scene, place } from '../../src/core.js'
import { card, pill, ic, C, sectionTitle } from '../../src/ui.js'
import { coin, EUR } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('intro', root)
  sectionTitle(s, 'What is StableFX?', s.start + .2)
  const O = s.cue(4, -.3)
  s.add(place(coin(170, 'USDC', C.usdc), 560, 380), s.word(0, 'USDC', -.3), { out: O, anim: 'pop' })
  s.add(pill(560, 520, 'digital dollar', 'ghost'), s.word(0, 'dollar', -.2), { out: O, anim: 'pop' })
  s.add(place(coin(170, 'EURC', EUR), 1360, 380), s.word(0, 'EURC', -.3), { out: O, anim: 'pop' })
  s.add(pill(1360, 520, 'euro cousin · issued by Circle', 'ghost'), s.word(0, 'cousin', -.2), { out: O, anim: 'pop' })
  s.add(pill(960, 380, 'StableFX · FX engine on Arc', 'dark', [ic('bolt', 30, C.cyan, 2.4)]), s.word(1, 'engine', -.3), { out: O, anim: 'pop' })
  s.add(pill(960, 460, 'liquidity providers compete to quote', 'ghost', [ic('users', 28, '#4a4558', 2.4)]), s.word(1, 'compete', -.3), { out: O, anim: 'pop' })
  const step = (x, title, sub, icon, col, at) => s.add(card(x, 690, 520, 170, [h('div', { style: { display: 'flex', alignItems: 'center', gap: '20px', padding: '26px 32px' } }, ic(icon, 64, col, 2.2),
    h('div', {}, h('div.chalk', { style: { fontSize: '42px', color: col } }, title), h('div', { style: { font: 'italic 700 28px var(--num)', color: '#6b6577' } }, sub)))], { tab: col }), at, { out: O, anim: 'up' })
  step(660, 'Price', 'off-chain · request for quote', 'chat', C.yellow, s.word(2, 'off-chain', -.3))
  step(1260, 'Settle', 'on-chain · on Arc', 'link', C.cyan, s.word(3, 'on-chain', -.3))
  // 围绳：只对审核过的机构开放
  const rope = place(h('div', { html: `<svg width="760" height="260" viewBox="0 0 760 260"><path d="M60 110 Q380 210 700 110" fill="none" stroke="#c0304f" stroke-width="16" stroke-linecap="round"/>
    ${[60, 700].map(x => `<rect x="${x - 10}" y="70" width="20" height="170" rx="8" fill="#d4af37"/><circle cx="${x}" cy="66" r="20" fill="#d4af37"/>`).join('')}
    <rect x="250" y="160" width="260" height="70" rx="10" fill="#f2efe6"/><text x="380" y="206" text-anchor="middle" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="30" fill="#1d1a26">INSTITUTIONS ONLY</text></svg>` }), 1060, 560)
  s.add(rope, s.word(5, 'institutions', -.4), { anim: 'pop' })
  s.add(pill(1060, 330, 'permissioned · vetted institutions', 'dark', [ic('lock', 30, C.pink, 2.4)]), s.word(5, 'approved', -.2), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1730, 930, { mood: 'idle' })
  B.key(s.cue(4, -.4), 1600, 930, { mood: 'happy', hop: true, dur: .6 })
  B.key(s.word(5, 'Sorry'), 1600, 930, { mood: 'confused', shake: true })
  return { update: t => s.update(t) }
}
