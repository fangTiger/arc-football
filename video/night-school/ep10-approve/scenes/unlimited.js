// 无限授权：很多应用默认申请 → 一直有效、直到你收回，还没有上限 → 合约一出问题，钱包里那种币都可能有风险 → 402：我配出去的是永久钥匙？
import { h, Scene, place } from '../../src/core.js'
import { pill, ic, C, sectionTitle } from '../../src/ui.js'
import { keySVG, tagEl } from './art.js'

export function build(root, { U, B }) {
  const s = new Scene('unlimited', root)
  sectionTitle(s, 'Unlimited approvals', s.start + .2)
  s.add(pill(960, 280, 'many apps ask for this by default', 'ghost', [ic('chat', 28, '#4a4558', 2.4)]), s.word(0, 'default', -.3), { anim: 'pop' })
  s.add(place(keySVG(360, C.fire, true), 760, 480), s.word(0, 'unlimited', -.3), { anim: 'pop' })
  s.add(place(tagEl('limit: ∞', '#ffd6cc'), 760, 620), s.word(1, 'limit', -.3), { anim: 'pop' })
  s.add(pill(760, 720, 'works until you take it back', 'dark', [ic('clock', 30, C.yellow, 2.4)]), s.word(1, 'until', -.3), { anim: 'pop' })
  const house = place(h('div', { html: `<svg width="300" height="300" viewBox="0 0 300 300"><path d="M30 140 L150 40 L270 140 Z" fill="#3a4680"/><rect x="50" y="140" width="200" height="140" fill="#2a3266"/>
    <path d="M150 140 L130 190 L165 215 L140 280" fill="none" stroke="${C.fire}" stroke-width="8" stroke-linecap="round"/></svg>` }), 1360, 480)
  s.add(house, s.word(2, 'contract', -.3), { anim: 'pop' })
  s.add(pill(1360, 700, 'contract goes wrong → that coin at risk', '', [ic('flame', 30, '#fff', 2.4)]), s.word(2, 'risk', -.4), { anim: 'pop' })
  U.key(s.start, 200, 930, { mood: 'explain' })
  B.key(s.start, 1760, 930, { mood: 'idle' })
  B.key(s.cue(3, -.1), 1760, 930, { mood: 'confused', shake: true })
  return { update: t => s.update(t) }
}
